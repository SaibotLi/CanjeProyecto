import {useEffect,useState} from 'react'
import {useBusiness} from '../business/businessContext'
import {customerQrUrl} from './customerQr'
export function CustomerQr({code}:{code:string}){
 const {business}=useBusiness(),[image,setImage]=useState(''),[error,setError]=useState(false)
 useEffect(()=>{let active=true;void import('qrcode').then(({default:QRCode})=>QRCode.toDataURL(customerQrUrl(window.location.origin,business.slug,code),{width:240,margin:3,errorCorrectionLevel:'M',color:{dark:'#081015',light:'#ffffff'}})).then(url=>{if(active){setImage(url);setError(false)}}).catch(()=>{if(active)setError(true)});return()=>{active=false}},[business.slug,code])
 return <div className="customer-qr">{image&&<img src={image} alt="Tu QR personal para que el comercio identifique tu cuenta" width="240" height="240"/>}{error&&<p role="status">No pudimos generar el QR. Podés mostrar tu código escrito.</p>}<p className="muted">Mostrá este QR al personal para sumar puntos. Solo identifica tu cuenta: no autoriza compras ni canjes.</p></div>
}
