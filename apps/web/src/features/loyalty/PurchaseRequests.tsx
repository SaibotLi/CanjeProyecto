import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {Link,useNavigate} from 'react-router-dom'
import {authEntryPath} from '../auth/authNavigation'
import {useAuth} from '../auth/authContext'
import {useAuthority} from '../authority/authorityContext'
import {useBusiness} from '../business/businessContext'
import {businessPath} from '../business/businessRoutes'
import {useLoyaltyRead} from './useLoyaltyRead'
import {readRewards,type RewardOffer} from './rewardData'
import {formatPoints} from './loyaltyData'
import {safeCents} from './quickBarModel'
import type {MenuItem} from '../menu/types'
import {Icon} from '../../components/Icon'
import {PointsBadge} from '../../components/PointsBadge'
import {nextReward,rewardProgress,readPurchaseDraft,serializePurchaseDraft,purchaseDraftKey,emptyPurchaseDraft,type PurchaseDraft} from './purchaseRequestModel'
import {parsePurchaseInbox,parsePurchaseSettings,parsePurchaseRow,purchaseError,purchasePollDelay,shouldPollPurchases} from './purchaseRequestData'
import './purchaseRequests.css'

const labels={pending:'Pendiente de aceptación',approved:'Aprobada',rejected:'Rechazada',expired:'Vencida',spam:'Bloqueada temporalmente'}

function usePurchaseMoney(currency:string){return useMemo(()=>new Intl.NumberFormat('es-AR',{style:'currency',currency}).format,[currency])}
export function RewardProgress({offers,balance,estimate=0n}:{offers:RewardOffer[];balance:bigint;estimate?:bigint}){
 const next=nextReward(offers,balance)
 if(!next)return null
 const {missing,percent}=rewardProgress(BigInt(next.points_cost),balance,estimate)
 const message=estimate>0n?(missing===0n?'¡Con este pedido ya desbloqueás '+next.title+'!':'Con este pedido te faltan '+formatPoints(String(missing))+' PTS para '+next.title):'Te faltan '+formatPoints(String(missing))+' PTS para '+next.title
 return <aside className="purchase-progress" aria-live="polite"><strong>{message}</strong><progress max={100} value={percent} aria-label={'Progreso hacia '+next.title}/><small>{percent}%{estimate>0n?' · estimado, sujeto a aprobación':''}</small></aside>
}
export function OwnRewardProgress({estimate=0n}:{estimate?:bigint}){
 const auth=useAuth(),{business}=useBusiness()
 const load=useCallback(()=>readRewards(auth.store,business.id),[auth.store,business.id])
 const account=useLoyaltyRead(load,auth.revision)
 return account.data?<RewardProgress offers={account.data.offers} balance={BigInt(account.data.balance)} estimate={estimate}/>:null
}
function useOrders(staff:boolean){
 const auth=useAuth(),{business}=useBusiness()
 const load=useCallback(async()=>{
 const {data,error}=await auth.store.getClient().rpc('list_purchase_requests',{business_id:business.id,staff})
 if(error)throw error
 return parsePurchaseInbox(data)
 },[auth.store,business.id,staff])
 const state=useLoyaltyRead(load,auth.revision)
 const {refresh}=state
 const signature=JSON.stringify(state.data)
 const polling=useRef({signature:"",round:0})
  useEffect(()=>{
  if(state.busy||!shouldPollPurchases(staff,state.data))return
  const previous=polling.current
  const round=previous.signature===signature?previous.round+1:0
  polling.current={signature,round}
  const timer=setTimeout(()=>{if(document.visibilityState==='visible')void refresh()},purchasePollDelay(round))
  return()=>clearTimeout(timer)
 },[refresh,signature,state.busy,state.data,state.error,staff])
 useEffect(()=>{
  const listener=()=>{polling.current={signature:'',round:0};void refresh()}
  window.addEventListener('cards-purchase-submitted',listener)
  return()=>window.removeEventListener('cards-purchase-submitted',listener)
 },[refresh])
 return state
}
export function StaffShortcut(){
 const authority=useAuthority(),{business}=useBusiness()
 return authority.status==='ready'&&!authority.checking&&authority.data?.operatorTenant?.id===business.id?<StaffCount/>:null
}
function StaffCount(){
 const {business}=useBusiness(),orders=useOrders(true)
 const count=orders.data ? orders.data.pending + orders.data.rewards : null
 return (
   <Link className="purchase-shortcut" to={businessPath(business.slug,'operar')+'#purchase-inbox'}>
     <span className="purchase-shortcut-icon"><Icon name="menu"/></span>
     <span className="purchase-shortcut-copy">
       <strong>Abrir bandeja de pedidos y canjes</strong>
       <small>{orders.error ? 'Revisá la bandeja para consultar pendientes' : count === null ? 'Consultando pendientes…' : count === 0 ? 'Sin pendientes' : count === 1 ? '1 pendiente' : `${count} pendientes`}</small>
     </span>
     <Icon name="arrow" className="purchase-shortcut-arrow"/>
   </Link>
 )
}
export function PurchaseBuilder({items,divisor}:{items:MenuItem[];divisor:number}){
 const authority=useAuthority(),auth=useAuth(),{business}=useBusiness()
 if(auth.initializing||(auth.session&&(authority.status!=='ready'||authority.checking||authority.data?.operatorTenant?.id===business.id)))return null
 return <ConfiguredBuilder items={items} divisor={divisor}/>
}
function ConfiguredBuilder({items,divisor}:{items:MenuItem[];divisor:number}){
 const auth=useAuth(),{business}=useBusiness()
 const load=useCallback(async()=>{const {data,error}=await auth.store.getClient().rpc('get_purchase_settings',{business_id:business.id});if(error)throw error;return parsePurchaseSettings(data)},[auth.store,business.id])
 const settings=useLoyaltyRead(load)
 if(!settings.data?.enabled)return null
 return <CustomerPurchaseBuilder key={business.id} items={items.filter(i=>settings.data!.item_ids.includes(i.id))} divisor={divisor} requireTable={settings.data.require_table}/>
}
function CustomerPurchaseBuilder({items,divisor,requireTable}:{items:MenuItem[];divisor:number;requireTable:boolean}){
 const auth=useAuth(),{business}=useBusiness(),navigate=useNavigate()
 const money=usePurchaseMoney(business.currency)
 const key=purchaseDraftKey(business.id)
 const [draft,setDraft]=useState<PurchaseDraft>(()=>{try{return readPurchaseDraft(sessionStorage.getItem(key))}catch{return emptyPurchaseDraft()}})
 const {cart,name,table}=draft
 const [open,setOpen]=useState(()=>Object.keys(cart).length>0||!!name||!!table)
 function saveDraft(next:PurchaseDraft){setDraft(next);try{sessionStorage.setItem(key,serializePurchaseDraft(next));return true}catch{return false}}
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false)
 const request=useRef<string|null>(null)
 const available=useMemo(()=>items.filter(i=>i.isAvailable&&i.price>0).sort((a,b)=>a.name.localeCompare(b.name,'es-AR')),[items])
 const selected=available.filter(i=>(cart[i.id]??0)>0)
 const total=selected.reduce((sum,i)=>sum+safeCents(String(i.price))*BigInt(cart[i.id]),0n)
 const rate=safeCents(String(divisor)),points=rate>0n?total/rate:0n
 function change(id:string,delta:number){const next={...cart,[id]:Math.min(99,Math.max(0,(cart[id]??0)+delta))};saveDraft({...draft,cart:next});request.current=null}
 async function send(){
 if(!auth.session){if(!saveDraft(draft)){setMessage('No pudimos guardar tu selección en este navegador. Revisá el almacenamiento antes de continuar.');return}navigate(authEntryPath('/login',businessPath(business.slug)));return}
 if(busy||!selected.length||name.trim().length<2||(requireTable&&!/^[1-9][0-9]{0,3}$/.test(table)))return
 setBusy(true);setMessage('')
 try{
 request.current??=crypto.randomUUID()
 const {data,error}=await auth.store.getClient().rpc('submit_purchase_request',{business_id:business.id,request_id:request.current,customer_name:name.trim(),table_number:requireTable?Number(table):null,items:selected.map(i=>({item_id:i.id,quantity:cart[i.id]}))})
 if(error)throw error
 const row=parsePurchaseRow(data)
 setMessage(labels[row.status]);setDraft(emptyPurchaseDraft());try{sessionStorage.removeItem(key)}catch{/* The confirmed order must not be retried. */}request.current=null;window.dispatchEvent(new Event('cards-purchase-submitted'))
 }catch(error){const failure=purchaseError(error);if(failure.resetRequest)request.current=crypto.randomUUID();setMessage(failure.message);window.dispatchEvent(new Event('cards-purchase-submitted'))}finally{setBusy(false)}
 }
 return <section className="purchase-panel"><div className="purchase-builder-heading"><button className="button-primary" type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>Armar mi pedido y sumar puntos</button>{open&&<button type="button" className="purchase-close" aria-label="Cerrar armador de pedidos" onClick={()=>setOpen(false)}>×</button>}</div>{open&&<><label className="purchase-field">Nombre para el pedido<input placeholder="Ej. Lucía" autoComplete="name" required maxLength={80} value={name} disabled={busy} onChange={e=>saveDraft({...draft,name:e.target.value})}/></label>{requireTable&&<label className="purchase-field">Número de mesa<input placeholder="Ej. 4" required inputMode="numeric" maxLength={4} value={table} disabled={busy} onChange={e=>saveDraft({...draft,table:e.target.value})}/></label>}<div className="purchase-items">{available.map(i=><div key={i.id} className={'purchase-line'+((cart[i.id]??0)>0?' purchase-line-selected':'')}><span className="purchase-product"><strong>{i.name}</strong><small>{money(i.price)}</small></span><button type="button" disabled={busy||!(cart[i.id]>0)} onClick={()=>change(i.id,-1)} aria-label={'Quitar '+i.name}>−</button><span>{cart[i.id]??0}</span><button type="button" disabled={busy} onClick={()=>change(i.id,1)} aria-label={'Agregar '+i.name}>+</button></div>)}</div><p>Total estimado: {money(Number(total)/100)} <PointsBadge>+{formatPoints(String(points))} PTS</PointsBadge></p>{auth.session&&<OwnRewardProgress estimate={points}/>}{!auth.session&&<p className="purchase-guest-notice" role="note">Creá tu cuenta o iniciá sesión para enviar tu solicitud y sumar puntos. Tu selección queda guardada.</p>}<button className="button-primary purchase-send" disabled={busy||(!!auth.session&&(!selected.length||name.trim().length<2||(requireTable&&!/^[1-9][0-9]{0,3}$/.test(table))))} onClick={()=>void send()}>{busy?'Enviando…' :auth.session?'Enviar solicitud':'Crear cuenta o ingresar para enviar'}</button></>}{message&&<p role="status">{message}</p>}{auth.session&&<OwnOrders key={auth.session.user.id}/>}</section>
}
const shortLabels={pending:'Pendiente',approved:'Aprobada',rejected:'Rechazada',expired:'Vencida',spam:'Spam'}
function OwnOrders(){
 const {business}=useBusiness(),orders=useOrders(false)
 const money=usePurchaseMoney(business.currency)
 const latest=orders.data?.rows[0]
 return latest?<div className="purchase-last-order"><span>Última solicitud</span><span className={'purchase-state purchase-state-'+latest.status}>{shortLabels[latest.status]}</span><strong>{money(latest.total)}</strong></div>:null
}
export function PurchaseInbox({disabled,onApproved}:{disabled:boolean;onApproved:()=>void}){
 const auth=useAuth(),{business}=useBusiness(),orders=useOrders(true)
 const money=usePurchaseMoney(business.currency)
 const [busy,setBusy]=useState(false),[error,setError]=useState(false),[filter,setFilter]=useState<"pending"|"spam"|"history">("pending")
 async function decide(id:string,accept:boolean){if(disabled||busy)return;setBusy(true);setError(false);try{const {error}=await auth.store.getClient().rpc('decide_purchase_request',{business_id:business.id,order_id:id,accept});if(error)throw error;await orders.refresh();onApproved()}catch{setError(true)}finally{setBusy(false)}}
 const rows=orders.data?.rows.filter(r=>filter==='history'?r.status==='approved'||r.status==='rejected':r.status===filter)
 return <section id="purchase-inbox" className="purchase-panel operator-section-anchor" tabIndex={-1} aria-labelledby="purchase-inbox-title"><h2 id="purchase-inbox-title">Solicitudes de compra</h2><div className="purchase-builder-heading">{(["pending","history","spam"] as const).map(value=><button key={value} type="button" className="button-secondary" aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value==="pending"?"Pendientes":value==="history"?"Historial":"Spam"}</button>)}</div>{error&&<p role="alert">No se pudo confirmar. Actualizá y reintentá.</p>}{orders.error&&<p role="alert">No se pudo cargar la bandeja.</p>}{!orders.busy&&!orders.error&&orders.data&&!rows?.length&&<p className="muted">{filter==='spam'?'No hay solicitudes marcadas como spam.':filter==='history'?'No hay decisiones registradas.':'No hay solicitudes pendientes.'}</p>}{rows?.map(r=><article key={r.id} className="purchase-panel"><strong>{r.customer_name??r.display_name??'Cliente'}{r.table_number&& ' · Mesa '+r.table_number}</strong><p>{r.items.map(i=>i.quantity+' × '+i.name).join(' · ')}</p><p>{money(r.total)} · {r.points} PTS</p>{r.has_prior_confirmed_purchases===false&&<small className="purchase-state">Cuenta nueva</small>}{filter==='history'&&<p>{shortLabels[r.status]} · {r.decided_by_name??'Operador no identificado'}</p>}{filter==='pending'&&<><button className="button-primary" disabled={disabled||busy||r.customer_id===auth.session?.user.id} onClick={()=>void decide(r.id,true)}>Aceptar pago y acreditar</button><button className="button-secondary" disabled={disabled||busy} onClick={()=>void decide(r.id,false)}>Rechazar</button></>}</article>)}</section>
}


