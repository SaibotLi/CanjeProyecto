import {useCallback,useEffect,useRef,useState} from 'react'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {useLoyaltyRead} from './useLoyaltyRead'
import {readRewardRequests,rejectRewardRequest,rewardTypeLabels,type InboxVoucher,type RewardInboxFilter,type RewardSpamEntry} from './rewardData'
import {formatPaid,formatPoints,readableCode} from './loyaltyData'
import {PointsBadge} from '../../components/PointsBadge'
import {listenForVisibleRefresh} from '../../lib/visibleRefresh'
import {inboxAutoRefreshPaused} from './inboxRefresh'

type Props = {
  disabled: boolean
  revision: number
  busyId: string | null
  onQuickDeliver: (voucher: InboxVoucher) => void
  onSelect: (id: string) => void
}

export function RewardInbox(props:Props){
  const [filter,setFilter]=useState<RewardInboxFilter>('pending')
  return <><nav className="reward-inbox-tabs" aria-label="Bandeja de canjes">{(['pending','history','spam'] as const).map(tab=><button type="button" key={tab} className="button-secondary" aria-pressed={filter===tab} disabled={props.disabled||!!props.busyId} onClick={()=>setFilter(tab)}>{tab==='pending'?'Pendientes':tab==='history'?'Historial':'Spam'}</button>)}</nav><RewardInboxTab key={filter} {...props} filter={filter}/></>
}
function RewardInboxTab({disabled, revision, busyId, onQuickDeliver, onSelect,filter}:Props&{filter:RewardInboxFilter}) {
  const auth = useAuth()
  const {business} = useBusiness()
  const load = useCallback(() => {
    if (disabled) throw Error('Paused')
    return readRewardRequests(auth.store, business.id,filter)
  }, [auth.store, business.id, disabled,filter])
  const result = useLoyaltyRead(load, auth.revision + revision, false)
  const {busy: refreshing, refresh} = result
  const [pages, setPages] = useState<{source: typeof result.data; rows: InboxVoucher[]; spam:RewardSpamEntry[]; hasMore: boolean} | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [rejectId,setRejectId]=useState<string|null>(null)
  const [actionMessage,setActionMessage]=useState('')
  const rejectIntent=useRef<{voucher:string;request:string}|null>(null)
  const [confirmId, setConfirmId] = useState<string | null>(null)
  const pageInFlight = useRef(false)

  const extra = pages?.source === result.data ? pages : null
  const rows = [...(result.data?.vouchers ?? []), ...(extra?.rows ?? [])]
  const more = extra?.hasMore ?? result.data?.has_more
  const autoPaused = inboxAutoRefreshPaused(!!extra, busy, rows.some(v => v.id === confirmId || v.id===rejectId))
  useEffect(() => {
    if (disabled || refreshing || autoPaused) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const update = () => {
      clearTimeout(timer)
      if (!pageInFlight.current && document.visibilityState === 'visible') void refresh()
    }
    const schedule = () => {
      clearTimeout(timer)
      if (document.visibilityState === 'visible') timer = setTimeout(update, 15000)
    }
    schedule()
    const unlisten = listenForVisibleRefresh(update)
    document.addEventListener('visibilitychange', schedule)
    return () => {
      clearTimeout(timer); unlisten()
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [disabled, refreshing, autoPaused, refresh])

  async function reject(v:InboxVoucher){
    if(pageInFlight.current)return
    pageInFlight.current=true;setBusy(true);setActionMessage('')
    if(rejectIntent.current?.voucher!==v.id)rejectIntent.current={voucher:v.id,request:crypto.randomUUID()}
    try{const result=await rejectRewardRequest(auth.store,business.id,v.id,rejectIntent.current.request);setActionMessage(result.status==='rejected'||result.status==='expired'?'Solicitud cerrada. Los puntos fueron reintegrados una sola vez.':'El premio ya fue entregado. No se reintegraron puntos.');rejectIntent.current=null;setRejectId(null);await refresh()}
    catch(cause){setActionMessage(cause instanceof Error?cause.message:'No pudimos confirmar el rechazo. Reintentá el mismo intento.')}
    finally{pageInFlight.current=false;setBusy(false)}
  }
  const spam:RewardSpamEntry[]=[...(result.data?.spam??[]),...(extra?.spam??[])]
  async function next() {
    if (disabled || refreshing || pageInFlight.current) return
    const cursor=filter==='spam'?spam[spam.length-1]:rows[rows.length-1]
    if(!cursor)return
    pageInFlight.current = true
    setBusy(true)
    setError(false)
    const source = result.data
    try {
      const page = await readRewardRequests(auth.store, business.id,filter, cursor)
      setPages({
        source,
        rows: [...(extra?.rows ?? []), ...page.vouchers].filter((v, i, a) => a.findIndex(x => x.id === v.id) === i),
        spam:[...(extra?.spam??[]),...page.spam].filter((v,i,a)=>a.findIndex(x=>x.id===v.id)===i),
        hasMore: page.has_more,
      })
    } catch {
      setError(true)
    } finally {
      pageInFlight.current = false
      setBusy(false)
    }
  }

  return (
    <section className="reward-inbox" aria-labelledby="reward-inbox-title">
      <div className="reward-inbox-heading">
        <span className="reward-inbox-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M4 5h16v14H4zM4 13h5l2 3h2l2-3h5" />
          </svg>
        </span>
        <div>
          <h3 id="reward-inbox-title">{filter==='spam'?'Solicitudes bloqueadas por Spam':filter==='history'?'Historial de canjes':'Bandeja de premios pendientes'}</h3>
          <p className="muted">{filter==='pending'?'Cuando un cliente canjea un premio aparece automáticamente acá. Entregalo o rechazalo tras revisar el comprobante.':filter==='history'?'Entregas y solicitudes cerradas; los rechazos y expiraciones conservan su reintegro auditable.':'Intentos bloqueados temporalmente por exceso de solicitudes.'}</p>
        </div>
      </div>

      {actionMessage&&<p role="status">{actionMessage}</p>}
      {filter==='spam'&&<><p>Los bloqueos duran una hora. Estos intentos no descuentan puntos.</p>{spam.length===0&&result.data&&<p>No hay solicitudes Spam.</p>}<ul>{spam.map(v=><li key={v.id}><strong>{v.display_name||'Cliente sin nombre'}</strong><p>{readableCode(v.customer_code)} · Bloqueado hasta {new Date(v.blocked_until).toLocaleString('es-AR',{timeZone:business.timezone})}</p></li>)}</ul>{result.data?.has_more&&<p>Hay más bloqueos. Usá «Ver más» para consultarlos.</p>}</>}
      {filter==='pending'&&<p className="muted">Un canje pendiente por cliente · máximo 35 en cola. Los nuevos tickets expiran en 60 minutos y reintegran sus puntos.</p>}
      {disabled ? (
        <p className="reward-inbox-empty">Terminá o recuperá la validación actual para consultar otros comprobantes.</p>
      ) : (
        <>
          {result.error && <p role="status">No pudimos actualizar la bandeja. Podés escanear el QR del cliente o pegar su código.</p>}
          {result.busy && !result.data && <p role="status">Consultando comprobantes…</p>}
          {filter!=='spam' && result.data && !rows.length && (
            <div className="reward-inbox-empty">
              <strong>{filter==='history'?'No hay canjes en el historial':'No hay premios pendientes'}</strong>
              <p>Los canjes de tus clientes aparecen acá automáticamente cuando usan sus puntos.</p>
            </div>
          )}
          {!!rows.length && (
            <ul>
              {rows.map(v => {
                const isDiscount = v.reward_type === 'discount'
                const confirming = confirmId === v.id
                const delivering = busyId === v.id
                return (
                  <li key={v.id}>
                    <div>
                      <span className={`reward-type-pill reward-type-${v.reward_type}`}>
                        {rewardTypeLabels[v.reward_type]}
                      </span>
                      <strong className="reward-inbox-title">
                        {isDiscount && v.discount_amount ? `${formatPaid(v.discount_amount)} OFF · ` : ''}
                        {v.reward_title}
                      </strong>
                      <p>
                        {v.display_name || 'Cliente sin nombre'} · {readableCode(v.customer_code)} ·{' '}
                        <PointsBadge>{formatPoints(v.points_cost)} PTS</PointsBadge>
                      </p>
                      <small>
                        {new Date(v.created_at).toLocaleString('es-AR', {
                          timeZone: business.timezone,
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </small>
                    </div>
                    <div className="reward-inbox-actions">
                      {filter!=='pending'?<p>{v.status==='used'?'Entregado':v.status==='expired'?'Expirado · puntos reintegrados':'Rechazado · puntos reintegrados'}</p>:<>
                      {rejectId===v.id?<><p>¿Rechazar y reintegrar los puntos?</p><button type="button" className="button-secondary" disabled={busy||!!busyId} onClick={()=>void reject(v)}>Confirmar rechazo</button><button type="button" className="button-secondary" disabled={busy} onClick={()=>setRejectId(null)}>Volver</button></>:<button type="button" className="button-secondary" disabled={disabled||busy||!!busyId} onClick={()=>{setConfirmId(null);setRejectId(v.id)}}>Rechazar</button>}
                      {isDiscount ? (
                        <button
                          type="button"
                          className="button-secondary"
                          disabled={disabled || busy || !!busyId}
                          onClick={() => onSelect(v.id)}
                        >
                          Aplicar descuento
                        </button>
                      ) : confirming ? (
                        <>
                          <button
                            type="button"
                            className="button-primary"
                            disabled={disabled || busy || !!busyId}
                            onClick={() => {
                              setConfirmId(null)
                              onQuickDeliver(v)
                            }}
                          >
                            {delivering ? 'Confirmando…' : 'Confirmar entrega ✓'}
                          </button>
                          <button
                            type="button"
                            className="button-secondary"
                            disabled={!!busyId}
                            onClick={() => setConfirmId(null)}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          className="button-primary"
                          disabled={disabled || busy || !!busyId}
                          onClick={() => setConfirmId(v.id)}
                        >
                          {delivering ? 'Entregando…' : 'Entregar ✓'}
                        </button>
                      )}
                      </>}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
          {more && (
            <button type="button" className="button-secondary" disabled={busy || result.busy} onClick={() => void next()}>
              {busy ? 'Cargando…' : 'Ver más'}
            </button>
          )}
          {error && <p role="alert">No pudimos cargar más comprobantes. Reintentá.</p>}
        </>
      )}

      <footer className="reward-inbox-footer">
        <span>{autoPaused ? 'Actualización pausada mientras revisás comprobantes' : 'Actualización automática cada 15 s'}</span>
        <button
          type="button"
          className="button-secondary"
          disabled={disabled || result.busy || busy}
          onClick={() => { setConfirmId(null); setPages(null); setError(false); void result.refresh() }}
        >
          {result.busy ? 'Actualizando…' : 'Actualizar bandeja'}
        </button>
      </footer>
    </section>
  )
}
