import {useCallback,useEffect,useRef,useState} from 'react'
import {useAuth} from '../auth/authContext'
import {readAchievements} from './achievementData'
import type {AchievementProfile} from './achievementModel'
import {createInflightReads} from '../../lib/inflightReads'
import {listenForVisibleRefresh} from '../../lib/visibleRefresh'
const eventName='canje-achievements-changed'
const sharedRead=createInflightReads<AchievementProfile>()
let changeEpoch=0
export function notifyAchievements(){changeEpoch++;window.dispatchEvent(new Event(eventName))}
export function useAchievements(businessId?: string){
  const auth=useAuth(),userId=auth.session?.user.id,identity=`${userId}:${businessId}`
  const [result,setResult]=useState<{identity:string;data:AchievementProfile|null;error:string}>(),[version,setVersion]=useState(0)
  const request=useRef(0)
  const reload=useCallback(()=>notifyAchievements(),[])
  useEffect(()=>{if(businessId&&userId&&!auth.signingOut)return listenForVisibleRefresh(()=>setVersion(v=>v+1))},[businessId,userId,auth.signingOut])
  useEffect(()=>{const changed=()=>setVersion(v=>v+1);window.addEventListener(eventName,changed);return()=>window.removeEventListener(eventName,changed)},[])
  useEffect(()=>{
    if(!businessId||!userId||auth.signingOut)return
    const generation=++request.current;let active=true
    const client=auth.store.getClient(),key=JSON.stringify([userId,businessId,auth.revision,changeEpoch])
    void sharedRead(client,key,()=>readAchievements(client,businessId)).then(data=>{if(active&&request.current===generation)setResult({identity,data,error:''})}).catch(error=>{if(active&&request.current===generation)setResult({identity,data:null,error:error instanceof Error?error.message:'Logros no disponibles.'})})
    return()=>{active=false}
  },[auth.store,auth.revision,auth.signingOut,businessId,userId,identity,version])
  const current=!auth.signingOut&&result?.identity===identity?result:undefined
  return {data:current?.data??null,error:current?.error??'',loading:!!businessId&&!!userId&&!current,reload}
}
