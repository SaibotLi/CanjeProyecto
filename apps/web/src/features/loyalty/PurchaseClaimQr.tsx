import {useCallback, useEffect, useRef, useState} from 'react'
import {PointsBadge} from '../../components/PointsBadge'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {createSerialVisiblePoll} from '../../lib/serialVisiblePoll'
import {formatPaid, formatPoints, readableCode} from './loyaltyData'
import {
  cancelPurchaseClaimQr,
  getPurchaseClaimStatus,
  purchaseQrPresentation,
  purchaseClaimUrl,
  type PurchaseToken,
} from './purchaseQr'

type Props = {
  token: PurchaseToken
  onUpdate: (next: PurchaseToken) => void
  onClose: () => void
  onClaimed: () => void
}

export function PurchaseClaimQr({token, onUpdate, onClose, onClaimed}: Props) {
  const auth = useAuth()
  const {business} = useBusiness()
  const [image, setImage] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [statusError, setStatusError] = useState(false)
  const pollRef = useRef<ReturnType<typeof createSerialVisiblePoll<PurchaseToken>> | null>(null)
  const cancelInFlight = useRef(false)

  const {remainingSec, showCode: remainingLocally, confirmingExpiry} = purchaseQrPresentation(token, now)
  const applyStatus = useCallback((next: PurchaseToken) => {
    if (next.status === 'pending') return
    onUpdate(next)
    if (next.status === 'claimed') onClaimed()
  }, [onUpdate, onClaimed])

  useEffect(() => {
    let active = true
    if (!remainingLocally) return
    void import('qrcode').then(({default:QRCode}) => QRCode.toDataURL(purchaseClaimUrl(window.location.origin, business.slug, token.id), {
      width: 260,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {dark: '#081015', light: '#ffffff'},
    }))
      .then(url => { if (active) setImage(url) })
      .catch(() => { if (active) setError('No pudimos renderizar el QR.') })
    return () => { active = false }
  }, [business.slug, token.id, remainingLocally])

  useEffect(() => {
    if (!remainingLocally) return
    let tick: ReturnType<typeof setInterval> | undefined
    const sync = () => {
      clearInterval(tick)
      if (document.visibilityState !== 'visible') return
      setNow(Date.now())
      tick = setInterval(() => setNow(Date.now()), 1000)
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => { clearInterval(tick); document.removeEventListener('visibilitychange', sync) }
  }, [remainingLocally])

  useEffect(() => {
    if (token.status !== 'pending' || busy) return
    const poll = createSerialVisiblePoll({
      read: signal => getPurchaseClaimStatus(auth.store, business.id, token.id, signal),
      publish: next => {
        setStatusError(false)
        if (next.status !== 'pending') { poll.stop(); applyStatus(next) }
      },
      fail: () => setStatusError(true),
      isVisible: () => document.visibilityState === 'visible',
      interval: 2500,
      maxInterval: 10000,
    })
    pollRef.current = poll
    poll.request()
    document.addEventListener('visibilitychange', poll.visibilityChanged)
    return () => {
      poll.stop()
      document.removeEventListener('visibilitychange', poll.visibilityChanged)
      if (pollRef.current === poll) pollRef.current = null
    }
  }, [auth.store, auth.revision, business.id, token.id, token.status, busy, applyStatus])

  useEffect(() => {
    // The countdown only controls presentation. Never infer an economic outcome
    // from the device clock, particularly when a scan races the deadline.
    if (confirmingExpiry) pollRef.current?.request()
  }, [confirmingExpiry])

  async function cancel() {
    if (cancelInFlight.current) return
    cancelInFlight.current = true
    pollRef.current?.stop()
    setBusy(true)
    setError('')
    try {
      const next = await cancelPurchaseClaimQr(auth.store, business.id, token.id)
      applyStatus(next)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No pudimos cancelar el QR.')
    } finally {
      cancelInFlight.current = false
      setBusy(false)
    }
  }

  const mm = Math.floor(remainingSec / 60)
  const ss = (remainingSec % 60).toString().padStart(2, '0')

  if (token.status === 'claimed') {
    return (
      <section className="purchase-qr-panel is-claimed" role="status" aria-live="polite">
        <span className="eyebrow">ACREDITADO CON ÉXITO</span>
        <h3>¡Puntos acreditados!</h3>
        <p>
          <strong>{token.claimed_customer_name || 'Cliente'}</strong>
          {token.claimed_customer_code ? ` · ${readableCode(token.claimed_customer_code)}` : ''}
        </p>
        <p className="purchase-qr-summary">
          {formatPaid(token.paid_amount)} · <PointsBadge>+{formatPoints(token.points_preview)} PTS</PointsBadge>
        </p>
        <button type="button" className="button-primary" onClick={onClose}>
          Listo · Nueva compra
        </button>
      </section>
    )
  }

  return (
    <section className="purchase-qr-panel" aria-live="polite">
      <div className="purchase-qr-top">
        <span className="eyebrow">MODO ATENCIÓN RÁPIDA · UN SOLO USO</span>
        {remainingLocally && <strong className="purchase-qr-timer" aria-hidden="true">{mm}:{ss}</strong>}
      </div>
      <h3>{remainingLocally ? 'Mostrale este QR al cliente' : token.status === 'pending' ? 'Confirmando el estado del QR' : token.status === 'expired' ? 'El QR llegó a su vencimiento' : 'QR cerrado'}</h3>
      <p className="purchase-qr-summary">
        {formatPaid(token.paid_amount)} · <PointsBadge>+{formatPoints(token.points_preview)} PTS</PointsBadge>
      </p>

      {token.status === 'pending' ? (
        <>
          {remainingLocally ? <>
            <div className="purchase-qr-box">
              {image && <img src={image} alt="QR de compra para que el cliente acredite sus puntos" width="260" height="260" />}
            </div>
            <p className="muted">El cliente lo escanea desde <strong>Mis puntos → Escanear QR de compra</strong> (o con su cámara) y suma los puntos al instante.</p>
          </> : <p role="status">El contador terminó. Estamos verificando si la compra fue acreditada. No generes otro QR hasta conocer el resultado.</p>}
          {statusError && <p role="status">No pudimos consultar el estado. Reintentaremos automáticamente mientras esta pantalla esté abierta.</p>}
          <div className="purchase-qr-actions">
            <button type="button" className="button-secondary" disabled={busy} onClick={() => void cancel()}>
              {busy ? 'Cerrando…' : confirmingExpiry ? 'Verificar y cerrar QR' : 'Cancelar QR'}
            </button>
            {(confirmingExpiry || statusError) && <button type="button" className="button-secondary" disabled={busy} onClick={() => pollRef.current?.request()}>Consultar estado</button>}
          </div>
        </>
      ) : token.status === 'expired' ? (
        <>
          <p className="muted">Cerrá este QR en el servidor antes de emitir otro. Si un cliente ya lo reclamó, verás la acreditación en lugar de cancelar la compra.</p>
          <button type="button" className="button-primary" disabled={busy} onClick={() => void cancel()}>{busy ? 'Verificando…' : 'Verificar y cerrar QR'}</button>
        </>
      ) : (
        <>
          <p className="muted">
            Este QR fue cancelado y ya no puede utilizarse.
          </p>
          <button type="button" className="button-primary" onClick={onClose}>
            Volver a la calculadora
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
