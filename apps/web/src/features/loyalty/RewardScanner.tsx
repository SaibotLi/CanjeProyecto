import {useEffect,useRef,useState} from 'react'
import {cameraError} from './qrCamera'
export function RewardScanner({disabled,onRead,label='Escanear QR de recompensa'}:{disabled:boolean;onRead:(value:string)=>void;label?:string}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),generation=useRef(0),mounted=useRef(false),blocked=useRef(disabled),opening=useRef(false),file=useRef<HTMLInputElement>(null)
 const [active,setActive]=useState(false),[starting,setStarting]=useState(false),[reading,setReading]=useState(false),[message,setMessage]=useState('')
 function release(){generation.current++;if(timer.current)clearTimeout(timer.current);timer.current=null;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(video.current)video.current.srcObject=null;opening.current=false}
 useEffect(()=>{blocked.current=disabled;if(!disabled)return;release();const timer=setTimeout(()=>{setActive(false);setStarting(false)},0);return()=>clearTimeout(timer)},[disabled])
 useEffect(()=>{mounted.current=true;const visibility=()=>{if(document.visibilityState==='hidden'){release();setActive(false);setStarting(false)}};document.addEventListener('visibilitychange',visibility);return()=>{mounted.current=false;release();document.removeEventListener('visibilitychange',visibility)}},[])
 async function start(){
  if(opening.current||stream.current||disabled||reading)return
  opening.current=true;setStarting(true);setActive(false);setMessage('');const ticket=++generation.current
  try{
   if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw Object.assign(Error(),{name:'UnsupportedCamera'})
   // Request only video, directly from this user click; no microphone permission.
   const camera=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}}})
   if(!mounted.current||generation.current!==ticket||blocked.current){camera.getTracks().forEach(t=>t.stop());return}
   stream.current=camera;video.current!.srcObject=camera;await video.current!.play()
   if(!mounted.current||generation.current!==ticket||blocked.current){camera.getTracks().forEach(t=>t.stop());return}
   setActive(true)
   const {decodeQrPixels}=await import('./qrCamera'),canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
   if(!ctx)throw Error('Canvas unavailable')
   function scan(){
    if(!mounted.current||generation.current!==ticket||blocked.current)return
    const v=video.current
    if(v&&v.readyState>=2&&v.videoWidth){try{const scale=Math.min(1,720/v.videoWidth);canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale);ctx!.drawImage(v,0,0,canvas.width,canvas.height);const pixels=ctx!.getImageData(0,0,canvas.width,canvas.height),value=decodeQrPixels(pixels.data,canvas.width,canvas.height);if(value){release();setActive(false);onRead(value);return}}catch{/* Retry while focusing on a readable frame. */}}
    timer.current=setTimeout(scan,250)
   }
   scan()
  }catch(cause){if(generation.current===ticket){release();if(mounted.current){setActive(false);setMessage(cameraError(cause))}}}
  finally{if(mounted.current&&(!opening.current||generation.current===ticket))setStarting(false)}
 }
 async function photo(image:File){
  if(disabled||reading)return;release();setActive(false);setStarting(false);setReading(true);setMessage('');const ticket=generation.current
  try{
   if(!['image/jpeg','image/png','image/webp'].includes(image.type)||image.size>10*1024*1024)throw Error('Elegí una imagen JPG, PNG o WebP de hasta 10 MB.')
   const bitmap=await createImageBitmap(image)
   try{const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('No pudimos leer la imagen.');ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),{decodeQrPixels}=await import('./qrCamera'),value=decodeQrPixels(pixels.data,canvas.width,canvas.height);if(!mounted.current||generation.current!==ticket||blocked.current)return;if(!value)throw Error('No encontramos un QR legible. Probá una foto más clara o ingresá el código.');onRead(value)}finally{bitmap.close()}
  }catch(cause){if(mounted.current&&generation.current===ticket)setMessage(cause instanceof Error?cause.message:'No pudimos leer la imagen.')}
  finally{if(mounted.current)setReading(false)}
 }
 return <div className="reward-scanner"><div className="qr-scanner-actions"><button type="button" className="button-secondary" disabled={disabled||reading} onClick={()=>{if(stream.current||opening.current){release();setActive(false);setStarting(false)}else void start()}}>{starting?'Cancelar apertura':active?'Cerrar cámara':label}</button><button type="button" className="button-secondary" disabled={disabled||reading||starting} onClick={()=>file.current?.click()}>{reading?'Leyendo QR…':'Cargar foto del QR'}</button></div><input ref={file} hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="Foto del QR" onChange={e=>{const image=e.target.files?.[0];e.target.value='';if(image)void photo(image)}}/><video ref={video} hidden={(!active&&!starting)||disabled} playsInline muted autoPlay aria-label="Cámara para escanear QR"/>{active&&!disabled&&<p className="muted">Apuntá al QR completo y mantené el teléfono quieto.</p>}{message&&<p role="status">{message}</p>}</div>
}
