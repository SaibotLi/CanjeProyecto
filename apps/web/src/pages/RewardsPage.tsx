import {useCallback, useMemo, useRef, useState} from 'react'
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
  type RewardType,
  type Voucher,
} from '../features/loyalty/rewardData'
import '../features/loyalty/rewards.css'

type FilterId = 'all' | 'deals' | 'free' | 'vip'

const filterGroups: {id: FilterId; label: string; types?: RewardType[]}[] = [
  {id: 'all', label: 'Todos'},
  {id: 'deals', label: '50% OFF y 2x1', types: ['points_and_cash', 'bogo', 'discount']},
  {id: 'free', label: 'Gratis', types: ['free_item']},
  {id: 'vip', label: 'Upgrades y VIP', types: ['upgrade', 'experience']},
]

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
  const [confirmOfferId, setConfirmOfferId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [issued, setIssued] = useState<Voucher | null>(null)
  const inFlight = useRef(false)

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
        throw new RewardError('No pudimos conservar el intento en este navegador. No se envió el canje.', true)
      }
      const nextPending = {requestId, offerId: offer.id, title: offer.title}
      setPending(nextPending)
      const voucher = await claimReward(auth.store, business.id, requestId, offer.id)
      if (!current()) return
      setIssued(voucher)
      setConfirmOfferId(null)
      setMessage('¡Canje confirmado! Ya aparece en la bandeja del personal. También podés mostrar tu QR abajo.')
      try {
        window.sessionStorage.removeItem(key)
        setPending(null)
      } catch {
        setMessage('Canje confirmado. Conservá tu comprobante en Mis comprobantes.')
      }
      await account.refresh()
    } catch (cause) {
      if (current()) {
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

  const visibleOffers = useMemo(() => {
    const group = filterGroups.find(g => g.id === filter)
    if (!group?.types) return offers
    return offers.filter(o => group.types!.includes(o.reward_type))
  }, [offers, filter])

  const loadedVouchers = account.data?.vouchers ?? []
  const vouchers = issued && !loadedVouchers.some(v => v.id === issued.id) ? [issued, ...loadedVouchers] : loadedVouchers
  const hasMultipleGroups = offers.length > 3

  return (
    <div className="rewards-workspace">
      <PageHeading
        eyebrow={business.name}
        title="Usar mis puntos"
        description="Canjeá tus puntos por tragos, 50% OFF, 2x1, upgrades y experiencias."
      />

      {account.error && (
        <div role="alert">
          <p>No pudimos cargar tus recompensas. Reintentá en unos segundos.</p>
          <button type="button" className="button-secondary" onClick={() => void account.refresh()}>
            Reintentar
          </button>
        </div>
      )}
      {account.busy && !account.data && <p role="status">Consultando saldo y premios…</p>}

      {account.data && (
        <div className="rewards-balance-strip">
          <p className="rewards-available">
            Saldo disponible: <PointsBadge>{formatPoints(account.data.balance)} PTS</PointsBadge>
          </p>
          <span className="muted">Sumás 1 punto cada {formatPaid(account.data.currency_per_point)}</span>
        </div>
      )}

      {pending && (
        <section className="rewards-preview-notice">
          <div>
            <strong>Hay un canje pendiente de confirmar ({pending.title})</strong>
            <p>Recuperá el mismo intento. No se crearán comprobantes duplicados ni se cobrarán dos veces los puntos.</p>
            <button
              type="button"
              className="button-primary"
              disabled={busy}
              onClick={() => void claim({id: pending.offerId, title: pending.title}, pending.requestId)}
            >
              {busy ? 'Verificando…' : 'Recuperar mismo canje'}
            </button>
          </div>
        </section>
      )}

      {message && <p role="status" className="rewards-status-message">{message}</p>}

      {hasMultipleGroups && (
        <div className="rewards-filter-bar" role="tablist" aria-label="Filtrar recompensas">
          {filterGroups.map(g => (
            <button
              key={g.id}
              type="button"
              role="tab"
              aria-selected={filter === g.id}
              className={`rewards-filter-pill ${filter === g.id ? 'is-active' : ''}`}
              onClick={() => setFilter(g.id)}
            >
              {g.label}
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
              confirming={confirmOfferId === offer.id}
              disabled={busy || !!pending || account.busy || account.error}
              onStartConfirm={() => setConfirmOfferId(offer.id)}
              onCancelConfirm={() => setConfirmOfferId(null)}
              onConfirm={() => void claim(offer)}
            />
          ))}
          {visibleOffers.length === 0 && (
            <p className="muted">No hay premios en esta categoría por el momento.</p>
          )}
        </div>
      ) : account.data && (
        <p>Este comercio todavía no tiene recompensas configuradas.</p>
      )}

      <section aria-labelledby="my-vouchers">
        <h2 id="my-vouchers">Mis comprobantes</h2>
        <p className="muted">
          Al canjear, tu premio aparece automáticamente en la bandeja del personal de {business.name}. También podés mostrar tu QR.
        </p>
        <div className="reward-voucher-list">
          {vouchers.map(v => <VoucherCard key={v.id} voucher={v} />)}
          {account.data && !vouchers.length && <p className="muted">Todavía no tenés comprobantes canjeados.</p>}
        </div>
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
  confirming,
  disabled,
  onStartConfirm,
  onCancelConfirm,
  onConfirm,
}: {
  offer: RewardOffer
  balance: bigint
  confirming: boolean
  disabled: boolean
  onStartConfirm: () => void
  onCancelConfirm: () => void
  onConfirm: () => void
}) {
  const cost = BigInt(offer.points_cost)
  const affordable = balance >= cost
  const missing = affordable ? 0n : cost - balance
  const pct = cost > 0n ? Math.min(100, Number((balance > 0n ? balance : 0n) * 100n / cost)) : 0

  return (
    <article className={`rewards-offer-card ${affordable ? 'is-affordable' : ''}`}>
      <div className="rewards-offer-top">
        <span className={`reward-type-pill reward-type-${offer.reward_type}`}>
          {rewardTypeLabels[offer.reward_type]}
        </span>
        <span className="reward-points-cost">
          <PointsBadge>{formatPoints(offer.points_cost)} PTS</PointsBadge>
        </span>
      </div>

      <h3>
        {offer.reward_type === 'discount' && offer.discount_amount ? `${formatPaid(offer.discount_amount)} OFF · ` : ''}
        {offer.title}
      </h3>
      {offer.description && <p className="rewards-caption">{offer.description}</p>}

      {!offer.enabled ? (
        <p className="muted" role="status">Canjes pausados temporalmente.</p>
      ) : !affordable ? (
        <div className="rewards-progress-wrap">
          <progress max={100} value={pct} aria-label={`Progreso para ${offer.title}`} />
          <span className="muted">Te faltan {formatPoints(missing.toString())} PTS</span>
        </div>
      ) : !confirming ? (
        <button className="button-primary" type="button" disabled={disabled} onClick={onStartConfirm}>
          Canjear por {formatPoints(offer.points_cost)} PTS
        </button>
      ) : (
        <div className="reward-confirmation">
          <p>¿Confirmás canjear <strong>{offer.title}</strong> por {formatPoints(offer.points_cost)} puntos?</p>
          <div className="operator-links">
            <button type="button" className="button-secondary" disabled={disabled} onClick={onCancelConfirm}>
              Volver
            </button>
            <button type="button" className="button-primary" disabled={disabled} onClick={onConfirm}>
              Confirmar canje
            </button>
          </div>
        </div>
      )}
    </article>
  )
}

function VoucherCard({voucher: v}: {voucher: Voucher}) {
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState(false)
  return (
    <article className={`reward-voucher ${v.status === 'used' ? 'reward-voucher-used' : ''}`}>
      <div className="rewards-offer-top">
        <span className="eyebrow">{v.status === 'available' ? 'DISPONIBLE · UN SOLO USO' : 'ENTREGADO'}</span>
        <span className={`reward-type-pill reward-type-${v.reward_type}`}>{rewardTypeLabels[v.reward_type]}</span>
      </div>
      <h3>
        {v.reward_type === 'discount' && v.discount_amount ? `${formatPaid(v.discount_amount)} OFF · ` : ''}
        {v.reward_title}
      </h3>
      <p><PointsBadge>{formatPoints(v.points_cost)} PTS</PointsBadge> canjeados</p>
      {v.status === 'available' && <VoucherQr id={v.id} />}
      <code className="reward-voucher-code">{v.id}</code>
      {v.status === 'available' && (
        <button
          type="button"
          className="button-secondary"
          onClick={() => {
            void navigator.clipboard.writeText(v.id).then(() => { setCopied(true); setError(false) }).catch(() => setError(true))
          }}
        >
          {copied ? 'Código copiado' : 'Copiar código'}
        </button>
      )}
      {error && <p role="alert">No pudimos copiarlo. Seleccioná el código manualmente.</p>}
      {v.status === 'used' && v.applied_discount && <p>Descuento aplicado: {formatPaid(v.applied_discount)}.</p>}
    </article>
  )
}
