import {useCallback,useEffect,useRef,useState} from 'react'
import {useAuth} from '../auth/authContext'
import {readAchievements} from './achievementData'
import type {AchievementProfile} from './achievementModel'
const eventName='canje-achievements-changed'
export function notifyAchievements(){window.dispatchEvent(new Event(eventName))}
export function useAchievements(businessId?: string){
  const auth=useAuth(),userId=auth.session?.user.id,identity=`${userId}:${businessId}`
  const [result,setResult]=useState<{identity:string;data:AchievementProfile|null;error:string}>(),[version,setVersion]=useState(0)
  const request=useRef(0)
  const reload=useCallback(()=>setVersion(v=>v+1),[])
  useEffect(()=>{window.addEventListener(eventName,reload);return()=>window.removeEventListener(eventName,reload)},[reload])
  useEffect(()=>{
    if(!businessId||!userId||auth.signingOut)return
    const generation=++request.current;let active=true
    void readAchievements(auth.store.getClient(),businessId).then(data=>{if(active&&request.current===generation)setResult({identity,data,error:''})}).catch(error=>{if(active&&request.current===generation)setResult({identity,data:null,error:error instanceof Error?error.message:'Logros no disponibles.'})})
    return()=>{active=false}
  },[auth.store,auth.revision,auth.signingOut,businessId,userId,identity,version])
  const current=!auth.signingOut&&result?.identity===identity?result:undefined
  return {data:current?.data??null,error:current?.error??'',loading:!!businessId&&!!userId&&!current,reload}
}
