import {useCallback,useState} from 'react'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {readAdminCatalog,type AdminItem} from '../admin/adminData'
import {useLoyaltyRead} from './useLoyaltyRead'
import {parsePurchaseSettings,type PurchaseSettings as Settings} from './purchaseRequestData'
export function PurchaseSettingsPanel({disabled}:{disabled:boolean}){
 const auth=useAuth(),{business}=useBusiness()
 const load=useCallback(async()=>{
 const client=auth.store.getClient()
 const [settings,catalog]=await Promise.all([client.rpc('get_purchase_settings',{business_id:business.id}),readAdminCatalog(client,business.id)])
 if(settings.error||!settings.data)throw Error('No settings')
 return {settings:parsePurchaseSettings(settings.data),items:catalog.items}
 },[auth.store,business.id])
 const result=useLoyaltyRead(load,auth.revision)
 return <section className="admin-card"><h2>Pedidos desde la carta</h2>{result.error?<p role="alert">No se pudo cargar la configuración de pedidos.</p>:result.data?<SettingsForm key={business.id} initial={result.data.settings} items={result.data.items} disabled={disabled}/>:<p>Cargando configuración…</p>}</section>
}
function SettingsForm({initial,items,disabled}:{initial:Settings;items:AdminItem[];disabled:boolean}){
 const auth=useAuth(),{business}=useBusiness()
 const [draft,setDraft]=useState(initial),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 async function save(){if(disabled||busy)return;setBusy(true);setMessage('');try{const {error}=await auth.store.getClient().rpc('save_purchase_settings',{business_id:business.id,...draft});if(error)throw error;setMessage('Configuración guardada.')}catch{setMessage('No pudimos guardar. Reintentá.')}finally{setBusy(false)}}
 return <fieldset disabled={disabled||busy}><label className="admin-check"><input type="checkbox" checked={draft.enabled} onChange={e=>setDraft(d=>({...d,enabled:e.target.checked}))}/> Habilitar pedidos</label><label className="admin-check"><input type="checkbox" checked={draft.require_table} onChange={e=>setDraft(d=>({...d,require_table:e.target.checked}))}/> Solicitar número de mesa obligatorio</label><p>El nombre del cliente siempre es obligatorio. Seleccioná los productos que podrán pedirse.</p>{items.filter(i=>i.isActive).map(i=><label key={i.id} className="admin-check"><input type="checkbox" checked={draft.item_ids.includes(i.id)} onChange={e=>setDraft(d=>({...d,item_ids:e.target.checked?[...d.item_ids,i.id]:d.item_ids.filter(id=>id!==i.id)}))}/>{i.name}</label>)}<button type="button" className="button-primary" onClick={()=>void save()}>Guardar pedidos</button>{message&&<p role="status">{message}</p>}</fieldset>
}
