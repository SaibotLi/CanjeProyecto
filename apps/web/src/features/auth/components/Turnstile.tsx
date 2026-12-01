import {useEffect,useRef,useState} from 'react'

type TurnstileApi={render:(element:HTMLElement,options:{sitekey:string;callback:(token:string)=>void;'expired-callback':()=>void;'error-callback':()=>void})=>string;remove:(id:string)=>void}
const getApi=()=> (window as Window & {turnstile?:TurnstileApi}).turnstile
let loading:Promise<TurnstileApi>|undefined
function loadTurnstile(){
 const existing=getApi()
 if(existing)return Promise.resolve(existing)
 if(!loading)loading=new Promise<TurnstileApi>((resolve,reject)=>{
  const script=document.createElement('script')
  script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
  script.async=true
  script.onload=()=>{const api=getApi();if(api)resolve(api);else reject(Error('Turnstile unavailable'))}
  script.onerror=()=>reject(Error('Turnstile unavailable'))
  document.head.append(script)
 }).catch(error=>{loading=undefined;throw error})
 return loading
}
export function Turnstile({siteKey,onToken}:{siteKey:string;onToken:(token:string)=>void}){
 const host=useRef<HTMLDivElement>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0)
 useEffect(()=>{
  let active=true,api:TurnstileApi|undefined,id:string|undefined
  onToken('')
  void loadTurnstile().then(value=>{
   if(!active||!host.current)return
   api=value;id=api.render(host.current,{sitekey:siteKey,callback:token=>{if(active){setFailed(false);onToken(token)}},'expired-callback':()=>{if(active)onToken('')},'error-callback':()=>{if(active){onToken('');setFailed(true)}}})
  }).catch(()=>{if(active)setFailed(true)})
  return()=>{active=false;if(id!==undefined)api?.remove(id)}
 },[siteKey,onToken,attempt])
 return <div><div ref={host}/>{failed&&<p role="alert">No pudimos cargar la verificación. <button type="button" className="text-link" onClick={()=>{setFailed(false);setAttempt(v=>v+1)}}>Reintentar</button></p>}</div>
}
