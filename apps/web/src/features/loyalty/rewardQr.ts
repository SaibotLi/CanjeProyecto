import {businessPath} from '../business/businessRoutes'
import {voucherCode,RewardError} from './rewardData'
export function rewardVoucherUrl(origin:string,slug:string,id:string){
 const base=new URL(origin)
 if(base.username||base.password||base.search||base.hash||base.pathname!=='/'||!(base.protocol==='https:'||(base.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(base.hostname))))throw new RewardError('Origen del comprobante inválido.',true)
 const url=new URL(businessPath(slug,'operar'),base)
 url.searchParams.set('comprobante',voucherCode(id))
 return url.href
}
export function parseVoucherInput(value:string,origin:string,slug:string){
 try{return voucherCode(value)}catch{/* A QR may contain the same-origin validation link. */}
 try{
  const url=new URL(value.trim())
  if(url.origin!==new URL(origin).origin||url.pathname!==businessPath(slug,'operar')||url.username||url.password||url.hash||[...url.searchParams.keys()].some(k=>k!=='comprobante')||url.searchParams.getAll('comprobante').length!==1)throw Error('Invalid QR')
  return voucherCode(url.searchParams.get('comprobante')??'')
 }catch{throw new RewardError('El QR no corresponde a un comprobante de este comercio. Podés seleccionar al cliente en la bandeja o pegar su código.',true)}
}
export function discountPreview(total:string,discount:string){
 const cents=(value:string)=>{if(!/^\d{1,12}([.,]\d{1,2})?$/.test(value))throw Error('Invalid amount');const [a,b='']=value.replace(',','.').split('.');return BigInt(a)*100n+BigInt(b.padEnd(2,'0'))}
 const gross=cents(total),limit=cents(discount)
 if(gross<=0n||limit<=0n)throw Error('Invalid amount')
 const applied=gross<limit?gross:limit,net=gross-applied
 const text=(n:bigint)=>`${n/100n}.${(n%100n).toString().padStart(2,'0')}`
 return {discount:text(applied),payable:text(net)}
}
