import type {SupabaseClient} from '@supabase/supabase-js'
import type {Database,Json} from '../../../../../supabase/types/database.types'
import type {AuthStore} from '../auth/sessionStore'
import type {AppClient} from '../auth/authData'
type RewardDatabase=Database & {public:{Functions:{
 list_reward_vouchers:{Args:{business_id:string;before_time?:string;before_id?:string;page_size?:number};Returns:Json}
 get_my_rewards:{Args:{business_id:string};Returns:Json}
 claim_reward:{Args:{business_id:string;request_id:string};Returns:Json}
 lookup_reward_voucher:{Args:{business_id:string;voucher_id:string};Returns:Json}
 use_reward_voucher:{Args:{business_id:string;voucher_id:string;request_id:string;purchase_total:Json;reference:string};Returns:Json}
}}}
const api=(c:AppClient)=>c as unknown as SupabaseClient<RewardDatabase>
export type Voucher={id:string;business_id:string;points_cost:string;discount_amount:string;created_at:string;status:'available'|'used';used_at:string|null;applied_discount:string|null}
export type RewardAccount={business_id:string;balance:string;offer:null|{enabled:boolean;points_cost:string;discount_amount:string};vouchers:Voucher[]}
export class RewardError extends Error{constructor(message:string,readonly definite=false){super(message)}}
export const voucherCode=(value:string)=>{
 const id=value.trim().toLowerCase()
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))throw new RewardError('Pegá el código completo del comprobante.',true)
 return id
}
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw new RewardError('No pudimos verificar la respuesta. Reintentá la misma operación.');return v as Record<string,unknown>}
const money=(v:unknown)=>typeof v==='string'&&/^\d{1,12}(\.\d{1,2})?$/.test(v)&&Number(v)>0
export function readVoucher(value:unknown,businessId:string):Voucher{
 const v=object(value)
 if(typeof v.id!=='string'||voucherCode(v.id)!==v.id||v.business_id!==businessId||typeof v.points_cost!=='string'||!/^\d+$/.test(v.points_cost)||BigInt(v.points_cost)<1n||!money(v.discount_amount)||typeof v.created_at!=='string'||!Number.isFinite(Date.parse(v.created_at))||!['available','used'].includes(String(v.status))||!(v.used_at===null||typeof v.used_at==='string')||!(v.applied_discount===null||money(v.applied_discount))||(v.status==='used'&&(typeof v.used_at!=='string'||!Number.isFinite(Date.parse(v.used_at))||v.applied_discount===null))||(v.status==='available'&&(v.used_at!==null||v.applied_discount!==null)))throw new RewardError('No pudimos verificar el comprobante. Recuperá la misma operación.')
 return v as Voucher
}
function check(error:{message?:string;code?:string}|null){
 if(!error)return
 const messages:Record<string,string>={insufficient_points:'No tenés suficientes puntos para este beneficio.',redemption_unavailable:'Este comercio no tiene habilitado el canje en este momento.',voucher_not_found:'No existe ese comprobante en este comercio.',voucher_already_used:'Este comprobante ya fue utilizado.',self_validation_forbidden:'Otro integrante autorizado debe validar tu comprobante.',business_access_denied:'No tenés permisos actuales para validar en este comercio.',business_inactive:'El comercio está inactivo.',idempotency_conflict:'El intento no coincide. Revisá el comprobante antes de continuar.'}
 if(error.code==='PGRST202'||error.code==='42883')throw new RewardError('Falta activar los canjes en Supabase. El administrador debe aplicar la migración.',true)
 const known=error.message&&messages[error.message]
 throw new RewardError(known||'No pudimos confirmar la operación. Recuperá el mismo intento para evitar duplicados.',!!known||['PT400','PT401','PT403','PT404','42501'].includes(error.code??''))
}
function session(auth:AuthStore){const s=auth.getSnapshot();if(!s.session||s.signingOut||s.logoutError)throw new RewardError('Iniciá sesión de nuevo.',true);return s.session}
export async function readRewards(auth:AuthStore,businessId:string):Promise<RewardAccount>{
 const s=session(auth),{data,error}=await api(auth.getClient()).rpc('get_my_rewards',{business_id:businessId}).setHeader('Authorization',`Bearer ${s.access_token}`).abortSignal(AbortSignal.timeout(15000));check(error)
 const a=object(data)
 if(a.business_id!==businessId||typeof a.balance!=='string'||!/^[-]?\d+$/.test(a.balance)||!Array.isArray(a.vouchers))throw new RewardError('No pudimos verificar tu saldo.')
 let offer:RewardAccount['offer']=null
 if(a.offer!==null){const o=object(a.offer);if(typeof o.enabled!=='boolean'||typeof o.points_cost!=='string'||!/^\d+$/.test(o.points_cost)||BigInt(o.points_cost)<1n||!money(o.discount_amount))throw new RewardError('Beneficio no disponible.');offer=o as NonNullable<RewardAccount['offer']>}
 return {business_id:businessId,balance:a.balance,offer,vouchers:a.vouchers.map(v=>readVoucher(v,businessId))}
}
export async function claimReward(auth:AuthStore,businessId:string,requestId:string){
 const s=session(auth),{data,error}=await api(auth.getClient()).rpc('claim_reward',{business_id:businessId,request_id:voucherCode(requestId)}).setHeader('Authorization',`Bearer ${s.access_token}`).abortSignal(AbortSignal.timeout(20000));check(error);return readVoucher(data,businessId)
}
export async function lookupVoucher(auth:AuthStore,businessId:string,code:string){
 const s=session(auth),{data,error}=await api(auth.getClient()).rpc('lookup_reward_voucher',{business_id:businessId,voucher_id:voucherCode(code)}).setHeader('Authorization',`Bearer ${s.access_token}`).abortSignal(AbortSignal.timeout(15000));check(error);return readVoucher(data,businessId)
}
export type UseIntent={requestId:string;code:string;total:string;reference:string}
export async function consumeVoucher(auth:AuthStore,businessId:string,intent:UseIntent){
 const s=session(auth),{data,error}=await api(auth.getClient()).rpc('use_reward_voucher',{business_id:businessId,voucher_id:voucherCode(intent.code),request_id:voucherCode(intent.requestId),purchase_total:intent.total,reference:intent.reference}).setHeader('Authorization',`Bearer ${s.access_token}`).abortSignal(AbortSignal.timeout(20000));check(error);return readVoucher(data,businessId)
}
// Persist only non-secret idempotency intent before sending, never JWTs.
export function pendingClaim(storage:Pick<Storage,'getItem'|'setItem'>,key:string){const existing=storage.getItem(key);if(existing)return voucherCode(existing);const id=crypto.randomUUID();storage.setItem(key,id);return id}

export type InboxVoucher=Voucher & {display_name:string|null;customer_code:string}
export async function readRewardInbox(auth:AuthStore,businessId:string,before?:Voucher):Promise<{vouchers:InboxVoucher[];has_more:boolean}>{
 const s=session(auth),{data,error}=await api(auth.getClient()).rpc('list_reward_vouchers',{business_id:businessId,page_size:20,...(before?{before_time:before.created_at,before_id:before.id}:{})}).setHeader('Authorization',`Bearer ${s.access_token}`).abortSignal(AbortSignal.timeout(15000));check(error)
 const a=object(data)
 if(a.business_id!==businessId||typeof a.has_more!=='boolean'||!Array.isArray(a.vouchers)||a.vouchers.length>20)throw new RewardError('No pudimos verificar la bandeja.')
 return {has_more:a.has_more,vouchers:a.vouchers.map(value=>{const v=readVoucher(value,businessId),p=object(value);if(v.status!=='available'||!(p.display_name===null||typeof p.display_name==='string')||typeof p.customer_code!=='string'||! /^[A-Z0-9]{10}$/.test(p.customer_code))throw new RewardError('Comprobante pendiente inválido.');return {...v,display_name:p.display_name as string|null,customer_code:p.customer_code}})}
}
