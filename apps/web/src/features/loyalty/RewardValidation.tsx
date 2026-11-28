import {useRef,useState} from 'react'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {decimal,formatPaid} from './loyaltyData'
import {lookupVoucher,consumeVoucher,voucherCode,RewardError,type UseIntent,type Voucher} from './rewardData'

export function RewardValidation({disabled=false,onUsed}:{disabled?:boolean;onUsed?:()=>void}){
 const auth=useAuth(),{business}=useBusiness(),userId=auth.session!.user.id,key=`canje.reward.use:${business.id}:${userId}`
 const [pending,setPending]=useState<UseIntent|null>(()=>{try{const raw=sessionStorage.getItem(key);if(!raw)return null;const p=JSON.parse(raw);voucherCode(p.code);voucherCode(p.requestId);decimal(p.total);if(typeof p.reference!=='string'||!p.reference.trim()||p.reference.length>120)return null;return p}catch{return null}})
 const [code,setCode]=useState(pending?.code??''),[total,setTotal]=useState(pending?.total??''),[reference,setReference]=useState(pending?.reference??''),[voucher,setVoucher]=useState<Voucher|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),inFlight=useRef(false)
 const current=()=>auth.store.getSnapshot().session?.user.id===userId&&!auth.store.getSnapshot().signingOut
 async function lookup(){if(inFlight.current)return;inFlight.current=true;setBusy(true);setVoucher(null);setMessage('');try{const result=await lookupVoucher(auth.store,business.id,code);if(current()){setVoucher(result);setCode(result.id);if(result.status==='used')setMessage('Comprobante ya utilizado. No apliques otro descuento.')}}catch(cause){if(current())setMessage(cause instanceof Error?cause.message:'No pudimos comprobar el código.')}finally{inFlight.current=false;setBusy(false)}}
 async function consume(){
  if(inFlight.current)return
  inFlight.current=true;setBusy(true);setMessage('')
  try{
   const intent=pending??{requestId:crypto.randomUUID(),code:voucherCode(code),total:decimal(total),reference:reference.trim()}
   if(!intent.reference||intent.reference.length>120)throw new RewardError('Ingresá una referencia de ticket de hasta 120 caracteres.',true)
   try{sessionStorage.setItem(key,JSON.stringify(intent))}catch{throw new RewardError('No pudimos conservar el intento. No se envió la validación.',true)}
   setPending(intent)
   const result=await consumeVoucher(auth.store,business.id,intent)
   if(!current())return
   setVoucher(result);setMessage(`Uso confirmado. Descontá ${formatPaid(result.applied_discount!)} de este ticket. Acreditá puntos solo sobre lo efectivamente pagado después del descuento.`)
   try{sessionStorage.removeItem(key);setPending(null)}catch{/* Repeating the same intent remains safe. */}
   onUsed?.()
  }catch(cause){if(current()){setMessage(cause instanceof Error?cause.message:'No pudimos confirmar el uso.');if(cause instanceof RewardError&&cause.definite&&!pending){try{sessionStorage.removeItem(key);setPending(null)}catch{/* Retain intent. */}}}}
  finally{inFlight.current=false;setBusy(false)}
 }
 return <section className="reward-validator admin-editor" aria-labelledby="reward-validation-title"><h2 id="reward-validation-title">Validar recompensa</h2><p className="muted">Consultá el comprobante del cliente. Aplicá el descuento únicamente después de que el servidor confirme su uso.</p>
  <label htmlFor="reward-code">Código del comprobante</label><input id="reward-code" value={code} maxLength={36} autoComplete="off" spellCheck={false} disabled={disabled||busy||!!pending} onChange={e=>{setCode(e.target.value);setVoucher(null)}}/>
  <button type="button" className="button-secondary" disabled={disabled||busy||!!pending} onClick={()=>void lookup()}>Comprobar código</button>
  {voucher&&<div className="reward-validation-result" role="status"><strong>{voucher.status==='available'?'Comprobante disponible':'Comprobante utilizado'}</strong><p>Beneficio: hasta {formatPaid(voucher.discount_amount)} en cualquier producto de {business.name}.</p></div>}
  {(voucher?.status==='available'||pending)&&<form className="auth-form" onSubmit={e=>{e.preventDefault();void consume()}}><label htmlFor="reward-total">Total del ticket antes de aplicar el descuento · ARS</label><input id="reward-total" value={total} inputMode="decimal" required disabled={disabled||busy||!!pending} onChange={e=>setTotal(e.target.value)}/><label htmlFor="reward-ticket">Referencia del ticket</label><input id="reward-ticket" value={reference} required maxLength={120} disabled={disabled||busy||!!pending} onChange={e=>setReference(e.target.value)}/><p className="muted">Un solo uso. Si el ticket es menor al beneficio, se descuenta solo su importe, sin vuelto ni saldo restante.</p><button className="button-primary" type="submit" disabled={disabled||busy}>{busy?'Confirmando…':pending?'Recuperar misma validación':'Confirmar uso y aplicar descuento'}</button></form>}
  {message&&<p role="status">{message}</p>}
 </section>
}
