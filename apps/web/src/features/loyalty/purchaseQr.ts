import type {AuthStore} from '../auth/sessionStore'
import {businessPath} from '../business/businessRoutes'
import {decimal, receipt, type Receipt} from './loyaltyData'
import {RewardError, voucherCode} from './rewardData'

export type PurchaseTokenStatus = 'pending' | 'claimed' | 'cancelled' | 'expired'

export type PurchaseToken = {
  id: string
  business_id: string
  paid_amount: string
  currency_per_point: string
  points_preview: string
  reference: string | null
  request_id: string
  created_at: string
  expires_at: string
  status: PurchaseTokenStatus
  claimed_at: string | null
  claimed_customer_name: string | null
  claimed_customer_code: string | null
}

// The local clock can hide a QR but cannot tell whether it was redeemed.
export function purchaseQrPresentation(token: Pick<PurchaseToken, 'expires_at' | 'status'>, now: number) {
  const remainingSec = Math.max(0, Math.ceil((Date.parse(token.expires_at) - now) / 1000))
  return {
    remainingSec,
    showCode: token.status === 'pending' && remainingSec > 0,
    confirmingExpiry: token.status === 'pending' && remainingSec === 0,
    canLeave: token.status === 'claimed' || token.status === 'cancelled',
  }
}

export function purchaseClaimUrl(origin: string, slug: string, tokenId: string) {
  const base = new URL(origin)
  if (
    base.username || base.password || base.search || base.hash || base.pathname !== '/'
    || !(base.protocol === 'https:' || (base.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)))
  ) {
    throw new RewardError('Origen del QR inválido.', true)
  }
  const url = new URL(businessPath(slug, 'points'), base)
  url.searchParams.set('compra', voucherCode(tokenId))
  return url.href
}

export function parsePurchaseQr(value: string, origin: string, slug: string) {
  try { return voucherCode(value) } catch { /* May be a same-origin purchase claim link. */ }
  try {
    const url = new URL(value.trim())
    if (
      url.origin !== new URL(origin).origin
      || url.pathname !== businessPath(slug, 'points')
      || url.username || url.password || url.hash
      || [...url.searchParams.keys()].some(k => k !== 'compra')
      || url.searchParams.getAll('compra').length !== 1
    ) {
      throw Error('Invalid purchase QR')
    }
    return voucherCode(url.searchParams.get('compra') ?? '')
  } catch {
    throw new RewardError('El QR no corresponde a una compra de este comercio.', true)
  }
}

const object = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new RewardError('Respuesta inválida del servidor.')
  return v as Record<string, unknown>
}

export function readPurchaseToken(value: unknown, businessId: string): PurchaseToken {
  const t = object(value)
  if (
    typeof t.id !== 'string' || voucherCode(t.id) !== t.id
    || t.business_id !== businessId
    || typeof t.paid_amount !== 'string'
    || typeof t.currency_per_point !== 'string'
    || typeof t.points_preview !== 'string' || !/^\d+$/.test(t.points_preview)
    || typeof t.request_id !== 'string' || voucherCode(t.request_id) !== t.request_id
    || typeof t.created_at !== 'string' || !Number.isFinite(Date.parse(t.created_at))
    || typeof t.expires_at !== 'string' || !Number.isFinite(Date.parse(t.expires_at))
    || !['pending', 'claimed', 'cancelled', 'expired'].includes(String(t.status))
    || !(t.reference === null || typeof t.reference === 'string')
    || !(t.claimed_at === null || typeof t.claimed_at === 'string')
    || !(t.claimed_customer_name === null || typeof t.claimed_customer_name === 'string')
    || !(t.claimed_customer_code === null || typeof t.claimed_customer_code === 'string')
  ) {
    throw new RewardError('No pudimos verificar el QR de compra.')
  }
  decimal(t.paid_amount)
  decimal(t.currency_per_point)
  return t as PurchaseToken
}

function check(error: {message?: string; code?: string} | null) {
  if (!error) return
  const messages: Record<string, string> = {
    purchase_qr_not_found: 'No encontramos este QR de compra.',
    purchase_qr_already_claimed: 'Este QR de compra ya fue reclamado.',
    purchase_qr_cancelled: 'Este QR fue cancelado por el comercio.',
    purchase_qr_expired: 'Este QR venció (dura 90 segundos). Pedí uno nuevo en barra.',
    self_credit_denied: 'No podés acreditar puntos en tu propia cuenta.',
    points_disabled_or_unconfigured: 'El programa de puntos no está activo en este comercio.',
    business_access_denied: 'No tenés permisos operativos en este comercio.',
    idempotency_conflict: 'Conflicto en la solicitud. Generá un nuevo QR.',
  }
  if (error.code === 'PGRST202' || error.code === '42883') {
    throw new RewardError('Falta aplicar la migración de QR de compra en Supabase.', true)
  }
  const known = error.message && messages[error.message]
  throw new RewardError(
    known || 'No pudimos completar la operación con el QR de compra.',
    !!known || ['PT400', 'PT401', 'PT403', 'PT404', 'PT409', '42501'].includes(error.code ?? ''),
  )
}

function session(auth: AuthStore) {
  const s = auth.getSnapshot()
  if (!s.session || s.signingOut || s.logoutError) throw new RewardError('Iniciá sesión de nuevo.', true)
  return s.session
}

export async function createPurchaseClaimQr(
  auth: AuthStore,
  businessId: string,
  amount: string,
  requestId: string,
  reference?: string | null,
): Promise<PurchaseToken> {
  const s = session(auth)
  const {data, error} = await auth.getClient()
    .rpc('create_purchase_claim_qr', {
      business_id: businessId,
      paid_amount: decimal(amount),
      request_id: voucherCode(requestId),
      reference: reference?.trim() || undefined,
    })
    .setHeader('Authorization', `Bearer ${s.access_token}`)
    .abortSignal(AbortSignal.timeout(15000))
  check(error)
  return readPurchaseToken(data, businessId)
}

export async function getPurchaseClaimStatus(auth: AuthStore, businessId: string, tokenId: string, signal?: AbortSignal): Promise<PurchaseToken> {
  const s = session(auth)
  const id = voucherCode(tokenId)
  const timeout = AbortSignal.timeout(10000)
  const {data, error} = await auth.getClient()
    .rpc('get_purchase_claim_status', {business_id: businessId, token_id: id})
    .setHeader('Authorization', `Bearer ${s.access_token}`)
    .abortSignal(signal ? AbortSignal.any([signal, timeout]) : timeout)
  check(error)
  const parsed = readPurchaseToken(data, businessId)
  if (parsed.id !== id) throw new RewardError('No pudimos verificar el estado de este QR.')
  return parsed
}

export async function cancelPurchaseClaimQr(auth: AuthStore, businessId: string, tokenId: string): Promise<PurchaseToken> {
  const s = session(auth)
  const id = voucherCode(tokenId)
  const {data, error} = await auth.getClient()
    .rpc('cancel_purchase_claim_qr', {business_id: businessId, token_id: id})
    .setHeader('Authorization', `Bearer ${s.access_token}`)
    .abortSignal(AbortSignal.timeout(10000))
  check(error)
  const parsed = readPurchaseToken(data, businessId)
  if (parsed.id !== id) throw new RewardError('No pudimos verificar el estado de este QR.')
  return parsed
}

export async function claimPurchaseQr(auth: AuthStore, businessId: string, tokenId: string): Promise<Receipt> {
  const s = session(auth)
  const {data, error} = await auth.getClient()
    .rpc('claim_purchase_qr', {business_id: businessId, token_id: voucherCode(tokenId)})
    .setHeader('Authorization', `Bearer ${s.access_token}`)
    .abortSignal(AbortSignal.timeout(15000))
  check(error)
  const parsed = receipt(data)
  if (parsed.business_id !== businessId) throw new RewardError('El comprobante no corresponde a este comercio.', true)
  return parsed
}
