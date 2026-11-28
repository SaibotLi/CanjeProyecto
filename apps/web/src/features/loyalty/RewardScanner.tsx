import {useEffect,useRef,useState} from 'react'
type Detector={detect:(video:HTMLVideoElement)=>Promise<{rawValue:string}[]>}
type DetectorConstructor={new(options:{formats:string[]}):Detector;getSupportedFormats?:()=>Promise<string[]>}
export function RewardScanner({disabled,onRead}:{disabled:boolean;onRead:(value:string)=>void}){
 const video=useRef<HTMLVideoElement>(null),stream=useRef<MediaStream|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),generation=useRef(0),mounted=useRef(false)
 const [active,setActive]=useState(false),[starting,setStarting]=useState(false),[message,setMessage]=useState('')
 const blocked=useRef(disabled);useEffect(()=>{blocked.current=disabled},[disabled])
 function release(){generation.current++;if(timer.current)clearTimeout(timer.current);timer.current=null;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(video.current)video.current.srcObject=null}
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;release()}},[])
 async function start(){
  if(starting||active||disabled)return
  setStarting(true);setMessage('');const ticket=++generation.current
  try{
   const Constructor=(window as unknown as {BarcodeDetector?:DetectorConstructor}).BarcodeDetector
   if(!Constructor||!navigator.mediaDevices?.getUserMedia)throw Error('unsupported')
   if(Constructor.getSupportedFormats&&!(await Constructor.getSupportedFormats()).includes('qr_code'))throw Error('unsupported')
   const camera=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'}}})
   if(!mounted.current||generation.current!==ticket||blocked.current){camera.getTracks().forEach(t=>t.stop());return}
   stream.current=camera;video.current!.srcObject=camera;await video.current!.play();if(!mounted.current||generation.current!==ticket||blocked.current){release();return}setActive(true)
   const detector=new Constructor({formats:['qr_code']})
   async function scan(){
    if(!mounted.current||generation.current!==ticket||blocked.current){release();if(mounted.current)setActive(false);return}
    try{const found=await detector.detect(video.current!);if(generation.current!==ticket)return;if(found[0]?.rawValue){release();setActive(false);onRead(found[0].rawValue);return}}catch{/* Wait for a readable frame. */}
    if(generation.current===ticket)timer.current=setTimeout(()=>void scan(),250)
   }
   void scan()
  }catch(cause){release();if(mounted.current)setMessage(cause instanceof Error&&cause.message==='unsupported'?'Este navegador no permite escanear dentro de la web. Usá la cámara del teléfono para abrir el QR, elegí al cliente en la bandeja o pegá el código.':'No pudimos abrir la cámara. Habilitá el permiso de cámara de este sitio en tu navegador y reintentá. También podés elegir al cliente en la bandeja o pegar el código.')}
  finally{if(mounted.current)setStarting(false)}
 }
 return <div className="reward-scanner"><button type="button" className="button-secondary" disabled={disabled||starting||active} onClick={()=>void start()}>{starting?'Abriendo cámara…':'Escanear QR del cliente'}</button><video ref={video} hidden={!active} playsInline muted aria-label="Cámara para escanear comprobante"/>{active&&<button type="button" className="button-secondary" onClick={()=>{release();setActive(false)}}>Cerrar cámara</button>}{message&&<p role="status">{message}</p>}</div>
}
