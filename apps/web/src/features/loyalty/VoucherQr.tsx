import {useEffect,useState} from 'react'
import {useBusiness} from '../business/businessContext'
import {rewardVoucherUrl} from './rewardQr'
export function VoucherQr({id}:{id:string}){
 const {business}=useBusiness(),[image,setImage]=useState(''),[message,setMessage]=useState('')
 useEffect(()=>{let active=true;void import('qrcode').then(({default:QRCode})=>QRCode.toDataURL(rewardVoucherUrl(window.location.origin,business.slug,id),{width:240,margin:2,errorCorrectionLevel:'M',color:{dark:'#081015',light:'#ffffff'}})).then(url=>{if(active)setImage(url)}).catch(()=>{if(active)setMessage('No pudimos generar el QR. El código escrito sigue disponible.')});return()=>{active=false}},[business.slug,id])
 async function share(){const url=rewardVoucherUrl(window.location.origin,business.slug,id);try{if(navigator.share)await navigator.share({title:`Recompensa · ${business.name}`,text:'Mostrá este comprobante al personal para que verifique el descuento.',url});else{await navigator.clipboard.writeText(url);setMessage('Enlace del comprobante copiado.')}}catch(cause){if(!(cause instanceof DOMException&&cause.name==='AbortError'))setMessage('No pudimos compartirlo. Podés mostrar el QR o copiar el código.')}}
 return <div className="reward-qr">{image&&<img src={image} alt="QR para que el personal consulte este comprobante" width="240" height="240"/>}<p className="muted">Mostrá este QR al personal. Escanearlo solo consulta el comprobante: no lo marca como utilizado.</p><button type="button" className="button-secondary" onClick={()=>void share()}>Compartir comprobante</button>{message&&<p role="status">{message}</p>}</div>
}
