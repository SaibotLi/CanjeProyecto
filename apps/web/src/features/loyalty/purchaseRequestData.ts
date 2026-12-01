export type PurchaseStatus='pending'|'approved'|'rejected'|'expired'|'spam'
export type PurchaseRow={id:string;customer_id:string;display_name?:string;customer_name?:string;table_number?:number;decided_by?:string;decided_by_name?:string;has_prior_confirmed_purchases?:boolean;status:PurchaseStatus;total:number;points:number;items:{item_id:string;name:string;quantity:number;price:number}[]}
export type PurchaseInboxData={rows:PurchaseRow[];pending:number;rewards:number}
export type PurchaseSettings={enabled:boolean;require_table:boolean;item_ids:string[]}
function record(value:unknown):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid purchase response')
 return value as Record<string,unknown>
}
function str(value:unknown):string{if(typeof value!=='string')throw Error('Invalid purchase text');return value}
function num(value:unknown):number{
 if(typeof value!=='number'||!Number.isFinite(value)||value<0)throw Error('Invalid purchase number')
 return value
}
function integer(value:unknown):number{const n=num(value);if(!Number.isSafeInteger(n))throw Error('Invalid purchase integer');return n}
function optionalText(value:unknown){return value==null?undefined:str(value)}
function optionalBoolean(value:unknown):boolean|undefined{if(value==null)return undefined;if(typeof value!=='boolean')throw Error('Invalid purchase boolean');return value}
function status(value:unknown):PurchaseStatus{
 switch(value){case 'pending':case 'approved':case 'rejected':case 'expired':case 'spam':return value;default:throw Error('Invalid purchase status')}
}
export function parsePurchaseRow(value:unknown):PurchaseRow{
 const r=record(value)
 if(!Array.isArray(r.items))throw Error('Invalid purchase items')
 return {id:str(r.id),customer_id:str(r.customer_id),display_name:optionalText(r.display_name),customer_name:optionalText(r.customer_name),table_number:r.table_number==null?undefined:integer(r.table_number),decided_by:optionalText(r.decided_by),decided_by_name:optionalText(r.decided_by_name),has_prior_confirmed_purchases:optionalBoolean(r.has_prior_confirmed_purchases),status:status(r.status),total:num(r.total),points:integer(r.points),items:r.items.map(value=>{const i=record(value);return {item_id:str(i.item_id),name:str(i.name),quantity:integer(i.quantity),price:num(i.price)}})}
}
export function parsePurchaseInbox(value:unknown):PurchaseInboxData{
 const r=record(value);if(!Array.isArray(r.rows))throw Error('Invalid purchase inbox')
 return {rows:r.rows.map(parsePurchaseRow),pending:integer(r.pending),rewards:integer(r.rewards)}
}
export function parsePurchaseSettings(value:unknown):PurchaseSettings{
 const r=record(value);if(typeof r.enabled!=='boolean'||typeof r.require_table!=='boolean'||!Array.isArray(r.item_ids))throw Error('Invalid purchase settings')
 return {enabled:r.enabled,require_table:r.require_table,item_ids:r.item_ids.map(str)}
}

export function purchaseError(error:unknown):{message:string;resetRequest:boolean}{
 const message=error&&typeof error==='object'&&'message' in error?error.message:undefined
 switch(message){
  case 'pending_order_exists':return {message:'Ya tenés una solicitud pendiente. Esperá a que sea confirmada o venza.',resetRequest:false}
  case 'business_inbox_full':return {message:'Alta demanda en este momento, pedí directo en barra/caja.',resetRequest:false}
  case 'idempotency_conflict':return {message:'La solicitud cambió. Revisá tu pedido y volvé a enviarlo.',resetRequest:true}
  default:return {message:'No pudimos confirmar el envío. Reintentá la misma solicitud.',resetRequest:false}
 }
}
export function purchasePollDelay(unchanged:number):number{return Math.min(120000,15000*2**Math.min(3,Math.max(0,unchanged)))}
export function shouldPollPurchases(staff:boolean,data:PurchaseInboxData|null):boolean{
 return staff||!!data?.rows.some(r=>r.status==='pending')
}