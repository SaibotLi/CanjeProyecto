import {Icon, type IconName} from '../../components/Icon'
import {useCallback, useEffect, useRef, useState, type FormEvent} from 'react'
import {Link} from 'react-router-dom'
import {authEntryPath} from '../auth/authNavigation'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {businessPath} from '../business/businessRoutes'
import {useLoyaltyRead} from '../loyalty/useLoyaltyRead'
import {CustomerPurchaseBuilder, OwnOrders} from '../loyalty/PurchaseRequests'
import {usePurchaseSettings} from '../loyalty/usePurchaseSettings'
import type {MenuItem} from '../menu/types'
import {deliveryError, deliveryMoney, deliverySteps, openDelivery, validPaymentLink, type DeliveryOptions, type DeliveryOrder} from './deliveryModel'
import {DeliveryStageGlyph} from './DeliveryStageGlyph'
import './delivery.css'

function useDeliveryOptions(manage = false) {
  const {store, revision} = useAuth()
  const {business} = useBusiness()
  const load = useCallback(async () => {
    const {data, error} = await store.getClient().rpc('delivery_options', {p_business: business.id, p_manage: manage}).abortSignal(AbortSignal.timeout(12000))
    if (!manage && error?.code === 'PGRST202') return null
    if (error) throw error
    return data
  }, [store, business.id, manage])
  return useLoyaltyRead(load, revision, !manage)
}

function useDeliveryOrders(staff: boolean, enabled: boolean, watchNew = false) {
  const {store, revision} = useAuth()
  const {business} = useBusiness()
  const load = useCallback(async () => {
    if (!enabled) return []
    const {data, error} = await store.getClient().rpc('list_delivery_orders', {p_business: business.id, p_staff: staff}).abortSignal(AbortSignal.timeout(12000))
    if (error?.code === 'PGRST202') return []
    if (error) throw error
    return data
  }, [store, business.id, staff, enabled])
  const state = useLoyaltyRead(load, revision, enabled)
  const {refresh, data} = state
  const polling = enabled && (watchNew || !!data?.some(openDelivery))
  useEffect(() => {
    if (!polling) return
    const update = () => { if (!document.hidden) void refresh() }
    const timer = window.setInterval(update, 20000)
    return () => window.clearInterval(timer)
  }, [polling, refresh])
  return state
}

export function DeliveryCustomer({items, pointsEnabled = false, divisor = 100}: {
  items: MenuItem[]; pointsEnabled?: boolean; divisor?: number
}) {
  const auth = useAuth()
  const {business} = useBusiness()
  const options = useDeliveryOptions()
  const purchase = usePurchaseSettings(pointsEnabled)
  const signedIn = !!auth.session && !auth.signingOut && !auth.logoutError
  const orders = useDeliveryOrders(false, signedIn)
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'onsite' | 'delivery' | null>(null)
  const active = orders.data?.find(openDelivery)
  const last = active ?? orders.data?.[0]
  const onsite = purchase.data?.enabled ? purchase.data : null
  const delivery = options.data?.enabled && !active ? options.data : null
  const currentMode = onsite && delivery ? mode : onsite ? 'onsite' : delivery ? 'delivery' : null

  if (!onsite && !delivery && !last && !orders.error) return null
  return <section className="delivery-panel" aria-label="Pedidos">
    {last && <DeliveryProgress key={last.id} order={last} refresh={orders.refresh}/>}
    {orders.error && <p role="alert">No pudimos actualizar el seguimiento. <button type="button" className="button-secondary" onClick={() => void orders.refresh()}>Reintentar</button></p>}
    {(onsite || delivery) && <div className="delivery-stack">
      <button type="button" className={open ? 'button-secondary' : 'delivery-cta'} aria-expanded={open} onClick={() => setOpen(value => !value)}>
        {open ? 'Cerrar pedido' : <><Icon name="arrow"/> Armar mi pedido</>}
      </button>
      {open && onsite && delivery && <fieldset className="delivery-mode">
        <legend>¿Cómo querés recibir tu pedido?</legend>
        <label><input type="radio" name="order-mode" checked={mode === 'onsite'} onChange={() => setMode('onsite')}/> En el local</label>
        <label><input type="radio" name="order-mode" checked={mode === 'delivery'} onChange={() => setMode('delivery')}/> Con envío</label>
      </fieldset>}
      {open && onsite && <div hidden={currentMode !== 'onsite'}>
        <CustomerPurchaseBuilder items={items.filter(item => onsite.item_ids.includes(item.id))} divisor={divisor} requireTable={onsite.require_table}/>
      </div>}
      {open && delivery && <div className="delivery-checkout" hidden={currentMode !== 'delivery'}>
        {delivery.area && <p>{delivery.area}</p>}
        {signedIn
          ? <DeliveryForm items={items} options={delivery} onSent={() => {setOpen(false); void orders.refresh()}}/>
          : <Link className="button-primary" to={authEntryPath('/login', businessPath(business.slug))}>Ingresá con tu correo confirmado</Link>}
      </div>}
    </div>}
    {signedIn && onsite && <OwnOrders/>}
  </section>
}

function DeliveryForm({items, options, onSent}: {items: MenuItem[]; options: DeliveryOptions; onSent: () => void}) {
  const {store, session} = useAuth()
  const {business} = useBusiness()
  const account = session?.user
  const verifiedEmail = account?.email_confirmed_at ? account.email : undefined
  const [cart, setCart] = useState<Record<string, number>>({})
  const [preferredMethod, setMethod] = useState(options.pay_on_delivery ? 'on_delivery' : 'prepaid')
  const hasBoth = options.pay_on_delivery && options.prepaid
  const method = hasBoth ? preferredMethod : options.prepaid ? 'prepaid' : 'on_delivery'
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const request = useRef<string | null>(null)
  const inFlight = useRef(false)
  const available = items.filter(item => item.isAvailable && item.price > 0)
  const selected = available.filter(item => cart[item.id] > 0)
  const total = (selected.reduce((sum, item) => sum + Math.round(item.price * 100) * cart[item.id], 0) + Math.round(options.fee * 100)) / 100

  function change(id: string, quantity: number) {
    request.current = null
    setCart(previous => ({...previous, [id]: Math.max(0, Math.min(quantity, 20))}))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current || !selected.length) return
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name')).trim()
    const address = String(form.get('address')).trim()
    const phone = String(form.get('phone')).trim()
    const digits = phone.replace(/[^0-9]/g, '')
    if (!verifiedEmail || !form.has('confirmAddress') || name.length < 3 || address.length < 5 ||
        !/^\+?[0-9 ()-]+$/.test(phone) || digits.length < 8 || digits.length > 15 || /^([0-9])\1+$/.test(digits)) {
      setMessage('Revisá el nombre, la dirección y el teléfono antes de enviar.')
      return
    }
    inFlight.current = true
    setBusy(true)
    setMessage('')
    request.current ??= crypto.randomUUID()
    try {
      const {error} = await store.getClient().rpc('submit_delivery_order', {
        p_business: business.id, p_request: request.current,
        p_name: name, p_address: address, p_phone: phone, p_method: method,
        p_items: Object.fromEntries(selected.map(item => [item.id, cart[item.id]])), p_expected_total: total,
      })
      if (error) { setMessage(deliveryError(error.message)); return }
      onSent()
    } catch { setMessage('No pudimos confirmar el envío del pedido. Reintentá.') }
    finally { inFlight.current = false; setBusy(false) }
  }

  if (!verifiedEmail) return <p role="status">Confirmá el correo de tu cuenta para pedir con envío. Si ya lo confirmaste, volvé a ingresar.</p>

  return <form onSubmit={submit} onChange={() => {request.current = null}}>
    <fieldset disabled={busy} className="delivery-stack">
      <legend>Armá tu pedido</legend>
      <div className="delivery-products">{available.map(item => <div className="delivery-product" key={item.id}>
        <div><strong>{item.name}</strong><small>{deliveryMoney(item.price)}</small></div>
        <button type="button" className="button-secondary" disabled={!cart[item.id]} aria-label={`Quitar ${item.name}`} onClick={() => change(item.id, (cart[item.id] ?? 0) - 1)}>−</button>
        <span>{cart[item.id] ?? 0}</span>
        <button type="button" className="button-secondary" disabled={cart[item.id] >= 20 || (selected.length >= 30 && !cart[item.id])} aria-label={`Agregar ${item.name}`} onClick={() => change(item.id, (cart[item.id] ?? 0) + 1)}>+</button>
      </div>)}</div>
      {!available.length && <p>El comercio todavía no tiene productos disponibles para envío.</p>}
      <label>Nombre y apellido<input name="name" autoComplete="name" required minLength={3} maxLength={100}/></label>
      <label>Correo confirmado<input type="email" autoComplete="email" readOnly value={verifiedEmail}/></label>
      <label>Dirección de entrega<input name="address" autoComplete="street-address" required minLength={5} maxLength={240} placeholder="Calle, número y piso o departamento"/></label>
      <label>Teléfono<input type="tel" name="phone" autoComplete="tel" required minLength={7} maxLength={30}/></label>
      {hasBoth ? <label>Cómo querés pagar<select value={method} onChange={event => setMethod(event.target.value)}>
        {options.pay_on_delivery && <option value="on_delivery">Al recibir</option>}
        {options.prepaid && <option value="prepaid">Mercado Pago por adelantado</option>}
      </select></label> : <p><strong>{method === 'prepaid' ? 'Pago anticipado por Mercado Pago' : 'Pago al recibir'}</strong></p>}
      <label className="delivery-check"><input type="checkbox" name="confirmAddress" required/> Confirmo que la dirección es correcta y pueden contactarme en este teléfono.</label>
      <p>Envío {deliveryMoney(options.fee)} · <strong>Total {deliveryMoney(total)}</strong></p>
      <button className="button-primary" disabled={!selected.length}>{busy ? 'Enviando…' : 'Enviar pedido'}</button>
    </fieldset>
    {message && <p role="alert">{message}</p>}
  </form>
}

function useDeliveryAction(order: DeliveryOrder, refresh: () => Promise<unknown>) {
  const {store} = useAuth()
  const {business} = useBusiness()
  const locked = useRef(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function change(action: string, reference = '') {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setMessage('')
    try {
      const {error} = await store.getClient().rpc('advance_delivery_order', {
        p_business: business.id, p_order: order.id, p_action: action, p_reference: reference,
      })
      if (error) setMessage(deliveryError(error.message))
      await refresh()
    } catch { setMessage('No pudimos actualizar el pedido. Reintentá.') }
    finally { locked.current = false; setBusy(false) }
  }
  return {change, busy, message}
}

const deliveryStageIcons: Record<DeliveryOrder['status'], IconName> = {
  awaiting_payment: 'history', pending: 'menu', preparing: 'sparkle', on_the_way: 'arrow',
  delivered: 'award', declined: 'more', cancelled: 'more',
}

const deliveryStageCopy: Partial<Record<DeliveryOrder['status'], string>> = {
  awaiting_payment: 'Informá el pago para que el comercio pueda revisar tu pedido.',
  pending: 'El comercio está revisando tu pedido.',
  preparing: 'Te avisamos acá cuando salga para tu dirección.',
  on_the_way: 'Tené a mano el teléfono por si necesitan contactarte.',
  delivered: '¡Que lo disfrutes!',
  declined: 'El comercio no pudo tomar tu pedido.',
}

function DeliveryProgress({order, refresh}: {order: DeliveryOrder; refresh: () => Promise<unknown>}) {
  const {change, busy, message} = useDeliveryAction(order, refresh)
  const [reference, setReference] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const step = deliverySteps.findIndex(([status]) => status === order.status)
  const currentStage = deliverySteps[step]?.[0]
  const extraStatus: Partial<Record<DeliveryOrder['status'], string>> = {
    awaiting_payment: 'Esperando tu pago', declined: 'Pedido rechazado', cancelled: 'Pedido cancelado',
  }
  const reviewingPayment = order.status === 'pending' && order.payment_method === 'prepaid'
  const detail = reviewingPayment ? 'El comercio va a verificar el pago antes de preparar tu pedido.' : deliveryStageCopy[order.status]
  const status = reviewingPayment
    ? 'Estamos revisando tu pago'
    : order.status === 'preparing' ? 'Estamos preparando tu pedido' : deliverySteps[step]?.[1] ?? extraStatus[order.status]
  return <div className="delivery-stack">
    <section className="delivery-quest" data-stage={order.status} aria-label="Tu pedido con envío">
      <div className="delivery-quest-heading" aria-live="polite" aria-atomic="true">
        <span className="delivery-quest-icon">{currentStage ? <DeliveryStageGlyph stage={currentStage}/> : <Icon name={deliveryStageIcons[order.status]}/>}</span>
        <div className="delivery-quest-copy">
          <p className="eyebrow">{step < 0 ? 'Tu pedido con envío' : `Tu pedido con envío · Paso ${step + 1} de ${deliverySteps.length}`}</p>
          <h2>{order.status === 'on_the_way' ? 'Tu pedido ya salió' : status}</h2>
          {detail && <p>{detail}</p>}
        </div>
      </div>
      {step >= 0 && <ol className="delivery-steps" aria-label="Seguimiento del pedido">
        {deliverySteps.map(([key, label], index) => (
          <li key={key} data-completed={index < step} aria-current={index === step ? 'step' : undefined}>
            <span className="delivery-step-marker" aria-hidden="true">
              <DeliveryStageGlyph stage={key}/>
            </span>
            <span>{label}</span>
          </li>
        ))}
      </ol>}
    </section>
    {order.status === 'declined' && order.payment_method === 'prepaid' && <p>Si ya pagaste, contactá al comercio para resolver la devolución.</p>}
    {order.status === 'awaiting_payment' && <form className="delivery-stack" onSubmit={event => {event.preventDefault(); void change('report_payment', reference)}}>
      <p>Pagá <strong>{deliveryMoney(order.total)}</strong> desde el enlace del comercio. Si ya pagaste, cargá el número de operación que aparece en Mercado Pago.</p>
      {validPaymentLink(order.payment_link) && <a className="button-primary" href={order.payment_link} target="_blank" rel="noopener noreferrer">Abrir Mercado Pago</a>}
      <label>Número de operación<input value={reference} onChange={event => setReference(event.target.value)} inputMode="numeric" pattern="[0-9]{6,30}" required maxLength={30}/></label>
      <button className="button-secondary" disabled={busy}>Avisar que pagué</button>
      {confirmCancel ? <p>Confirmá solo si todavía no pagaste. <button className="button-secondary" type="button" disabled={busy} onClick={() => void change('cancel')}>Confirmar cancelación</button></p>
        : <button className="button-secondary" type="button" disabled={busy} onClick={() => setConfirmCancel(true)}>Cancelar pedido sin pagar</button>}
    </form>}
    {message && <p role="alert">{message}</p>}
  </div>
}

export function DeliveryInbox() {
  const options = useDeliveryOptions()
  const orders = useDeliveryOrders(true, true, options.data?.enabled)
  if (!options.data?.enabled && !orders.data?.length && !orders.error) return null
  return <section className="delivery-panel" id="delivery-inbox">
    <h2>Pedidos con envío</h2>
    <button type="button" className="button-secondary" onClick={() => void orders.refresh()} disabled={orders.busy}>Actualizar pedidos</button>
    {orders.error && <p role="alert">No pudimos cargar los pedidos. Volvé a actualizar.</p>}
    {!orders.error && orders.data?.length === 0 && <p>No hay pedidos con envío pendientes.</p>}
    {orders.data?.map(order => <InboxOrder key={order.id} order={order} refresh={orders.refresh}/>)}
  </section>
}

function InboxOrder({order, refresh}: {order: DeliveryOrder; refresh: () => Promise<unknown>}) {
  const {change, busy, message} = useDeliveryAction(order, refresh)
  const [reference, setReference] = useState('')
  const [decline, setDecline] = useState(false)
  const prepaid = order.payment_method === 'prepaid'
  return <article className="delivery-order delivery-stack">
    <div className="delivery-heading"><h3>{order.customer_name}</h3><strong>{deliveryMoney(order.total)}</strong></div>
    <p className="delivery-staff-stage" data-stage={order.status}>
      <Icon name={deliveryStageIcons[order.status]}/>
      {deliverySteps.find(([stage]) => stage === order.status)?.[1]}
    </p>
    <p>{order.address} · <a href={`tel:${order.phone.replace(/[^+0-9]/g, '')}`}>{order.phone}</a></p>
    <ul>{order.items.map(item => <li key={item.item_id}>{item.quantity} × {item.name}</li>)}</ul>
    <p>{prepaid ? 'Mercado Pago' : 'Pago al recibir'} · Envío {deliveryMoney(order.fee)}</p>
    {order.status === 'pending' && <form className="delivery-stack" onSubmit={event => {event.preventDefault(); void change('accept', reference)}}>
      {prepaid && <>
        <p>El cliente informó la operación <strong>{order.payment_reference}</strong>. En Actividad de Mercado Pago, buscá el pago acreditado y comprobá que coincidan el importe, la operación y los datos del pagador.</p>
        <label>Número de operación verificado<input value={reference} onChange={event => setReference(event.target.value)} required pattern="[0-9]{6,30}" inputMode="numeric" maxLength={30}/></label>
      </>}
      <label className="delivery-check"><input type="checkbox" name="addressChecked" required/> Confirmé la dirección y los datos de entrega con el cliente.</label>
      <div className="delivery-actions"><button className="button-primary" disabled={busy}>{prepaid ? 'Confirmar pago y aceptar' : 'Aceptar pedido'}</button>
        <button type="button" className="button-secondary" disabled={busy} onClick={() => setDecline(value => !value)}>{decline ? 'Volver' : 'Rechazar'}</button></div>
      {decline && <p>{prepaid ? 'Si el pago se acreditó, coordiná la devolución desde Mercado Pago.' : 'El cliente verá el pedido como rechazado.'}{' '}
        <button type="button" className="button-secondary" disabled={busy} onClick={() => void change('decline')}>Confirmar rechazo</button></p>}
    </form>}
    {order.status === 'preparing' && <button className="button-primary" disabled={busy} onClick={() => void change('dispatch')}>Marcar en camino</button>}
    {order.status === 'on_the_way' && <button className="button-primary" disabled={busy} onClick={() => void change('deliver')}>{prepaid ? 'Marcar entregado' : 'Confirmar cobro y entrega'}</button>}
    {message && <p role="alert">{message}</p>}
  </article>
}

export function DeliverySettings({disabled}: {disabled: boolean}) {
  const options = useDeliveryOptions(true)
  const {business} = useBusiness()
  return <section className="delivery-panel delivery-settings">
    <div className="delivery-heading">
      <div className="delivery-settings-title"><span className="delivery-settings-icon"><Icon name="arrow"/></span><h2>Pedidos con envío</h2></div>
      <Link className="delivery-settings-link" to={businessPath(business.slug, 'operar') + '#delivery-inbox'}>Ver pedidos <Icon name="arrow"/></Link>
    </div>
    {options.error ? <p role="alert">No pudimos cargar la configuración. <button className="button-secondary" onClick={() => void options.refresh()}>Reintentar</button></p>
      : !options.busy && <DeliverySettingsForm options={options.data} disabled={disabled}/>}
  </section>
}

function DeliverySettingsForm({options, disabled}: {options: DeliveryOptions | null; disabled: boolean}) {
  const {store} = useAuth()
  const {business} = useBusiness()
  const [enabled, setEnabled] = useState(!!options?.enabled)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || disabled) return
    const form = new FormData(event.currentTarget)
    const link = String(form.get('link')).trim()
    const payOnDelivery = form.has('onDelivery')
    if ((link && !validPaymentLink(link)) || (enabled && !payOnDelivery && !link)) {
      setMessage('Ingresá un enlace de Mercado Pago válido o habilitá el pago al recibir.')
      return
    }
    setBusy(true)
    try {
      const {error} = await store.getClient().rpc('save_delivery_options', {
        p_business: business.id, p_enabled: enabled, p_pay_on_delivery: payOnDelivery,
        p_link: link, p_area: options?.area?.trim() || 'Consultá la cobertura con el comercio', p_fee: Number(form.get('fee')),
      })
      setMessage(error ? deliveryError(error.message) : 'Configuración guardada.')
    } catch { setMessage('No pudimos guardar la configuración. Reintentá.') }
    finally { setBusy(false) }
  }
  return <form className="delivery-settings-form" onSubmit={submit}>
    <fieldset className="delivery-stack" disabled={disabled || busy} aria-label="Configuración de envíos">
      <label className="delivery-toggle">
        <span><strong>Aceptar pedidos con envío</strong><small>Mostrá la opción de envío en tu carta.</small></span>
        <input type="checkbox" role="switch" checked={enabled} onChange={event => setEnabled(event.target.checked)}/>
      </label>
      <div className="delivery-settings-fields">
        <label>Costo del envío en pesos<input name="fee" type="number" min="0" max="1000000" step="0.01" required defaultValue={options?.fee ?? 0}/></label>
        <label className="delivery-toggle">
          <span><strong>Pago al recibir</strong><small>Cobrá cuando entregues el pedido.</small></span>
          <input type="checkbox" role="switch" name="onDelivery" defaultChecked={options?.pay_on_delivery ?? true}/>
        </label>
        <label>Link de Mercado Pago (opcional)<input name="link" type="url" defaultValue={options?.payment_link} placeholder="https://link.mercadopago.com.ar/…"/><small>Usá un link con monto abierto. El staff verifica el pago antes de aceptar.</small></label>
      </div>
      <button className="delivery-cta" type="submit">{busy ? 'Guardando…' : 'Guardar opciones de envío'} <Icon name="arrow"/></button>
    </fieldset>
    {message && <p role="status">{message}</p>}
  </form>
}
