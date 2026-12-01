import {RewardProgress} from '../features/loyalty/PurchaseRequests'
import {notifyAchievements} from '../features/achievements/useAchievements'
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import {Link} from 'react-router-dom'
import {PointsBadge} from '../components/PointsBadge'
import {VoucherQr} from '../features/loyalty/VoucherQr'
import {PageHeading} from '../components/PageHeading'
import {useBusiness} from '../features/business/businessContext'
import {businessPath} from '../features/business/businessRoutes'
import {useAuth} from '../features/auth/authContext'
import {AuthRequired} from '../features/auth/AuthRequired'
import {useLoyaltyRead} from '../features/loyalty/useLoyaltyRead'
import {formatPaid, formatPoints} from '../features/loyalty/loyaltyData'
import {
  claimReward,
  pendingClaim,
  readRewards,
  rewardTypeLabels,
  RewardError,
  type RewardOffer,
  type Voucher,
} from '../features/loyalty/rewardData'
import '../features/loyalty/rewards.css'
import {canAffordReward, filterGroups, filterRewardOffers, type FilterId} from '../features/loyalty/rewardCatalog'

export function RewardsPage() {
  const auth = useAuth()
  const {business} = useBusiness()
  return (
    <AuthRequired>
      {auth.session && <RewardsWorkspace key={`${business.id}:${auth.session.user.id}`} />}
    </AuthRequired>
  )
}

type PendingState = {requestId: string; offerId: string; title: string}

function RewardsWorkspace() {
  const auth = useAuth()
  const {business} = useBusiness()
  const userId = auth.session!.user.id
  const load = useCallback(() => readRewards(auth.store, business.id), [auth.store, business.id])
  const account = useLoyaltyRead(load, auth.revision)

  const [filter, setFilter] = useState<FilterId>('all')
  const [confirmOffer, setConfirmOffer] = useState<RewardOffer | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [issued, setIssued] = useState<Voucher | null>(null)
  const inFlight = useRef(false)
  const dialogRef = useRef<HTMLDialogElement>(null)

  const key = `canje.reward.claim.v2:${business.id}:${userId}`
  const [pending, setPending] = useState<PendingState | null>(() => {
    try {
      const raw = window.sessionStorage.getItem(key)
      if (!raw) return null
      const parsed = JSON.parse(raw) as PendingState
      return parsed?.requestId && parsed?.offerId ? parsed : null
    } catch {
      return null
    }
  })

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (confirmOffer && !dialog.open) dialog.showModal()
    if (!confirmOffer && dialog.open) dialog.close()
  }, [confirmOffer])

  const current = () => auth.store.getSnapshot().session?.user.id === userId && !auth.store.getSnapshot().signingOut

  async function claim(offer: {id: string; title: string}, retryRequestId?: string) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setMessage('')
    try {
      let requestId: string
      try {
        if (retryRequestId) {
          requestId = retryRequestId
        } else {
          const idKey = `${key}:id:${offer.id}`
          requestId = pendingClaim(window.sessionStorage, idKey)
          window.sessionStorage.removeItem(idKey)
          window.sessionStorage.setItem(key, JSON.stringify({requestId, offerId: offer.id, title: offer.title}))
        }
      } catch {
        throw new RewardError('No pudimos guardar el intento en este navegador.', true)
      }
      setPending({requestId, offerId: offer.id, title: offer.title})
      const voucher = await claimReward(auth.store, business.id, requestId, offer.id)
      if (!current()) return
      setIssued(voucher)
      setConfirmOffer(null)
      setMessage(voucher.status==='available'?'¡Listo! Mostrá tu ticket abajo o avisá en barra. Retirá el premio antes del vencimiento indicado en el ticket.':voucher.status==='used'?'Este ticket ya fue entregado.':'Este canje fue cerrado y sus puntos reintegrados. No lo presentes en barra.')
      try {
        window.sessionStorage.removeItem(key)
        setPending(null)
      } catch {
        setMessage(voucher.status==='available'?'¡Listo! Tu ticket ya está en Mis comprobantes.':'El ticket está cerrado y sus puntos fueron reintegrados.')
      }
      notifyAchievements()
      await account.refresh()
    } catch (cause) {
      if (current()) {
        setConfirmOffer(null)
        setMessage(cause instanceof Error ? cause.message : 'No pudimos confirmar el canje.')
        if (cause instanceof RewardError && cause.definite && !retryRequestId) {
          try {
            window.sessionStorage.removeItem(key)
            setPending(null)
          } catch {
            /* Keep safe retry intent. */
          }
        }
      }
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const offers = useMemo(() => account.data?.offers ?? [], [account.data])
  const balance = account.data ? BigInt(account.data.balance) : 0n

  const visibleOffers = useMemo(() => filterRewardOffers(offers, filter, balance), [offers, filter, balance])

  const loadedVouchers = account.data?.vouchers ?? []
  const vouchers = issued && !loadedVouchers.some(v => v.id === issued.id) ? [issued, ...loadedVouchers] : loadedVouchers
  const availableVouchers = vouchers.filter(v => v.status === 'available')
  const historyVouchers = vouchers.filter(v => v.status !== 'available')
  const {busy: accountBusy, refresh: refreshAccount} = account
  const hasExpiringPending=availableVouchers.some(v=>v.expires_at)
  // Poll only while a new, expiring ticket is pending. A local timer never
  // grants points or declares expiry; only the server receipt can do that.
  useEffect(()=>{
    if(busy||accountBusy||!hasExpiringPending)return
    const timer=setTimeout(()=>{if(document.visibilityState==='visible')void refreshAccount()},15000)
    return()=>clearTimeout(timer)
  },[busy,accountBusy,refreshAccount,hasExpiringPending])
  const affordableCount = offers.filter(offer => canAffordReward(offer, balance)).length

  return (
    <div className="rewards-workspace">
      <PageHeading
        eyebrow={business.name}
        title="Premios y promos"
        description="Canjeá tus puntos directo en barra."
      />

      {account.error && (
        <div role="alert">
          <p>No pudimos cargar los premios.</p>
          <button type="button" className="button-secondary" onClick={() => void account.refresh()}>
            Reintentar
          </button>
        </div>
      )}
      {account.busy && !account.data && <p role="status">Cargando premios…</p>}

      {account.data && (
        <div className="rewards-balance-strip">
          <p className="rewards-available">
            Tu saldo <PointsBadge large>{formatPoints(account.data.balance)} PTS</PointsBadge>
          </p>
          <a className="button-secondary" href="#my-vouchers">Mis tickets {availableVouchers.length > 0 && `(${availableVouchers.length})`}</a>
        </div>
      )}

      {account.data&&<RewardProgress offers={offers} balance={balance}/>}
      {pending && (
        <section className="rewards-preview-notice">
          <div>
            <strong>Canje pendiente: {pending.title}</strong>
            <p>Confirmá el mismo intento para evitar duplicados.</p>
            <button
              type="button"
              className="button-primary"
              disabled={busy}
              onClick={() => void claim({id: pending.offerId, title: pending.title}, pending.requestId)}
            >
              {busy ? 'Verificando…' : 'Recuperar canje'}
            </button>
          </div>
        </section>
      )}

      {message && <p role="status" className="rewards-status-message">{message}</p>}
      {availableVouchers.length>0&&<p role="status">Ya tenés un canje pendiente. Retirá el premio o esperá a que se cierre antes de solicitar otro. <button type="button" className="button-secondary" disabled={busy||account.busy} onClick={()=>void account.refresh()}>Actualizar estado y saldo</button></p>}

      {offers.length > 0 && (
        <div className="rewards-filter-bar" role="group" aria-label="Filtrar premios">
          {filterGroups.filter(g => !g.types || offers.some(offer => g.types!.includes(offer.reward_type))).map(g => (
            <button
              key={g.id}
              type="button"
              aria-pressed={filter === g.id}
              className={`rewards-filter-pill ${filter === g.id ? 'is-active' : ''}`}
              onClick={() => setFilter(g.id)}
            >
              {g.label}{g.id === 'available' && ` (${affordableCount})`}
            </button>
          ))}
        </div>
      )}

      {offers.length > 0 ? (
        <div className="rewards-catalog-grid">
          {visibleOffers.map(offer => (
            <OfferCard
              key={offer.id}
              offer={offer}
              balance={balance}
              disabled={busy || !!pending || account.busy || account.error || availableVouchers.length>0}
              onSelect={() => setConfirmOffer(offer)}
            />
          ))}
          {visibleOffers.length === 0 && (
            <div className="rewards-filter-empty"><p>{filter === 'available' ? 'Todavía no tenés los puntos necesarios para un premio.' : 'Sin premios en esta categoría.'}</p><button type="button" className="button-secondary" onClick={() => setFilter('all')}>Ver todos los premios</button></div>
          )}
        </div>
      ) : account.data && (
        <p className="muted">Todavía no hay premios publicados.</p>
      )}

      <dialog
        ref={dialogRef}
        className="reward-confirm-dialog"
        aria-labelledby="reward-confirm-title"
        onCancel={e => { e.preventDefault(); if (!busy) setConfirmOffer(null) }}
        onClick={e => { if (e.target === dialogRef.current && !busy) setConfirmOffer(null) }}
      >
        {confirmOffer && (
          <div className="reward-confirm-body">
            <span className={`reward-type-pill reward-type-${confirmOffer.reward_type}`}>
              {rewardTypeLabels[confirmOffer.reward_type]}
            </span>
            <h2 id="reward-confirm-title">¿Estás seguro?</h2>
            <p className="reward-confirm-name">{confirmOffer.title}</p>
            <p className="reward-confirm-cost">
              <PointsBadge large>{formatPoints(confirmOffer.points_cost)} PTS</PointsBadge>
            </p>
            <ul className="reward-confirm-rules">
              <li>1 solo uso</li>
              <li>Sin reembolso</li>
              <li>Se descuentan automáticamente al confirmar</li>
            </ul>
            <div className="reward-confirm-actions">
              <button type="button" className="button-secondary" disabled={busy} onClick={() => setConfirmOffer(null)}>
                Cancelar
              </button>
              <button type="button" className="button-primary" disabled={busy} onClick={() => void claim(confirmOffer)}>
                {busy ? 'Canjeando…' : 'OK · Canjear'}
              </button>
            </div>
          </div>
        )}
      </dialog>

      <section aria-labelledby="my-vouchers" className="rewards-vouchers-section">
        <h2 id="my-vouchers">Mis tickets</h2>
        <div className="reward-voucher-list">
          {availableVouchers.map(v => <VoucherCard key={v.id} voucher={v} />)}
          {account.data && !availableVouchers.length && <p className="muted">No tenés tickets pendientes de entrega.</p>}
        </div>
        {!!historyVouchers.length && <details className="reward-ticket-history"><summary>Historial de tickets ({historyVouchers.length})</summary><div className="reward-voucher-list">{historyVouchers.map(v => <VoucherCard key={v.id} voucher={v} />)}</div></details>}
      </section>

      <Link className="button-secondary" to={businessPath(business.slug, 'points')}>
        Volver a mis puntos
      </Link>
    </div>
  )
}

function OfferCard({
  offer,
  balance,
  disabled,
  onSelect,
}: {
  offer: RewardOffer
  balance: bigint
  disabled: boolean
  onSelect: () => void
}) {
  const cost = BigInt(offer.points_cost)
  const affordable = balance >= cost
  const missing = affordable ? 0n : cost - balance
  const pct = cost > 0n ? Math.min(100, Number((balance > 0n ? balance : 0n) * 100n / cost)) : 0

  return (
    <article className={`rewards-offer-card rewards-promo-card ${affordable ? 'is-affordable' : ''}`}>
      <span className={`reward-type-pill reward-type-${offer.reward_type}`}>
        {rewardTypeLabels[offer.reward_type]}
      </span>
      <h3>
        {offer.reward_type === 'discount' && offer.discount_amount ? `${formatPaid(offer.discount_amount)} OFF · ` : ''}
        {offer.title}
      </h3>
      {offer.description && <p className="rewards-caption">{offer.description}</p>}
      <div className="rewards-promo-cost">
        <PointsBadge>{formatPoints(offer.points_cost)} PTS</PointsBadge>
      </div>

      {!offer.enabled ? (
        <p className="muted" role="status">Pausado</p>
      ) : !affordable ? (
        <div className="rewards-progress-wrap">
          <progress max={100} value={pct} aria-label={`Progreso para ${offer.title}`} />
          <span className="muted">Te faltan <strong>{formatPoints(missing.toString())} PTS</strong></span>
        </div>
      ) : (
        <button className="button-primary" type="button" disabled={disabled} onClick={onSelect}>
          Canjear
        </button>
      )}
    </article>
  )
}

function VoucherCard({voucher: v}: {voucher: Voucher}) {
  const [copied, setCopied] = useState(false)
  return (
    <article className={`reward-voucher reward-voucher-promo ${v.status === 'used' ? 'reward-voucher-used' : ''}`}>
      <span className={`reward-type-pill reward-type-${v.reward_type}`}>{rewardTypeLabels[v.reward_type]}</span>
      <span className="eyebrow">{v.status === 'available' ? 'PENDIENTE · 1 SOLO USO' : v.status==='used'?'ENTREGADO ✓':v.status==='expired'?'EXPIRADO · PUNTOS REINTEGRADOS':'RECHAZADO · PUNTOS REINTEGRADOS'}</span>
      <h3>
        {v.reward_type === 'discount' && v.discount_amount ? `${formatPaid(v.discount_amount)} OFF · ` : ''}
        {v.reward_title}
      </h3>
      <PointsBadge>{formatPoints(v.points_cost)} PTS</PointsBadge>
      {v.status === 'available' && <VoucherQr id={v.id} />}
      {v.status==='available'&&v.expires_at&&<p className="muted">Retirá el premio antes de {new Date(v.expires_at).toLocaleString('es-AR')}. Si expira, recuperás tus puntos automáticamente al actualizar.</p>}
      <code className="reward-voucher-code">{v.id}</code>
      {v.status === 'available' && (
        <button
          type="button"
          className="button-secondary"
          onClick={() => {
            void navigator.clipboard.writeText(v.id).then(() => setCopied(true)).catch(() => { /* ignore */ })
          }}
        >
          {copied ? 'Código copiado ✓' : 'Copiar código'}
        </button>
      )}
      {v.status === 'used' && v.applied_discount && <p className="muted">Aplicado: {formatPaid(v.applied_discount)}</p>}
    </article>
  )
}

