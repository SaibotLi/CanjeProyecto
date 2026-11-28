import {useRef,useState} from 'react'
import {Link} from 'react-router-dom'
import {useAuth} from '../auth/authContext'
import {AvatarImage} from '../auth/UserAvatar'
import {useAvatar} from '../auth/useAvatar'
import {useBusinessOptional} from '../business/businessContext'
import {businessPath} from '../business/businessRoutes'
import {achievements,conditionText,type AchievementId} from './achievementModel'
import {useAchievements,notifyAchievements} from './useAchievements'
import {equipAchievement} from './achievementData'
import './achievements.css'

export function ProfileIdentity(){
  const auth=useAuth(),avatar=useAvatar(),business=useBusinessOptional()?.business,{data}=useAchievements(business?.id)
  const title=achievements.find(a=>a.id===data?.title)
  return <div className={`achievement-identity reward-frame-${data?.frame??'default'}`}>
    <AvatarImage {...avatar}/><div className="achievement-identity-copy"><span className="eyebrow">{business?.name??'TU CUENTA'}</span><h2>{auth.profile?.displayName||'Tu perfil'}</h2><p className="achievement-equipped-title">{title?.title??'Tu historia empieza acá'}</p>{title&&<span className="achievement-equipped-badge">{title.icon} {title.name}</span>}</div>
  </div>
}
export function ProfilePopover(){
  const auth=useAuth(),business=useBusinessOptional()?.business,avatar=useAvatar(),dialog=useRef<HTMLDialogElement>(null)
  const profilePath=business?businessPath(business.slug,'profile'):'/profile'
  return <>
    <button type="button" className="user-avatar-link" aria-label="Abrir tarjeta de perfil" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}><AvatarImage {...avatar}/></button>
    <dialog ref={dialog} className="profile-popover" aria-labelledby="profile-popover-title" onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
      <div className="profile-popover-heading"><h2 id="profile-popover-title">Tu espacio</h2><button type="button" className="button-secondary" aria-label="Cerrar tarjeta de perfil" onClick={()=>dialog.current?.close()}>Cerrar</button></div>
      <ProfileIdentity/>
      {auth.session?<Link to={profilePath} className="button-primary" onClick={()=>dialog.current?.close()}>Personalizar perfil y ver logros</Link>:<><p>Creá tu cuenta para elegir tu foto y comenzar tu historia.</p><div className="profile-popover-actions"><Link className="button-primary" to="/login" state={{returnTo:profilePath}} onClick={()=>dialog.current?.close()}>Ingresar</Link><Link className="button-secondary" to="/register" state={{returnTo:profilePath}} onClick={()=>dialog.current?.close()}>Crear cuenta</Link></div></>}
    </dialog>
  </>
}
export function AchievementCollection(){
  const auth=useAuth(),business=useBusinessOptional()?.business,state=useAchievements(business?.id)
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),inFlight=useRef(false)
  if(!business)return <p className="muted">Abrí el perfil desde la carta de un comercio para ver sus logros.</p>
  if(state.loading)return <p role="status">Cargando tu colección…</p>
  if(state.error)return <div role="status"><p>{state.error}</p><button type="button" className="button-secondary" onClick={state.reload}>Reintentar logros</button></div>
  const data=state.data
  if(!data)return null
  async function equip(kind:'title'|'frame',value:AchievementId|null){
    if(inFlight.current||!business||!data)return
    const owner=auth.session?.user.id
    inFlight.current=true;setBusy(true);setError('')
    try{
      await equipAchievement(auth.store.getClient(),business.id,kind==='title'?value:data.title,kind==='frame'?value:data.frame)
      if(auth.store.getSnapshot().session?.user.id===owner)notifyAchievements()
    }catch(cause){if(auth.store.getSnapshot().session?.user.id===owner)setError(cause instanceof Error?cause.message:'No pudimos guardar la selección.')}
    finally{inFlight.current=false;setBusy(false)}
  }
  return <section className="achievement-collection" aria-labelledby="collection-title" aria-busy={busy}>
    <div><span className="eyebrow">TU HISTORIA EN {business.name}</span><h2 id="collection-title">Pequeñas visitas. Grandes historias.</h2><p className="muted">Títulos y marcos exclusivos. Sin descuentos ni puntos adicionales.</p></div>
    {!data.enabled&&<p className="achievement-notice">El comercio todavía no activó sus logros. Podés conocer los diseños; las recompensas están bloqueadas.</p>}
    <div className="achievement-cards">{achievements.map(achievement=>{
      const unlocked=data.enabled&&data.unlocked.includes(achievement.id),progress=achievement.id==='quiet'?data.quiet_visits:data.visits,goal=data.settings[achievement.goal]
      return <article key={achievement.id} className={`achievement-card reward-frame-${achievement.id}`}>
        <div className="achievement-card-top"><span className="achievement-sigil" aria-hidden="true">{achievement.icon}</span><span className="achievement-state">{unlocked?'DESBLOQUEADO':'POR DESCUBRIR'}</span></div>
        <h3>{achievement.name}</h3><p>{achievement.description}</p><strong className="achievement-reward-title">{achievement.title}</strong><p className="muted">{achievement.frame}</p>
        <p className="achievement-condition">{conditionText(achievement.id,data.settings)}</p><progress max={goal} value={Math.min(progress,goal)} aria-label={`Progreso de ${achievement.name}`}/><span className="muted">{Math.min(progress,goal)} / {goal} días registrados</span>
        <div className="achievement-equip-actions"><button type="button" className="button-secondary" disabled={busy||!unlocked} aria-pressed={data.title===achievement.id} onClick={()=>void equip('title',achievement.id)}>{data.title===achievement.id?'Título equipado':'Usar título'}</button><button type="button" className="button-secondary" disabled={busy||!unlocked} aria-pressed={data.frame===achievement.id} onClick={()=>void equip('frame',achievement.id)}>{data.frame===achievement.id?'Marco equipado':'Usar marco'}</button></div>
      </article>
    })}</div>
    <div className="achievement-reset"><button type="button" className="button-secondary" disabled={busy||!data.title} onClick={()=>void equip('title',null)}>Sin título</button><button type="button" className="button-secondary" disabled={busy||!data.frame} onClick={()=>void equip('frame',null)}>Marco clásico</button></div>
    {error&&<p role="alert">{error}</p>}<p className="muted">Cuenta como máximo una visita por día local con un consumo registrado y no anulado. El comercio confirma tus consumos. Los requisitos actuales determinan qué podés equipar.</p>
  </section>
}
