import {useRef,useState} from 'react'
import {useSearchParams} from 'react-router-dom'
import {PointsBadge} from '../../components/PointsBadge'
import {RewardInbox} from './RewardInbox'
import {RewardScanner} from './RewardScanner'
import {parseVoucherInput,discountPreview} from './rewardQr'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {decimal,formatPaid,formatPoints} from './loyaltyData'
import {
  lookupVoucher,
  consumeVoucher,
  voucherCode,
  rewardTypeLabels,
  RewardError,
  type InboxVoucher,
  type UseIntent,
  type Voucher,
} from './rewardData'

export function RewardValidation({disabled = false, onUsed}: {disabled?: boolean; onUsed?: () => void}) {
  const auth = useAuth()
  const {business} = useBusiness()
  const userId = auth.session!.user.id
  const key = `canje.reward.use:${business.id}:${userId}`

  const [pending, setPending] = useState<UseIntent | null>(() => {
    try {
      const raw = sessionStorage.getItem(key)
      if (!raw) return null
      const p = JSON.parse(raw)
      voucherCode(p.code)
      voucherCode(p.requestId)
      if (p.total !== undefined && p.total !== null) decimal(p.total)
      if (p.reference !== undefined && p.reference !== null && (typeof p.reference !== 'string' || p.reference.length > 120)) return null
      return p
    } catch {
      return null
    }
  })

  const [params] = useSearchParams()
  const [revision, setRevision] = useState(0)
  const [code, setCode] = useState(pending?.code ?? params.get('comprobante') ?? '')
  const [total, setTotal] = useState(pending?.total ?? '')
  const [reference, setReference] = useState(pending?.reference ?? '')
  const [voucher, setVoucher] = useState<Voucher | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [quickBusyId, setQuickBusyId] = useState<string | null>(null)
  const inFlight = useRef(false)

  const current = () => auth.store.getSnapshot().session?.user.id === userId && !auth.store.getSnapshot().signingOut

  async function lookup(input = code) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setVoucher(null)
    setMessage('')
    try {
      const result = await lookupVoucher(auth.store, business.id, parseVoucherInput(input, window.location.origin, business.slug))
      if (current()) {
        setVoucher(result)
        setCode(result.id)
        if (result.status === 'used') setMessage('Este comprobante ya fue entregado. No lo apliques nuevamente.')
      }
    } catch (cause) {
      if (current()) setMessage(cause instanceof Error ? cause.message : 'No pudimos comprobar el código.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  async function deliver(intentInput: UseIntent, targetVoucher?: Voucher) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    if (targetVoucher) setQuickBusyId(targetVoucher.id)
    setMessage('')
    try {
      try {
        sessionStorage.setItem(key, JSON.stringify(intentInput))
      } catch {
        throw new RewardError('No pudimos conservar el intento. No se envió la validación.', true)
      }
      setPending(intentInput)
      const result = await consumeVoucher(auth.store, business.id, intentInput)
      if (!current()) return
      setVoucher(result)
      setMessage(
        result.status==='expired'||result.status==='rejected'?'El canje está cerrado. Sus puntos fueron reintegrados; no entregues el premio.':result.reward_type === 'discount' && result.applied_discount
          ? `Descuento confirmado: aplicá ${formatPaid(result.applied_discount)} en este ticket.`
          : `Entrega confirmada: ${result.reward_title}.`,
      )
      try {
        sessionStorage.removeItem(key)
        setPending(null)
      } catch {
        /* Repeating the same intent remains safe. */
      }
      setRevision(v => v + 1)
      onUsed?.()
    } catch (cause) {
      if (current()) {
        setMessage(cause instanceof Error ? cause.message : 'No pudimos confirmar la entrega.')
        if (cause instanceof RewardError && cause.definite && !pending) {
          try {
            sessionStorage.removeItem(key)
            setPending(null)
          } catch {
            /* Retain intent. */
          }
        }
      }
    } finally {
      inFlight.current = false
      setBusy(false)
      setQuickBusyId(null)
    }
  }

  function handleQuickDeliver(item: InboxVoucher) {
    void deliver({requestId: crypto.randomUUID(), code: item.id, total: null, reference: null}, item)
  }

  function handleFormConsume() {
    if (pending) {
      void deliver(pending)
      return
    }
    const isDiscount = voucher?.reward_type === 'discount'
    try {
      const intent: UseIntent = {
        requestId: crypto.randomUUID(),
        code: voucherCode(code),
        total: isDiscount ? decimal(total) : null,
        reference: reference.trim() || null,
      }
      if (intent.reference && intent.reference.length > 120) {
        setMessage('La nota admite hasta 120 caracteres.')
        return
      }
      void deliver(intent)
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Revisá los datos ingresados.')
    }
  }

  const isDiscount = voucher?.reward_type === 'discount'
  let preview: {discount: string; payable: string} | null = null
  try {
    if (voucher && isDiscount && voucher.discount_amount) preview = discountPreview(total, voucher.discount_amount)
  } catch {
    /* Wait for a complete amount. */
  }

  return (
    <section className="reward-validator admin-editor" aria-labelledby="reward-validation-title">
      <h2 id="reward-validation-title">Entregar premios canjeados</h2>
      <p className="muted">Confirmá la entrega desde la bandeja en un toque o escaneando el QR del comprobante.</p>

      <RewardInbox
        disabled={disabled || busy || !!pending}
        revision={revision}
        busyId={quickBusyId}
        onQuickDeliver={handleQuickDeliver}
        onSelect={id => {
          setTotal('')
          setReference('')
          void lookup(id)
        }}
      />

      <details className="reward-manual-details" open={!!voucher || !!pending || !!params.get('comprobante')}>
        <summary>Escanear QR o buscar por código</summary>
        <div className="reward-alternative">
          <RewardScanner
            disabled={disabled || busy || !!pending}
            onRead={value => {
              setTotal('')
              setReference('')
              void lookup(value)
            }}
          />
          <label htmlFor="reward-code">Código o enlace del comprobante</label>
          <div className="code-entry">
            <input
              id="reward-code"
              value={code}
              maxLength={2048}
              autoComplete="off"
              spellCheck={false}
              disabled={disabled || busy || !!pending}
              onChange={e => {
                setCode(e.target.value)
                setVoucher(null)
              }}
            />
            <button type="button" className="button-secondary" disabled={disabled || busy || !!pending} onClick={() => void lookup()}>
              Comprobar
            </button>
          </div>
        </div>
      </details>

      {voucher && (
        <div className="reward-validation-result" role="status">
          <span className={`reward-type-pill reward-type-${voucher.reward_type}`}>
            {rewardTypeLabels[voucher.reward_type]}
          </span>
          <strong>
            {voucher.status === 'available' ? 'Comprobante disponible' : voucher.status==='used'?'Comprobante ya entregado':'Canje cerrado · puntos reintegrados'}
          </strong>
          <p>
            <strong>{voucher.reward_title}</strong> · <PointsBadge>{formatPoints(voucher.points_cost)} PTS</PointsBadge>
          </p>
          {voucher.reward_description && <p className="muted">{voucher.reward_description}</p>}
          {isDiscount && voucher.discount_amount && (
            <p className="muted">Tope de descuento: hasta {formatPaid(voucher.discount_amount)} sin vuelto.</p>
          )}
        </div>
      )}

      {(voucher?.status === 'available' || pending) && (
        <form
          className="auth-form"
          onSubmit={e => {
            e.preventDefault()
            handleFormConsume()
          }}
        >
          {isDiscount && (
            <>
              <label htmlFor="reward-total">Total del ticket antes del descuento · {business.currency}</label>
              <input
                id="reward-total"
                value={total}
                placeholder="10000"
                inputMode="decimal"
                required
                disabled={disabled || busy || !!pending}
                onChange={e => setTotal(e.target.value)}
              />
              {preview && (
                <div className="reward-ticket-preview">
                  <p>Descuento <strong>{formatPaid(preview.discount)}</strong></p>
                  <p>Total a cobrar <strong>{formatPaid(preview.payable)}</strong></p>
                </div>
              )}
            </>
          )}
          <details>
            <summary>Nota o referencia opcional</summary>
            <label htmlFor="reward-ticket">Referencia (opcional)</label>
            <input
              id="reward-ticket"
              value={reference}
              placeholder="Ej.: Caja 1"
              maxLength={120}
              disabled={disabled || busy || !!pending}
              onChange={e => setReference(e.target.value)}
            />
          </details>
          <button className="button-primary" type="submit" disabled={disabled || busy}>
            {busy
              ? 'Confirmando…'
              : pending
                ? 'Recuperar misma validación'
                : isDiscount
                  ? 'Confirmar uso y aplicar descuento'
                  : 'Confirmar entrega ✓'}
          </button>
        </form>
      )}

      {message && <p role="status">{message}</p>}
    </section>
  )
}
