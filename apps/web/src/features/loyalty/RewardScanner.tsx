import {useEffect,useRef,useState} from 'react'
import {cameraError} from './qrCamera'
export function RewardScanner({disabled,onRead,label='Escanear QR de recompensa'}:{disabled:boolean;onRead:(value:string)=>void;label?:string}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),generation=useRef(0),mounted=useRef(false),blocked=useRef(disabled),opening=useRef(false)
 const [active,setActive]=useState(false),[starting,setStarting]=useState(false),[message,setMessage]=useState('')
 function release(){generation.current++;if(timer.current)clearTimeout(timer.current);timer.current=null;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(video.current)video.current.srcObject=null;opening.current=false}
 useEffect(()=>{blocked.current=disabled;if(!disabled)return;release();const timer=setTimeout(()=>{setActive(false);setStarting(false)},0);return()=>clearTimeout(timer)},[disabled])
 useEffect(()=>{mounted.current=true;const visibility=()=>{if(document.visibilityState==='hidden'){release();setActive(false);setStarting(false)}};document.addEventListener('visibilitychange',visibility);return()=>{mounted.current=false;release();document.removeEventListener('visibilitychange',visibility)}},[])
 async function start(){
  if(opening.current||stream.current||disabled)return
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
 return <div className="reward-scanner"><div className="qr-scanner-actions"><button type="button" className="button-secondary" disabled={disabled} onClick={()=>{if(stream.current||opening.current){release();setActive(false);setStarting(false)}else void start()}}>{starting?'Cancelar apertura':active?'Cerrar cámara':label}</button></div><video ref={video} hidden={(!active&&!starting)||disabled} playsInline muted autoPlay aria-label="Cámara para escanear QR"/>{active&&!disabled&&<p className="muted">Apuntá al QR completo y mantené el teléfono quieto.</p>}{message&&<p role="status">{message}</p>}</div>
}
