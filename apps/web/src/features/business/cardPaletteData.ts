import type {AuthStore} from '../auth/sessionStore'
import type {AuthorityStore,AuthorityState} from '../authority/authorityStore'
import {AdminError} from '../admin/adminData'
import {isCardPalette} from './cardPalettes'

export function canEditCardPalette(state:AuthorityState,businessId:string,userId:string|undefined){
  return !!userId&&state.status==='ready'&&!state.checking&&state.userId===userId&&state.data?.userId===userId
    &&!!state.data.adminBusinesses.some(b=>b.id===businessId&&b.isActive)
}
export async function saveCardPalette(auth:AuthStore,authority:AuthorityStore,businessId:string,palette:unknown){
  if(!isCardPalette(palette))throw new AdminError('Elegí una de las paletas disponibles.','validation')
  const snapshot=auth.getSnapshot(),session=snapshot.session
  if(!session||snapshot.initializing||snapshot.signingOut||snapshot.logoutError)throw new AdminError('Ingresá para guardar la paleta.','session')
  const current=()=>{const next=auth.getSnapshot();return next.session?.user.id===session.user.id&&next.epoch===snapshot.epoch&&!next.signingOut&&!next.logoutError}
  const permissions=await authority.reload()
  if(!current()||permissions?.userId!==session.user.id||!permissions.adminBusinesses.some(b=>b.id===businessId&&b.isActive))throw new AdminError('No pudimos comprobar tu permiso actual para editar este comercio.','authority')
  try{
    const result=await auth.getClient().from('business_presentation').update({card_palette:palette}).eq('business_id',businessId)
      .select('business_id,card_palette').setHeader('Authorization',`Bearer ${session.access_token}`).abortSignal(AbortSignal.timeout(15000)).single()
    if(result.error||result.data?.business_id!==businessId||result.data.card_palette!==palette||!current())throw new Error('Unconfirmed palette')
  }catch{
    throw new AdminError('No pudimos confirmar la paleta. Actualizá la carta para comprobar si se guardó y revisá tu conexión o tus permisos antes de reintentar.','save')
  }finally{await authority.reload()}
  if(!current())throw new AdminError('La sesión cambió. Actualizá la carta para comprobar la paleta.','session')
  return palette
}
