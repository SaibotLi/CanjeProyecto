import {lazy,Suspense,useRef,useState,type FormEvent} from 'react'
import {Link} from 'react-router-dom'
import {useAuth} from '../auth/authContext'
import {displayNameMaxLength,updateDisplayName} from '../auth/authData'
import {useAvatar} from '../auth/useAvatar'
import {AvatarImage} from '../auth/UserAvatar'
import {useBusinessOptional} from '../business/businessContext'
import {businessPath} from '../business/businessRoutes'
import {achievements,frameName,type AchievementId} from './achievementModel'
import {equipAchievement} from './achievementData'
import {notifyAchievements,useAchievements} from './useAchievements'
import {ProfileFrameCard} from './ProfileFrameCard'
import {isPodiumPreview,selectableFrames} from './podiumPreview'
const AvatarEditor=lazy(async()=>({default:(await import('../auth/AvatarEditor')).AvatarEditor}))

export function QuickProfileEditor({onClose}:{onClose:()=>void}){
 const auth=useAuth(),business=useBusinessOptional()?.business,avatar=useAvatar(),state=useAchievements(business?.id)
 const [mode,setMode]=useState<'name'|'photo'|null>(null),[name,setName]=useState(auth.profile?.displayName??'')
 const [confirmed,setConfirmed]=useState<{source:typeof state.data;data:NonNullable<typeof state.data>}|null>(null)
 const [savedName,setSavedName]=useState<string|null>(null)
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),lock=useRef(false)
 const data=confirmed?.source===state.data?confirmed.data:state.data
 const [preview,setPreview]=useState<AchievementId|null>(null)
 const activePreview=isPodiumPreview(data,preview)?preview:null
 const owner=auth.session?.user.id
 const current=()=>auth.store.getSnapshot().session?.user.id===owner&&!auth.store.getSnapshot().signingOut
 async function saveName(e:FormEvent){e.preventDefault();if(!owner||lock.current)return;lock.current=true;setBusy(true);setMessage('')
 try{const profile=await updateDisplayName(auth.store.getClient(),owner,name);if(current()){setSavedName(profile.displayName??'');setMode(null);await auth.store.reload()}}catch{if(current())setMessage('No pudimos guardar tu nombre. Reintentá.')}finally{lock.current=false;setBusy(false)}}
 async function equip(kind:'frame'|'title',value:AchievementId|null){if(!business||!data||!owner||lock.current)return;lock.current=true;setBusy(true);setMessage('')
 try{const result=await equipAchievement(auth.store.getClient(),business.id,kind==='title'?value:data.title,kind==='frame'?value:data.frame);if(current()){setConfirmed({source:state.data,data:result});notifyAchievements()}}catch{if(current())setMessage('No pudimos guardar el cambio. Reintentá.')}finally{lock.current=false;setBusy(false)}}
 const visibleName=(savedName??auth.profile?.displayName)||'Tu perfil'
 const title=achievements.find(a=>a.id===data?.title)?.title??'Socio'
 return <div className="quick-profile-editor">
 <ProfileFrameCard frame={activePreview??data?.frame??null} avatar={<button type="button" className="quick-profile-avatar" aria-label="Cambiar foto de perfil" onClick={()=>setMode('photo')}><AvatarImage {...avatar}/></button>} name={visibleName} title={title} business={business?.name} balance={business?.loyaltyEnabled?data?.balance:undefined} onEditName={()=>{setName(savedName??auth.profile?.displayName??'');setMode('name')}}/>
 <div className="quick-profile-actions"><button type="button" className="button-secondary" onClick={()=>setMode('name')}>Editar nombre</button><button type="button" className="button-secondary" onClick={()=>setMode('photo')}>Cambiar foto</button></div>
 {mode==='name'&&<form className="auth-form" onSubmit={saveName}><label htmlFor="quick-profile-name">Nombre o apodo</label><input id="quick-profile-name" autoFocus autoComplete="nickname" maxLength={displayNameMaxLength} value={name} onChange={e=>setName(e.target.value)}/><button className="button-primary" disabled={busy} type="submit">Guardar nombre</button><button type="button" className="button-secondary" onClick={()=>setMode(null)}>Cancelar</button></form>}
 {mode==='photo'&&<Suspense fallback={<p role="status">Cargando editor de foto…</p>}><AvatarEditor/><button type="button" className="button-secondary" onClick={()=>setMode(null)}>Listo</button></Suspense>}
 {business?.loyaltyEnabled&&(state.loading?<p role="status">Cargando marcos y títulos…</p>:state.error?<button type="button" className="button-secondary" onClick={state.reload}>Reintentar personalización</button>:data&&<fieldset className="quick-profile-equipment" disabled={busy}><legend>Tu estilo</legend><label>Marco<select value={activePreview??data.frame??''} onChange={e=>{const id=(e.target.value||null) as AchievementId|null;if(isPodiumPreview(data,id)){setPreview(id)}else{setPreview(null);if(id!==data.frame)void equip('frame',id)}}}><option value="">Marco clásico</option>{selectableFrames(data).map(id=><option key={id} value={id}>{frameName(id)}{isPodiumPreview(data,id)?' (vista previa)':''}</option>)}</select></label><label>Título<select value={data.title??''} onChange={e=>void equip('title',(e.target.value||null) as AchievementId|null)}><option value="">Sin título</option>{achievements.filter(a=>data.unlocked.includes(a.id)).map(a=><option key={a.id} value={a.id}>{a.title}</option>)}</select></label></fieldset>)}
 {activePreview&&<p className="muted" role="status">Vista previa: no modifica tu marco equipado. <button type="button" className="text-link" onClick={()=>setPreview(null)}>Cerrar vista previa</button></p>}
 {message&&<p role="alert">{message}</p>}
 <Link className="button-primary" to={business?businessPath(business.slug,'profile'):'/profile'} onClick={onClose}>Ir a mi perfil y ver logros</Link>
 </div>
}
