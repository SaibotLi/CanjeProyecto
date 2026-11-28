import {useCallback,useEffect,useState} from 'react'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {useLoyaltyRead} from './useLoyaltyRead'
import {readRewardInbox,type InboxVoucher} from './rewardData'
import {formatPaid,readableCode} from './loyaltyData'
import {PointsBadge} from '../../components/PointsBadge'
export function RewardInbox({disabled,onSelect,revision}:{disabled:boolean;onSelect:(id:string)=>void;revision:number}){
 const auth=useAuth(),{business}=useBusiness()
 const load=useCallback(()=>{if(disabled)throw Error('Paused');return readRewardInbox(auth.store,business.id)},[auth.store,business.id,disabled])
 const result=useLoyaltyRead(load,auth.revision+revision)
 const {busy:refreshing,refresh}=result
 useEffect(()=>{if(disabled)return;const timer=setInterval(()=>{if(!refreshing&&document.visibilityState==='visible')void refresh()},15000);return()=>clearInterval(timer)},[disabled,refreshing,refresh])
 const [pages,setPages]=useState<{source:typeof result.data;rows:InboxVoucher[];hasMore:boolean}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false)
 const extra=pages?.source===result.data?pages:null,rows=[...(result.data?.vouchers??[]),...(extra?.rows??[])],more=extra?.hasMore??result.data?.has_more
 async function next(){if(busy||!rows.length)return;setBusy(true);setError(false);const source=result.data;try{const page=await readRewardInbox(auth.store,business.id,rows[rows.length-1]);setPages({source,rows:[...(extra?.rows??[]),...page.vouchers].filter((v,i,a)=>a.findIndex(x=>x.id===v.id)===i),hasMore:page.has_more})}catch{setError(true)}finally{setBusy(false)}}
 return <section className="reward-inbox" aria-labelledby="reward-inbox-title">
  <div className="reward-inbox-heading"><span className="reward-inbox-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 5h16v14H4zM4 13h5l2 3h2l2-3h5"/></svg></span><div><h3 id="reward-inbox-title">Comprobantes pendientes</h3><p className="muted">Elegí al cliente para revisar su recompensa.</p></div></div>
  {disabled?<p className="reward-inbox-empty">Terminá o recuperá la validación actual para consultar otros comprobantes.</p>:<>
   {result.error&&<p role="status">No pudimos actualizar la bandeja. Podés escanear el QR del cliente o pegar su código.</p>}
   {result.busy&&!result.data&&<p role="status">Consultando comprobantes…</p>}
   {result.data&&!rows.length&&<div className="reward-inbox-empty"><strong>No hay recompensas pendientes</strong><p>Los comprobantes de otros clientes aparecen acá cuando canjean sus puntos.</p></div>}
   {!!rows.length&&<ul>{rows.map(v=><li key={v.id}><div><strong>{v.display_name||'Cliente sin nombre'}</strong><p>Código de cliente: {readableCode(v.customer_code)}</p><p>{formatPaid(v.discount_amount)} · <PointsBadge>{v.points_cost} PTS</PointsBadge></p><small>{new Date(v.created_at).toLocaleString('es-AR',{timeZone:business.timezone,dateStyle:'short',timeStyle:'short'})}</small></div><button type="button" className="button-secondary" disabled={disabled||busy} onClick={()=>onSelect(v.id)}>Revisar</button></li>)}</ul>}
   {more&&<button type="button" className="button-secondary" disabled={busy||result.busy} onClick={()=>void next()}>{busy?'Cargando…':'Ver más'}</button>}
   {error&&<p role="alert">No pudimos cargar más comprobantes. Reintentá.</p>}
  </>}
  <footer className="reward-inbox-footer"><span>Actualización automática cada 15 s</span><button type="button" className="button-secondary" disabled={disabled||result.busy||busy} onClick={()=>void result.refresh()}>{result.busy?'Actualizando…':'Actualizar bandeja'}</button></footer>
 </section>
}
