import type {Json} from '../../../../../supabase/types/database.types'
import type {AuthStore} from '../auth/sessionStore'

export const rewardTypes = ['free_item','points_and_cash','upgrade','bogo','experience','discount'] as const
export type RewardType = typeof rewardTypes[number]

export const rewardTypeLabels: Record<RewardType, string> = {
  points_and_cash: 'Puntos + Pesos',
  free_item: 'Gratis',
  upgrade: 'Upgrade',
  bogo: '2x1',
  experience: 'Experiencia VIP',
  discount: 'Descuento',
}

export type RewardOffer = {
  id: string
  title: string
  description: string
  reward_type: RewardType
  points_cost: string
  discount_amount: string | null
  display_order: number
  enabled: boolean
}

export type AdminRewardOffer = {
  id: string
  title: string
  description: string
  reward_type: RewardType
  points_cost: string
  discount_amount: string | null
  display_order: number
  is_active: boolean
}

export type Voucher = {
  id: string
  business_id: string
  offer_id: string | null
  reward_title: string
  reward_description: string
  reward_type: RewardType
  points_cost: string
  discount_amount: string | null
  created_at: string
  status: 'available' | 'used' | 'rejected' | 'expired'
  expires_at?: string | null
  refunded?: boolean
  used_at: string | null
  applied_discount: string | null
}

export type RewardAccount = {
  business_id: string
  balance: string
  points_enabled: boolean
  currency_per_point: string
  offers: RewardOffer[]
  vouchers: Voucher[]
}

export class RewardError extends Error {
  constructor(message: string, readonly definite = false) { super(message) }
}

export const voucherCode = (value: string) => {
  const id = value.trim().toLowerCase()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) {
    throw new RewardError('Pegá el código completo del comprobante.', true)
  }
  return id
}

const object = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) {
    throw new RewardError('No pudimos verificar la respuesta. Reintentá la misma operación.')
  }
  return v as Record<string, unknown>
}

const money = (v: unknown) => typeof v === 'string' && /^\d{1,12}(\.\d{1,2})?$/.test(v) && Number(v) > 0
const isRewardType = (v: unknown): v is RewardType => rewardTypes.includes(v as RewardType)

export function readOffer(value: unknown): RewardOffer {
  const o = object(value)
  const rtype = o.reward_type
  if (
    typeof o.id !== 'string' || voucherCode(o.id) !== o.id
    || typeof o.title !== 'string' || !o.title.trim()
    || typeof o.description !== 'string'
    || !isRewardType(rtype)
    || typeof o.points_cost !== 'string' || !/^\d+$/.test(o.points_cost) || BigInt(o.points_cost) < 1n
    || (rtype === 'discount' ? !money(o.discount_amount) : o.discount_amount !== null)
    || typeof o.display_order !== 'number' || !Number.isInteger(o.display_order)
    || typeof o.enabled !== 'boolean'
  ) {
    throw new RewardError('Beneficio inválido en la respuesta del servidor.')
  }
  return o as RewardOffer
}

export function readAdminOffer(value: unknown): AdminRewardOffer {
  const o = object(value)
  const rtype = o.reward_type
  if (
    typeof o.id !== 'string' || voucherCode(o.id) !== o.id
    || typeof o.title !== 'string' || !o.title.trim()
    || typeof o.description !== 'string'
    || !isRewardType(rtype)
    || typeof o.points_cost !== 'string' || !/^\d+$/.test(o.points_cost) || BigInt(o.points_cost) < 1n
    || (rtype === 'discount' ? !money(o.discount_amount) : o.discount_amount !== null)
    || typeof o.display_order !== 'number' || !Number.isInteger(o.display_order)
    || typeof o.is_active !== 'boolean'
  ) {
    throw new RewardError('Recompensa inválida en la respuesta del servidor.')
  }
  return o as AdminRewardOffer
}

export function readVoucher(value: unknown, businessId: string): Voucher {
  const v = object(value)
  const rtype = isRewardType(v.reward_type) ? v.reward_type : 'discount'
  const offerId = v.offer_id === undefined ? null : v.offer_id
  const title = typeof v.reward_title === 'string' && v.reward_title.trim() ? v.reward_title : 'Descuento en tu próxima compra'
  const description = typeof v.reward_description === 'string' ? v.reward_description : ''
  const discountAmount = v.discount_amount === undefined ? null : v.discount_amount
  if (
    typeof v.id !== 'string' || voucherCode(v.id) !== v.id
    || v.business_id !== businessId
    || !(offerId === null || (typeof offerId === 'string' && voucherCode(offerId) === offerId))
    || typeof v.points_cost !== 'string' || !/^\d+$/.test(v.points_cost) || BigInt(v.points_cost) < 1n
    || (rtype === 'discount' ? !money(discountAmount) : discountAmount !== null)
    || typeof v.created_at !== 'string' || !Number.isFinite(Date.parse(v.created_at))
    || !['available', 'used', 'rejected', 'expired'].includes(String(v.status))
    || !(v.used_at === null || typeof v.used_at === 'string')
    || !(v.applied_discount === null || money(v.applied_discount))
    || (v.status === 'used' && (typeof v.used_at !== 'string' || !Number.isFinite(Date.parse(v.used_at)) || (rtype === 'discount' && v.applied_discount === null)))
    || (v.status !== 'used' && (v.used_at !== null || v.applied_discount !== null))
    || (v.expires_at !== undefined && v.expires_at !== null && (typeof v.expires_at !== 'string' || !Number.isFinite(Date.parse(v.expires_at))))
    || (v.refunded !== undefined && typeof v.refunded !== 'boolean')
    || (['rejected','expired'].includes(String(v.status)) && v.refunded !== true)
    || (v.refunded === true && !['rejected','expired'].includes(String(v.status)))
  ) {
    throw new RewardError('No pudimos verificar el comprobante. Recuperá la misma operación.')
  }
  return {
    id: v.id,
    business_id: v.business_id,
    offer_id: offerId as string | null,
    reward_title: title,
    reward_description: description,
    reward_type: rtype,
    points_cost: v.points_cost,
    discount_amount: discountAmount as string | null,
    created_at: v.created_at,
    status: v.status as Voucher['status'],
    ...(v.expires_at !== undefined ? {expires_at:v.expires_at as string|null} : {}),
    ...(v.refunded !== undefined ? {refunded:v.refunded as boolean} : {}),
    used_at: v.used_at as string | null,
    applied_discount: v.applied_discount as string | null,
  }
}

function check(error: {message?: string; code?: string} | null) {
  if (!error) return
  const messages: Record<string, string> = {
    legacy_voucher_no_expiry: 'Este ticket anterior conserva sus condiciones y no se puede rechazar desde esta bandeja.',
    insufficient_points: 'No tenés suficientes puntos para este beneficio.',
    redemption_unavailable: 'Este beneficio no está disponible en este momento.',
    voucher_not_found: 'No existe ese comprobante en este comercio.',
    voucher_already_used: 'Este comprobante ya fue entregado.',
    self_validation_forbidden: 'Otro integrante autorizado debe validar tu comprobante.',
    business_access_denied: 'No tenés permisos actuales para operar en este comercio.',
    business_inactive: 'El comercio está inactivo.',
    idempotency_conflict: 'El intento no coincide. Revisá el comprobante antes de continuar.',
    invalid_reward_offer: 'Revisá el título, tipo y puntos del premio.',
    invalid_loyalty_rule: 'Ingresá un valor válido de pesos por punto (entre $1 y $100.000).',
    loyalty_unavailable: 'El servicio de fidelización no está activo en este comercio.',
  }
  if (error.code === 'PGRST202' || error.code === '42883') {
    throw new RewardError('Falta activar los canjes en Supabase. El administrador debe aplicar la migración.', true)
  }
  const known = error.message && messages[error.message]
  throw new RewardError(
    known || 'No pudimos confirmar la operación. Recuperá el mismo intento para evitar duplicados.',
    !!known || ['PT400', 'PT401', 'PT403', 'PT404', '42501'].includes(error.code ?? ''),
  )
}

function session(auth: AuthStore) {
  const s = auth.getSnapshot()
  if (!s.session || s.signingOut || s.logoutError) throw new RewardError('Iniciá sesión de nuevo.', true)
  return s.session
}

export async function readRewards(auth: AuthStore, businessId: string): Promise<RewardAccount> {
  const s = session(auth)
  const {data, error} = await auth.getClient()
    .rpc('get_my_rewards', {business_id: businessId})
    .setHeader('Authorization', `Bearer ${s.access_token}`)
    .abortSignal(AbortSignal.timeout(15000))
  check(error)
  const a = object(data)
  if (
    a.business_id !== businessId
    || typeof a.balance !== 'string' || !/^[-]?\d+$/.test(a.balance)
    || !Array.isArray(a.offers)
    || !Array.isArray(a.vouchers)
  ) {
    throw new RewardError('No pudimos verificar tu saldo.')
  }
  const pointsEnabled = typeof a.points_enabled === 'boolean' ? a.points_enabled : true
  const currencyPerPoint = money(a.currency_per_point) ? (a.currency_per_point as string) : '100'
  return {
    business_id: businessId,
    balance: a.balance,
    points_enabled: pointsEnabled,
    currency_per_point: currencyPerPoint,
    offers: a.offers.map(readOffer),
    vouchers: a.vouchers.map(v => readVoucher(v, businessId)),
  }
}

export async function claimReward(auth: AuthStore, businessId: string, requestId: string, offerId?: string) {
  const s = session(auth)
  const args: {business_id: string; request_id: string; offer_id?: string} = {
    business_id: businessId,
    request_id: voucherCode(requestId),
  }
  if (offerId) args.offer_id = voucherCode(offerId)
  const {data, error} = await auth.getClient()
    .rpc('claim_reward', args)
    .setHeader('Authorization', `Bearer ${s.access_token}`)
    .abortSignal(AbortSignal.timeout(20000))
  check(error)
  return readVoucher(data, businessId)
}

export async function lookupVoucher(auth: AuthStore, businessId: string, code: string) {
  const s = session(auth)
  const {data, error} = await auth.getClient()
    .rpc('lookup_reward_voucher', {business_id: businessId, voucher_id: voucherCode(code)})
    .setHeader('Authorization', `Bearer ${s.access_token}`)
    .abortSignal(AbortSignal.timeout(15000))
  check(error)
  return readVoucher(data, businessId)
}

export type UseIntent = {
  requestId: string
  code: string
  total?: string | null
  reference?: string | null
}

export async function consumeVoucher(auth: AuthStore, businessId: string, intent: UseIntent) {
  const s = session(auth)
  const ref = intent.reference?.trim()
  const args: {business_id: string; voucher_id: string; request_id: string; purchase_total?: Json; reference?: string} = {
    business_id: businessId,
    voucher_id: voucherCode(intent.code),
    request_id: voucherCode(intent.requestId),
    ...(intent.total !== undefined && intent.total !== null ? {purchase_total: intent.total} : {}),
    ...(ref ? {reference: ref} : {}),
  }
  const {data, error} = await auth.getClient()
    .rpc('use_reward_voucher', args)
    .setHeader('Authorization', `Bearer ${s.access_token}`)
    .abortSignal(AbortSignal.timeout(20000))
  check(error)
  return readVoucher(data, businessId)
}

// Persist only non-secret idempotency intent before sending, never JWTs.
export function pendingClaim(storage: Pick<Storage, 'getItem' | 'setItem'>, key: string) {
  const existing = storage.getItem(key)
  if (existing) return voucherCode(existing)
  const id = crypto.randomUUID()
  storage.setItem(key, id)
  return id
}

export type InboxVoucher = Voucher & {display_name: string | null; customer_code: string}

export async function readRewardInbox(
  auth: AuthStore,
  businessId: string,
  before?: Voucher,
): Promise<{vouchers: InboxVoucher[]; has_more: boolean}> {
  const s = session(auth)
  const {data, error} = await auth.getClient()
    .rpc('list_reward_vouchers', {
      business_id: businessId,
      page_size: 20,
      ...(before ? {before_time: before.created_at, before_id: before.id} : {}),
    })
    .setHeader('Authorization', `Bearer ${s.access_token}`)
    .abortSignal(AbortSignal.timeout(15000))
  check(error)
  const a = object(data)
  if (a.business_id !== businessId || typeof a.has_more !== 'boolean' || !Array.isArray(a.vouchers) || a.vouchers.length > 20) {
    throw new RewardError('No pudimos verificar la bandeja.')
  }
  return {
    has_more: a.has_more,
    vouchers: a.vouchers.map(value => {
      const v = readVoucher(value, businessId)
      const p = object(value)
      if (
        v.status !== 'available'
        || !(p.display_name === null || typeof p.display_name === 'string')
        || typeof p.customer_code !== 'string'
        || !/^[A-Z0-9]{10}$/.test(p.customer_code)
      ) {
        throw new RewardError('Comprobante pendiente inválido.')
      }
      return {...v, display_name: p.display_name as string | null, customer_code: p.customer_code}
    }),
  }
}

export async function listAdminRewards(auth: AuthStore, businessId: string): Promise<AdminRewardOffer[]> {
  const s = session(auth)
  const {data, error} = await auth.getClient()
    .rpc('list_admin_rewards', {business_id: businessId})
    .setHeader('Authorization', `Bearer ${s.access_token}`)
    .abortSignal(AbortSignal.timeout(15000))
  check(error)
  const a = object(data)
  if (a.business_id !== businessId || !Array.isArray(a.offers)) {
    throw new RewardError('No pudimos cargar el catálogo de premios.')
  }
  return a.offers.map(readAdminOffer)
}

export type RewardOfferDraft = {
  id?: string
  title: string
  description: string
  reward_type: RewardType
  points_cost: number
  discount_amount?: string | null
  display_order: number
  is_active: boolean
}

export async function saveRewardOffer(auth: AuthStore, businessId: string, draft: RewardOfferDraft): Promise<AdminRewardOffer> {
  const s = session(auth)
  const payload: Record<string, Json> = {
    title: draft.title.trim(),
    description: draft.description.trim(),
    reward_type: draft.reward_type,
    points_cost: draft.points_cost,
    display_order: draft.display_order,
    is_active: draft.is_active,
  }
  if (draft.id) payload.id = voucherCode(draft.id)
  if (draft.reward_type === 'discount' && draft.discount_amount) payload.discount_amount = draft.discount_amount
  const {data, error} = await auth.getClient()
    .rpc('save_reward_offer', {business_id: businessId, offer: payload})
    .setHeader('Authorization', `Bearer ${s.access_token}`)
    .abortSignal(AbortSignal.timeout(15000))
  check(error)
  return readAdminOffer(data)
}

export async function updateLoyaltyRule(
  auth: AuthStore,
  businessId: string,
  currencyPerPoint: string,
  pointsEnabled: boolean,
): Promise<{currency_per_point: string; points_enabled: boolean}> {
  const s = session(auth)
  const {data, error} = await auth.getClient()
    .rpc('update_loyalty_rule', {
      business_id: businessId,
      currency_per_point: currencyPerPoint,
      points_enabled: pointsEnabled,
    })
    .setHeader('Authorization', `Bearer ${s.access_token}`)
    .abortSignal(AbortSignal.timeout(15000))
  check(error)
  const r = object(data)
  if (r.business_id !== businessId || !money(r.currency_per_point) || typeof r.points_enabled !== 'boolean') {
    throw new RewardError('No pudimos verificar la regla guardada.')
  }
  return {currency_per_point: r.currency_per_point as string, points_enabled: r.points_enabled}
}

export type RewardInboxFilter = 'pending' | 'history' | 'spam'
export type RewardSpamEntry = {id:string;created_at:string;blocked_until:string;display_name:string|null;customer_code:string}
export function checkRewardBlock(value:unknown){
  if(!value||typeof value!=='object'||!('blocked_reason' in value))return
  const messages:Record<string,string>={
    insufficient_points:'No tenés suficientes puntos para este beneficio. No descontamos puntos.',
    redemption_unavailable:'Este beneficio no está disponible en este momento. No descontamos puntos.',
    pending_reward_exists:'Ya tenés un canje pendiente. Esperá a que se entregue, rechace o expire antes de pedir otro.',
    reward_inbox_full:'La barra tiene muchas solicitudes en este momento. No descontamos puntos. Esperá unos minutos e intentá nuevamente.',
    reward_spam_blocked:'Pausamos temporalmente tus solicitudes por demasiados intentos o canjes rechazados o expirados. No descontamos puntos. Intentá de nuevo en una hora.',
  }
  const reason=(value as {blocked_reason:unknown}).blocked_reason
  if(typeof reason!=='string'||!messages[reason])throw new RewardError('No pudimos verificar el estado de tu solicitud.')
  throw new RewardError(messages[reason],true)
}
export async function rejectRewardRequest(auth:AuthStore,businessId:string,voucherId:string,requestId:string){
  const s=session(auth)
  const {data,error}=await auth.getClient().rpc('reject_reward_request',{business_id:businessId,voucher_id:voucherCode(voucherId),request_id:voucherCode(requestId)})
    .setHeader('Authorization',`Bearer ${s.access_token}`).abortSignal(AbortSignal.timeout(20000))
  check(error);return readVoucher(data,businessId)
}
export async function readRewardRequests(auth:AuthStore,businessId:string,filter:RewardInboxFilter,before?:{id:string;created_at:string}):Promise<{vouchers:InboxVoucher[];spam:RewardSpamEntry[];has_more:boolean}>{
  const s=session(auth)
  const {data,error}=await auth.getClient().rpc('list_reward_requests',{business_id:businessId,filter,page_size:20,...(before?{before_time:before.created_at,before_id:before.id}:{})})
    .setHeader('Authorization',`Bearer ${s.access_token}`).abortSignal(AbortSignal.timeout(15000))
  check(error);const a=object(data)
  if(a.business_id!==businessId||typeof a.has_more!=='boolean'||!Array.isArray(a.vouchers)||!Array.isArray(a.spam)||a.vouchers.length>20||a.spam.length>20||(filter==='spam'?a.vouchers.length!==0:a.spam.length!==0))throw new RewardError('No pudimos verificar la bandeja de solicitudes.')
  const identity=(p:Record<string,unknown>)=>{if(!(p.display_name===null||typeof p.display_name==='string')||typeof p.customer_code!=='string'||!/^[A-Z0-9]{10}$/.test(p.customer_code))throw new RewardError('Identidad de solicitud inválida.')}
  const vouchers=a.vouchers.map(value=>{const p=object(value);identity(p);const v=readVoucher(p,businessId);if((filter==='pending')!==(v.status==='available'))throw new RewardError('Estado de solicitud inválido.');return {...v,display_name:p.display_name as string|null,customer_code:p.customer_code as string}})
  const spam=a.spam.map(value=>{const p=object(value);identity(p);if(typeof p.id!=='string'||voucherCode(p.id)!==p.id||typeof p.created_at!=='string'||!Number.isFinite(Date.parse(p.created_at))||typeof p.blocked_until!=='string'||!Number.isFinite(Date.parse(p.blocked_until)))throw new RewardError('Estado Spam inválido.');return {id:p.id,created_at:p.created_at,blocked_until:p.blocked_until,display_name:p.display_name as string|null,customer_code:p.customer_code as string}})
  return {vouchers,spam,has_more:a.has_more}
}
