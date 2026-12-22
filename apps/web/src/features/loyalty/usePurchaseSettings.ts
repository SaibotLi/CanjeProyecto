import {useCallback} from 'react'
import {useAuth} from '../auth/authContext'
import {useBusiness} from '../business/businessContext'
import {useLoyaltyRead} from './useLoyaltyRead'
import {parsePurchaseSettings} from './purchaseRequestData'

export function usePurchaseSettings(enabled: boolean) {
 const {store}=useAuth(),{business}=useBusiness()
 const load=useCallback(async()=>{
  if(!enabled)return null
  const {data,error}=await store.getClient().rpc('get_purchase_settings',{business_id:business.id}).abortSignal(AbortSignal.timeout(12000))
  if(error)throw error
  return parsePurchaseSettings(data)
 },[store,business.id,enabled])
 return useLoyaltyRead(load, 0, enabled)
}
