import {useEffect, useState} from 'react'
import {PointsBadge} from '../../components/PointsBadge'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {formatPaid, formatPoints, readableCode} from './loyaltyData'
import {
  cancelPurchaseClaimQr,
  getPurchaseClaimStatus,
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

  const expiresMs = Date.parse(token.expires_at)
  const remainingSec = Math.max(0, Math.ceil((expiresMs - now) / 1000))
  const effectiveStatus = token.status === 'pending' && remainingSec <= 0 ? 'expired' : token.status

  useEffect(() => {
    let active = true
    if (effectiveStatus !== 'pending') return
    void import('qrcode').then(({default:QRCode}) => QRCode.toDataURL(purchaseClaimUrl(window.location.origin, business.slug, token.id), {
      width: 260,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {dark: '#081015', light: '#ffffff'},
    }))
      .then(url => { if (active) setImage(url) })
      .catch(() => { if (active) setError('No pudimos renderizar el QR.') })
    return () => { active = false }
  }, [business.slug, token.id, effectiveStatus])

  useEffect(() => {
    if (effectiveStatus !== 'pending') return
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(tick)
  }, [effectiveStatus])

  useEffect(() => {
    if (effectiveStatus !== 'pending') return
    let active = true
    const poll = setInterval(() => {
      if (document.visibilityState !== 'visible') return
      void getPurchaseClaimStatus(auth.store, business.id, token.id)
        .then(next => {
          if (!active) return
          if (next.status !== token.status) {
            onUpdate(next)
            if (next.status === 'claimed') onClaimed()
          }
        })
        .catch(() => { /* Retry quietly on next interval. */ })
    }, 2500)
    return () => { active = false; clearInterval(poll) }
  }, [auth.store, business.id, token.id, token.status, effectiveStatus, onUpdate, onClaimed])

  async function cancel() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const next = await cancelPurchaseClaimQr(auth.store, business.id, token.id)
      onUpdate(next)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No pudimos cancelar el QR.')
    } finally {
      setBusy(false)
    }
  }

  const mm = Math.floor(remainingSec / 60)
  const ss = (remainingSec % 60).toString().padStart(2, '0')

  if (effectiveStatus === 'claimed') {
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
        <span className="eyebrow">MODO BARRA RÁPIDA · UN SOLO USO</span>
        {effectiveStatus === 'pending' && <strong className="purchase-qr-timer">{mm}:{ss}</strong>}
      </div>
      <h3>Mostrale este QR al cliente</h3>
      <p className="purchase-qr-summary">
        {formatPaid(token.paid_amount)} · <PointsBadge>+{formatPoints(token.points_preview)} PTS</PointsBadge>
      </p>

      {effectiveStatus === 'pending' ? (
        <>
          <div className="purchase-qr-box">
            {image && <img src={image} alt="QR de compra para que el cliente acredite sus puntos" width="260" height="260" />}
          </div>
          <p className="muted">
            El cliente lo escanea desde <strong>Mis puntos → Escanear QR de compra</strong> (o con su cámara) y suma los puntos al instante.
          </p>
          <div className="purchase-qr-actions">
            <button type="button" className="button-secondary" disabled={busy} onClick={() => void cancel()}>
              {busy ? 'Cancelando…' : 'Cancelar QR'}
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="muted">
            {effectiveStatus === 'cancelled'
              ? 'Este QR fue cancelado y ya no puede utilizarse.'
              : 'El tiempo de 90 segundos venció sin ser escaneado. Podés generar uno nuevo.'}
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
