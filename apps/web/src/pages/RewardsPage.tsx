import {useCallback,useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {PointsBadge} from '../components/PointsBadge'
import {VoucherQr} from '../features/loyalty/VoucherQr'
import {PageHeading} from '../components/PageHeading'
import {useBusiness} from '../features/business/businessContext'
import {businessPath} from '../features/business/businessRoutes'
import {useAuth} from '../features/auth/authContext'
import {AuthRequired} from '../features/auth/AuthRequired'
import {useLoyaltyRead} from '../features/loyalty/useLoyaltyRead'
import {formatPaid,formatPoints} from '../features/loyalty/loyaltyData'
import {claimReward,pendingClaim,readRewards,RewardError,type Voucher} from '../features/loyalty/rewardData'
import '../features/loyalty/rewards.css'
export function RewardsPage(){const auth=useAuth(),{business}=useBusiness();return <AuthRequired>{auth.session&&<RewardsWorkspace key={`${business.id}:${auth.session.user.id}`}/>}</AuthRequired>}
function RewardsWorkspace(){
 const auth=useAuth(),{business}=useBusiness(),userId=auth.session!.user.id
 const load=useCallback(()=>readRewards(auth.store,business.id),[auth.store,business.id]),account=useLoyaltyRead(load,auth.revision)
 const [confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[issued,setIssued]=useState<Voucher|null>(null),inFlight=useRef(false)
 const key=`canje.reward.claim:${business.id}:${userId}`
 const [pending,setPending]=useState(()=>{try{return !!window.sessionStorage.getItem(key)}catch{return false}})
 const current=()=>auth.store.getSnapshot().session?.user.id===userId&&!auth.store.getSnapshot().signingOut
 async function claim(){
  if(inFlight.current)return
  inFlight.current=true;setBusy(true);setMessage('')
  try{
   let requestId:string
   try{requestId=pendingClaim(window.sessionStorage,key)}catch{throw new RewardError('No pudimos conservar el intento en este navegador. No se envió el canje.',true)}
   setPending(true)
   const voucher=await claimReward(auth.store,business.id,requestId)
   if(!current())return
   setIssued(voucher);setConfirm(false);setMessage('Canje confirmado. Mostrá el comprobante al personal para utilizarlo.')
   try{window.sessionStorage.removeItem(key);setPending(false)}catch{setMessage('Canje confirmado. Conservá el comprobante; este navegador no pudo limpiar el intento anterior.')}
   await account.refresh()
  }catch(cause){if(current()){setMessage(cause instanceof Error?cause.message:'No pudimos confirmar el canje.');if(cause instanceof RewardError&&cause.definite&&!pending){try{window.sessionStorage.removeItem(key);setPending(false)}catch{/* Keep safe retry intent. */}}}}
  finally{inFlight.current=false;setBusy(false)}
 }
 const offer=account.data?.offer,affordable=!!offer&&BigInt(account.data!.balance)>=BigInt(offer.points_cost)
 const loadedVouchers=account.data?.vouchers??[]
 const vouchers=issued&&!loadedVouchers.some(v=>v.id===issued.id)?[issued,...loadedVouchers]:loadedVouchers
 return <div className="rewards-workspace"><PageHeading eyebrow={business.name} title="Usar mis puntos" description="Canjeá tus puntos por un descuento para tu próxima compra."/>
  {account.error&&<div role="alert"><p>No pudimos cargar tus recompensas. Si es la primera vez, el administrador debe aplicar la migración de canjes en Supabase.</p><button type="button" className="button-secondary" onClick={()=>void account.refresh()}>Reintentar</button></div>}
  {account.busy&&!account.data&&<p role="status">Consultando saldo y comprobantes…</p>}
  {account.data&&<p className="rewards-available">Saldo disponible: <PointsBadge large>{formatPoints(account.data.balance)} PTS</PointsBadge></p>}
  {offer?<article className="rewards-preview-card rewards-live-card"><span className="eyebrow">TU PRÓXIMA COMPRA</span><h2>{formatPaid(offer.discount_amount)}<span>de descuento</span></h2><p>Por <PointsBadge>{formatPoints(offer.points_cost)} PTS</PointsBadge></p><p>Válido en cualquier producto de {business.name}. Un solo uso, hasta el importe de la compra y sin vuelto.</p><p className="muted">Los puntos se descuentan al crear el comprobante, no al usarlo. No vence y no se puede cancelar desde la app.</p>
   {!offer.enabled&&<p role="status">Los nuevos canjes están pausados. Tus comprobantes anteriores se conservan.</p>}
   {!affordable&&<p className="muted">Necesitás <PointsBadge>{formatPoints((BigInt(offer.points_cost)-BigInt(account.data!.balance)).toString())} PTS</PointsBadge> más.</p>}
   {!confirm?<button className="button-primary" type="button" disabled={busy||pending||account.busy||account.error||!offer.enabled||!affordable} onClick={()=>setConfirm(true)}>Canjear <PointsBadge>{formatPoints(offer.points_cost)} PTS</PointsBadge></button>:<div className="reward-confirmation"><p>¿Confirmás el canje de <PointsBadge>{formatPoints(offer.points_cost)} PTS</PointsBadge>? El descuento queda en un comprobante personal para mostrar al comercio.</p><div className="operator-links"><button type="button" className="button-secondary" disabled={busy||pending} onClick={()=>setConfirm(false)}>Volver</button><button type="button" className="button-primary" disabled={busy||pending||!offer.enabled||!affordable} onClick={()=>void claim()}>Confirmar canje</button></div></div>}
  </article>:account.data&&<p>Este comercio todavía no tiene una recompensa configurada.</p>}
  {pending&&<section className="rewards-preview-notice"><div><strong>Hay un canje pendiente de confirmar</strong><p>Recuperá el mismo intento. No se creará otro descuento ni se cobrarán dos veces los puntos.</p><button type="button" className="button-primary" disabled={busy} onClick={()=>void claim()}>{busy?'Verificando…':'Recuperar mismo canje'}</button></div></section>}
  {message&&<p role="status">{message}</p>}
  <section aria-labelledby="my-vouchers"><h2 id="my-vouchers">Mis comprobantes</h2><p className="muted">Estos canjes ya descontaron puntos. El personal de {business.name} debe verificar el código antes de aplicar el descuento.</p><div className="reward-voucher-list">{vouchers.map(v=><VoucherCard key={v.id} voucher={v}/>)}{account.data&&!vouchers.length&&<p>Todavía no tenés comprobantes.</p>}</div></section>
  <Link className="button-secondary" to={businessPath(business.slug,'points')}>Volver a mis puntos</Link>
 </div>
}
function VoucherCard({voucher:v}:{voucher:Voucher}){const [copied,setCopied]=useState(false),[error,setError]=useState(false);return <article className={`reward-voucher ${v.status==='used'?'reward-voucher-used':''}`}><span className="eyebrow">{v.status==='available'?'DISPONIBLE · UN SOLO USO':'YA UTILIZADO'}</span><h3>{formatPaid(v.discount_amount)} de descuento</h3><p><PointsBadge>{formatPoints(v.points_cost)} PTS</PointsBadge> canjeados</p>{v.status==='available'&&<VoucherQr id={v.id}/>}<code className="reward-voucher-code">{v.id}</code>{v.status==='available'&&<button type="button" className="button-secondary" onClick={()=>{void navigator.clipboard.writeText(v.id).then(()=>{setCopied(true);setError(false)}).catch(()=>setError(true))}}>{copied?'Código copiado':'Copiar código para el personal'}</button>}{error&&<p role="alert">No pudimos copiarlo. Seleccioná el código manualmente.</p>}{v.status==='used'&&v.applied_discount&&<p>Descuento aplicado: {formatPaid(v.applied_discount)}.</p>}</article>}
