import {useCallback,useState} from 'react'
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
 const [pages,setPages]=useState<{source:typeof result.data;rows:InboxVoucher[];hasMore:boolean}|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false)
 const extra=pages?.source===result.data?pages:null,rows=[...(result.data?.vouchers??[]),...(extra?.rows??[])],more=extra?.hasMore??result.data?.has_more
 async function next(){if(busy||!rows.length)return;setBusy(true);setError(false);const source=result.data;try{const page=await readRewardInbox(auth.store,business.id,rows[rows.length-1]);setPages({source,rows:[...(extra?.rows??[]),...page.vouchers].filter((v,i,a)=>a.findIndex(x=>x.id===v.id)===i),hasMore:page.has_more})}catch{setError(true)}finally{setBusy(false)}}
 return <section className="reward-inbox" aria-labelledby="reward-inbox-title"><div className="reward-inbox-heading"><h3 id="reward-inbox-title">Comprobantes pendientes</h3><button type="button" className="button-secondary" disabled={disabled||result.busy||busy} onClick={()=>void result.refresh()}>Actualizar bandeja</button></div><p className="muted">Elegí al cliente que está comprando. Revisar un comprobante no aplica el descuento.</p>
 {disabled?<p>Terminá o recuperá la validación actual para consultar otros comprobantes.</p>:<>{result.error&&<p role="status">No pudimos cargar la bandeja. Si aún no fue activada en Supabase, podés usar el QR o pegar el código.</p>}{result.busy&&!result.data&&<p role="status">Consultando comprobantes…</p>}{result.data&&!rows.length&&<p>No hay comprobantes pendientes de otros clientes.</p>}<ul>{rows.map(v=><li key={v.id}><div><strong>{v.display_name||'Cliente sin nombre'}</strong><p>Código de cliente: {readableCode(v.customer_code)}</p><p>{formatPaid(v.discount_amount)} · <PointsBadge>{v.points_cost} PTS</PointsBadge></p><small>{new Date(v.created_at).toLocaleString('es-AR',{timeZone:business.timezone,dateStyle:'short',timeStyle:'short'})}</small></div><button type="button" className="button-secondary" disabled={disabled||busy} onClick={()=>onSelect(v.id)}>Revisar</button></li>)}</ul>{more&&<button type="button" className="button-secondary" disabled={busy||result.busy} onClick={()=>void next()}>{busy?'Cargando…':'Ver más'}</button>}{error&&<p role="alert">No pudimos cargar más comprobantes. Reintentá.</p>}</>}
 </section>
}
