export type DeliveryStatus = 'pending_confirmation' | 'awaiting_payment' | 'pending' | 'preparing' | 'on_the_way' | 'delivered' | 'declined' | 'cancelled'
export type DeliveryOrder = {
  id: string
  customer_name: string
  address: string
  phone: string
  items: {item_id: string; name: string; quantity: number; price: number}[]
  fee: number
  total: number
  payment_method: 'on_delivery' | 'prepaid'
  payment_link: string
  payment_reference: string | null
  delivery_confirmed_at?: string | null
  status: DeliveryStatus
}
export type DeliveryOptions = {
  enabled: boolean
  pay_on_delivery: boolean
  prepaid?: boolean
  payment_link?: string
  area: string
  fee: number
}

export const deliverySteps = [
  ['pending', 'Recibido'],
  ['preparing', 'En preparación'],
  ['on_the_way', 'En camino'],
  ['delivered', 'Entregado'],
] as const

export const openDelivery = (order: DeliveryOrder) =>
  ['pending_confirmation', 'awaiting_payment', 'pending', 'preparing', 'on_the_way'].includes(order.status)

export const validPaymentLink = (link: string) =>
  /^https:\/\/link\.mercadopago\.com\.ar\/[A-Za-z0-9_-]{1,100}$/.test(link)

export const deliveryMoney = new Intl.NumberFormat('es-AR', {style: 'currency', currency: 'ARS'}).format

export function deliveryError(message: string) {
  switch (message) {
    case 'delivery_verified_email_required': return 'Confirmá el correo de tu cuenta antes de hacer un pedido con envío.'
    case 'delivery_invalid_phone': return 'Ingresá un teléfono de contacto válido, con código de área.'
    case 'delivery_catalog_changed': return 'Cambió el precio o la disponibilidad. Actualizá la carta y revisá el total.'
    case 'delivery_already_open': return 'Ya tenés un pedido en curso. Actualizá el seguimiento.'
    case 'delivery_payment_reused': return 'Ese pago ya se verificó en otro pedido de este comercio.'
    case 'delivery_limit': return 'Hay demasiadas solicitudes por el momento. Probá más tarde.'
    case 'delivery_invalid_transition': return 'El pedido cambió o el número de operación no coincide. Revisá los datos y volvé a intentar.'
    case 'delivery_payment_unavailable': return 'El link de pago ya no está disponible. Actualizá la configuración o rechazá la solicitud.'
    case 'delivery_disabled': return 'El comercio pausó los pedidos con envío.'
    default: return 'No pudimos confirmar el cambio. Volvé a intentar.'
  }
}
