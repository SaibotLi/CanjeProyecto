import {OwnRewardProgress} from '../features/loyalty/PurchaseRequests'
import {useCallback, useEffect, useRef, useState} from 'react'
import {Link, useSearchParams} from 'react-router-dom'
import {PointsBadge} from '../components/PointsBadge'
import {notifyAchievements} from '../features/achievements/useAchievements'
import {CustomerQr} from '../features/loyalty/PersonalQrCard'
import {RewardScanner} from '../features/loyalty/RewardScanner'
import {claimPurchaseQr, parsePurchaseQr} from '../features/loyalty/purchaseQr'
import {PageHeading} from '../components/PageHeading'
import {AuthStatus} from '../features/auth/components/AuthStatus'
import {useAuth} from '../features/auth/authContext'
import {formatPaid, formatPoints, readOwnCode, readableCode, type Receipt} from '../features/loyalty/loyaltyData'
import {useLoyaltyRead} from '../features/loyalty/useLoyaltyRead'
import {useHistory} from '../features/loyalty/useHistory'
import {useBusiness} from '../features/business/businessContext'
import {LoyaltyHistory} from '../features/loyalty/LoyaltyHistory'
import {AuthRequired} from '../features/auth/AuthRequired'
import {businessPath} from '../features/business/businessRoutes'
import '../features/loyalty/loyalty.css'
import '../features/loyalty/reward-scanner.css'

export function PointsPage() {
  const auth = useAuth()
  const {business} = useBusiness()
  if (!business.loyaltyEnabled) {
    return auth.session ? <ArchivedPoints key={`${auth.session.user.id}:${business.id}`} /> : <PointsUnavailable />
  }
  return <AuthRequired>{auth.session ? <OwnPoints key={`${auth.session.user.id}:${business.id}`} userId={auth.session.user.id} /> : null}</AuthRequired>
}

function PointsUnavailable() {
  const {business} = useBusiness()
  return (
    <section className="auth-panel">
      <h1>Función no disponible</h1>
      <p>Esta función no forma parte del servicio actual de este comercio.</p>
      <Link className="button-primary" to={businessPath(business.slug)}>Volver a la carta</Link>
    </section>
  )
}

function ArchivedPoints() {
  const auth = useAuth()
  const {business} = useBusiness()
  const result = useHistory(auth.store.getClient(), business.id, true, auth.revision)
  if (!result.data) {
    return (
      <section className="auth-panel">
        <AuthStatus error={result.error} message={result.error ? 'No pudimos consultar tu historial.' : 'Consultando tu actividad anterior…'} />
        {result.error && <button className="button-secondary" onClick={() => { void result.refresh() }}>Reintentar</button>}
      </section>
    )
  }
  if (!result.entries.length) return <PointsUnavailable />
  return (
    <div className="loyalty-workspace">
      <PageHeading eyebrow={business.name} title="Tu historial anterior" description="El servicio está deshabilitado. Tus movimientos se conservan para consulta." />
      <p>Saldo histórico: <PointsBadge>{formatPoints(result.data.balance!)} PTS</PointsBadge></p>
      <LoyaltyHistory entries={result.entries} more={result.more} />
      <Link className="text-link" to={businessPath(business.slug)}>Volver a la carta</Link>
    </div>
  )
}

function OwnPoints({userId}: {userId: string}) {
  const auth = useAuth()
  const client = auth.store.getClient()
  const {business} = useBusiness()
  const [params, setParams] = useSearchParams()
  const [balanceTick, setBalanceTick] = useState(0)
  const [claimBusy, setClaimBusy] = useState(false)
  const [claimError, setClaimError] = useState('')
  const [claimedReceipt, setClaimedReceipt] = useState<Receipt | null>(null)
  const claiming = useRef(false)
  const handledUrlToken = useRef<string | null>(null)

  const load = useCallback(async () => ({
    code: business.loyaltyEnabled ? await readOwnCode(client, userId) : null,
  }), [client, userId, business.loyaltyEnabled])

  const details = useLoyaltyRead(load, auth.revision)
  const history = useHistory(client, business.id, true, auth.revision + balanceTick)
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)

  const copy = async () => {
    try {
      if (details.data?.code) await navigator.clipboard.writeText(details.data.code)
      setCopied(true)
      setCopyError(false)
    } catch {
      setCopyError(true)
    }
  }

  const handleClaimQr = useCallback(async (raw: string) => {
    if (claiming.current) return
    claiming.current = true
    setClaimBusy(true)
    setClaimError('')
    setClaimedReceipt(null)
    try {
      const tokenId = parsePurchaseQr(raw, window.location.origin, business.slug)
      const result = await claimPurchaseQr(auth.store, business.id, tokenId)
      setClaimedReceipt(result)
      setBalanceTick(t => t + 1)
      notifyAchievements()
    } catch (cause) {
      setClaimError(cause instanceof Error ? cause.message : 'No pudimos acreditar los puntos de este QR.')
    } finally {
      claiming.current = false
      setClaimBusy(false)
    }
  }, [auth.store, business.id, business.slug])

  const purchaseParam = params.get('compra')
  useEffect(() => {
    if (!purchaseParam || handledUrlToken.current === purchaseParam) return
    handledUrlToken.current = purchaseParam
    void handleClaimQr(purchaseParam).finally(() => {
      setParams(prev => {
        const next = new URLSearchParams(prev)
        next.delete('compra')
        return next
      }, {replace: true, preventScrollReset: true})
    })
  }, [purchaseParam, handleClaimQr, setParams])

  return (
    <div className="loyalty-workspace points-workspace">
      <PageHeading
        eyebrow={business.name}
        title="Mis puntos"
        description={
          business.loyaltyEnabled
            ? 'Tu saldo, tus consumos confirmados y dos formas rápidas de sumar puntos.'
            : 'Fidelización no está disponible. Tu historial anterior se conserva para consulta.'
        }
      />

      {details.busy && !details.data && <AuthStatus message="Cargando tu cuenta de puntos…" />}
      {details.error && (
        <div role="alert">
          No pudimos actualizar tu código y negocio.{' '}
          <button type="button" className="button-secondary" onClick={() => { void details.refresh() }}>Reintentar</button>
        </div>
      )}

      {claimedReceipt && (
        <section className="operation-receipt" role="status">
          <h2>¡Puntos sumados!</h2>
          <p>Compra registrada por {formatPaid(claimedReceipt.paid_amount)}</p>
          <strong><PointsBadge>+{formatPoints(claimedReceipt.points_delta)} PTS</PointsBadge></strong>
          <p className="muted">Ya están disponibles en tu saldo de {business.name}.</p>
        </section>
      )}

      <PointBalance result={history} businessName={business.name} />
      <OwnRewardProgress/>

      <div className="points-actions-heading"><h2>Sumá puntos</h2><a className="text-link" href="#point-movements">Ver movimientos</a></div>

      {business.loyaltyEnabled && (
        <section className="customer-code-card purchase-scan-card" aria-labelledby="scan-purchase-title">
          <span className="eyebrow">DESPUÉS DE PAGAR</span>
          <h2 id="scan-purchase-title">Escaneá el QR de compra</h2>
          <p className="muted">Si el personal te muestra un QR, escanealo para confirmar tus puntos.</p>
          <RewardScanner
            label={claimBusy ? 'Acreditando puntos…' : 'Escanear QR de compra'}
            disabled={claimBusy}
            onRead={value => { void handleClaimQr(value) }}
          />
          {claimError && <p role="alert">{claimError}</p>}
        </section>
      )}

      {business.loyaltyEnabled && details.data?.code && (
        <section className="customer-code-card personal-code-card" aria-labelledby="personal-code-title">
          <h2 id="personal-code-title">Mostrá tu QR personal</h2>
          <CustomerQr code={details.data.code} />
          <p className="customer-code">{readableCode(details.data.code)}</p>
          <button type="button" className="button-secondary" onClick={() => { void copy() }}>
            {copied ? 'Código copiado' : 'Copiar código'}
          </button>
          {copyError && <p role="alert">No pudimos copiarlo. Podés seleccionar el código y copiarlo manualmente.</p>}
        </section>
      )}
      <PointMovements result={history} />
    </div>
  )
}

function PointBalance({result, businessName}: {result: ReturnType<typeof useHistory>; businessName: string}) {
  const {business} = useBusiness()
  return (
    <>
      <section className="balance-card balance-rewards-card">
        <div>
          <p className="eyebrow">SALDO DISPONIBLE · {businessName}</p>
          <p className="balance-number" aria-live="polite">
            {result.data?.balance != null ? <PointsBadge large>{formatPoints(result.data.balance)} PTS</PointsBadge> : <span className="balance-unavailable">{result.busy ? 'Consultando…' : 'Sin lectura'}</span>}
          </p>
        </div>
        <button type="button" className="button-secondary" disabled={result.busy} onClick={() => { void result.refresh() }}>
          {result.busy ? 'Actualizando…' : 'Actualizar saldo'}
        </button>
        <div className="balance-rewards-footer">
          <Link className="button-primary" to={businessPath(business.slug, 'rewards')}>
            Ver premios y canjear
          </Link>
        </div>
      </section>
      {result.error && (
        <AuthStatus error message={result.data ? 'No pudimos actualizar el saldo. La última lectura sigue visible; reintentá al recuperar la conexión.' : 'No pudimos consultar tu saldo. Reintentá al recuperar la conexión.'} />
      )}
    </>
  )
}

function PointMovements({result}: {result: ReturnType<typeof useHistory>}) {
  return <section id="point-movements" className="point-movements">
      <div className="section-heading"><h2>Mis movimientos</h2></div>
      {result.busy && !result.data
        ? <AuthStatus message="Cargando movimientos…" />
        : result.data && <LoyaltyHistory entries={result.entries} more={result.more} />}
      <p className="context-note">
        El saldo disponible incluye los puntos de compras confirmadas, logros reclamados y premios de ranking, menos los puntos canjeados y los ajustes correspondientes.
      </p>
    </section>
}

