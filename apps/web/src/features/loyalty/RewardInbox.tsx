import {useCallback,useEffect,useState} from 'react'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {useLoyaltyRead} from './useLoyaltyRead'
import {readRewardInbox,rewardTypeLabels,type InboxVoucher} from './rewardData'
import {formatPaid,formatPoints,readableCode} from './loyaltyData'
import {PointsBadge} from '../../components/PointsBadge'

type Props = {
  disabled: boolean
  revision: number
  busyId: string | null
  onQuickDeliver: (voucher: InboxVoucher) => void
  onSelect: (id: string) => void
}

export function RewardInbox({disabled, revision, busyId, onQuickDeliver, onSelect}: Props) {
  const auth = useAuth()
  const {business} = useBusiness()
  const load = useCallback(() => {
    if (disabled) throw Error('Paused')
    return readRewardInbox(auth.store, business.id)
  }, [auth.store, business.id, disabled])
  const result = useLoyaltyRead(load, auth.revision + revision)
  const {busy: refreshing, refresh} = result
  useEffect(() => {
    if (disabled) return
    const timer = setInterval(() => {
      if (!refreshing && document.visibilityState === 'visible') void refresh()
    }, 15000)
    return () => clearInterval(timer)
  }, [disabled, refreshing, refresh])

  const [pages, setPages] = useState<{source: typeof result.data; rows: InboxVoucher[]; hasMore: boolean} | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const extra = pages?.source === result.data ? pages : null
  const rows = [...(result.data?.vouchers ?? []), ...(extra?.rows ?? [])]
  const more = extra?.hasMore ?? result.data?.has_more

  async function next() {
    if (busy || !rows.length) return
    setBusy(true)
    setError(false)
    const source = result.data
    try {
      const page = await readRewardInbox(auth.store, business.id, rows[rows.length - 1])
      setPages({
        source,
        rows: [...(extra?.rows ?? []), ...page.vouchers].filter((v, i, a) => a.findIndex(x => x.id === v.id) === i),
        hasMore: page.has_more,
      })
    } catch {
      setError(true)
    } finally {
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
          <h3 id="reward-inbox-title">Bandeja de premios pendientes</h3>
          <p className="muted">Cuando un cliente canjea un premio aparece acá al instante. Entregalo en un toque.</p>
        </div>
      </div>

      {disabled ? (
        <p className="reward-inbox-empty">Terminá o recuperá la validación actual para consultar otros comprobantes.</p>
      ) : (
        <>
          {result.error && <p role="status">No pudimos actualizar la bandeja. Podés escanear el QR del cliente o pegar su código.</p>}
          {result.busy && !result.data && <p role="status">Consultando comprobantes…</p>}
          {result.data && !rows.length && (
            <div className="reward-inbox-empty">
              <strong>No hay premios pendientes</strong>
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
        <span>Actualización automática cada 15 s</span>
        <button
          type="button"
          className="button-secondary"
          disabled={disabled || result.busy || busy}
          onClick={() => void result.refresh()}
        >
          {result.busy ? 'Actualizando…' : 'Actualizar bandeja'}
        </button>
      </footer>
    </section>
  )
}
