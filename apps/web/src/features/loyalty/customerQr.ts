import {businessPath} from '../business/businessRoutes'
import {customerCode} from './loyaltyData'
export function customerQrUrl(origin:string,slug:string,code:string){
 const base=new URL(origin)
 if(base.username||base.password||base.search||base.hash||base.pathname!=='/'||!(base.protocol==='https:'||(base.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(base.hostname))))throw Error('Origen de QR inválido.')
 const url=new URL(businessPath(slug,'operar'),base);url.searchParams.set('cliente',customerCode(code));return url.href
}
export function parseCustomerQr(value:string,origin:string,slug:string){
 try{return customerCode(value)}catch{/* Native camera may open the same-origin customer link. */}
 try{const url=new URL(value.trim());if(url.origin!==new URL(origin).origin||url.pathname!==businessPath(slug,'operar')||url.username||url.password||url.hash||[...url.searchParams.keys()].some(k=>k!=='cliente')||url.searchParams.getAll('cliente').length!==1)throw Error();return customerCode(url.searchParams.get('cliente')??'')}catch{throw Error('Este no es un QR personal de este comercio. Usá el QR de Mis puntos para identificar al cliente; los comprobantes se escanean en Validar recompensa.')}
}
