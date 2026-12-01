import type {RewardOffer} from './rewardData'
export function nextReward(offers:RewardOffer[],balance:bigint){
 return offers.filter(o=>o.enabled&&BigInt(o.points_cost)>balance).sort((a,b)=>BigInt(a.points_cost)<BigInt(b.points_cost)?-1:BigInt(a.points_cost)>BigInt(b.points_cost)?1:0)[0]
}


export function rewardProgress(cost:bigint,balance:bigint,estimate:bigint=0n){
 const projected=balance+(estimate>0n?estimate:0n)
 const missing=cost>projected?cost-projected:0n
 const percent=cost<=0n?100:Number((projected<=0n?0n:projected>=cost?cost:projected)*100n/cost)
 return {missing,percent}
}

export type PurchaseDraft={cart:Record<string,number>;name:string;table:string}
export const emptyPurchaseDraft=():PurchaseDraft=>({cart:{},name:'',table:''})
export function readPurchaseDraft(raw:string|null):PurchaseDraft{
 if(!raw)return emptyPurchaseDraft()
 try{
  const value:unknown=JSON.parse(raw)
  if(!value||typeof value!=='object'||Array.isArray(value))return emptyPurchaseDraft()
  const record=value as Record<string,unknown>
  const versioned=record.version===1
  const source=versioned?record.cart:record
  if(!source||typeof source!=='object'||Array.isArray(source))return emptyPurchaseDraft()
  const cart=Object.fromEntries(Object.entries(source).filter(([id,quantity])=>id!=='__proto__'&&typeof quantity==='number'&&Number.isSafeInteger(quantity)&&quantity>0&&quantity<=99))
  return {cart,name:versioned&&typeof record.name==='string'?record.name.slice(0,80):'',table:versioned&&typeof record.table==='string'?record.table.slice(0,4):''}
 }catch{return emptyPurchaseDraft()}
}
export function serializePurchaseDraft(draft:PurchaseDraft):string{
 return JSON.stringify({version:1,...draft})
}
export function purchaseDraftKey(businessId:string){return 'cards-order-'+businessId}