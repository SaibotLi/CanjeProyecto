import {lazy,Suspense,useRef, useState} from 'react'
import {Link} from 'react-router-dom'
import {businessPath} from '../business/businessRoutes'
import {PointsBadge} from '../../components/PointsBadge'
import {Icon} from '../../components/Icon'
import {authEntryPath} from '../auth/authNavigation'
import {LogoutButton} from '../auth/components/LogoutButton'
import {useAuth} from '../auth/authContext'
import {AvatarImage} from '../auth/UserAvatar'
import {useAvatar} from '../auth/useAvatar'
import {useBusinessOptional} from '../business/businessContext'
import {achievements, bonusOf, conditionText, goalOf, progressOf, progressUnit, frameName, visibleAchievements, type AchievementId} from './achievementModel'
import {useAchievements, notifyAchievements} from './useAchievements'
import {claimAchievementBonus, equipAchievement} from './achievementData'
import {ProfileFrameCard} from './ProfileFrameCard'
import './achievements.css'

export function ProfileIdentity({compact = false}: {compact?: boolean}) {
  const auth = useAuth(), avatar = useAvatar(), business = useBusinessOptional()?.business, {data} = useAchievements(business?.id)
  const title = achievements.find(a => a.id === data?.title)
  return <ProfileFrameCard frame={data?.frame ?? null} compact={compact} avatar={<AvatarImage {...avatar}/>}
    name={auth.profile?.displayName || (auth.session ? 'Tu perfil' : 'Invitado')}
    title={title?.title ?? (auth.session ? 'Socio' : 'Tocá acá para ingresar o crear cuenta')}
    business={business?.name} balance={auth.session && !auth.signingOut && business?.loyaltyEnabled ? data?.balance : undefined}/>
}

const QuickProfileEditor=lazy(async()=>({default:(await import('./QuickProfileEditor')).QuickProfileEditor}))
function ProfileTriggerAvatar() {
  const avatar = useAvatar()
  return <AvatarImage {...avatar}/>
}

export function ProfilePopover({editable=true, avatarOnly=false}:{editable?:boolean; avatarOnly?:boolean}={}) {
  const dialog = useRef<HTMLDialogElement>(null), auth=useAuth(),[open,setOpen]=useState(false)
  const business=useBusinessOptional()?.business
  const close=()=>{dialog.current?.close();setOpen(false)}
  return <>
    <button type="button" className={avatarOnly ? 'header-profile-card header-profile-avatar' : 'header-profile-card'} aria-label="Abrir tarjeta de perfil" aria-haspopup="dialog" onClick={() => {setOpen(true);dialog.current?.showModal()}}>
      {avatarOnly ? <ProfileTriggerAvatar /> : <ProfileIdentity compact />}
    </button>
    <dialog ref={dialog} className="profile-popover" aria-labelledby="profile-popover-title" onClose={e=>{if(!e.currentTarget.open)setOpen(false)}} onClick={e => { if (e.target === e.currentTarget) close() }}>
      <div className="profile-popover-heading">
        <h2 id="profile-popover-title">Tu tarjeta</h2>
        <button type="button" className="button-secondary" aria-label="Cerrar tarjeta de perfil" onClick={close}>Cerrar</button>
      </div>
      {open&&(editable&&auth.session&&!auth.signingOut?<Suspense fallback={<p role="status">Cargando tu tarjeta…</p>}><QuickProfileEditor key={auth.session.user.id} onClose={close}/></Suspense>:<ProfileIdentity />)}
      {open&&!auth.session&&!auth.initializing&&!auth.signingOut&&!auth.logoutError&&<div className="profile-popover-actions">
        <p className="muted" style={{margin:0,flexBasis:'100%'}}>¿Todavía no tenés cuenta? Creá una nueva o ingresá con la que ya tenías para sumar puntos.</p>
        <Link className="button-primary" to={authEntryPath('/register',business?businessPath(business.slug):'/profile')} onClick={close}>Creá una cuenta nueva</Link>
        <Link className="button-secondary" to={authEntryPath('/login',business?businessPath(business.slug):'/profile')} onClick={close}>Ingresar a mi cuenta</Link>
      </div>}
      {open&&(auth.session||auth.signingOut||auth.logoutError)&&<LogoutButton onDone={close}/>}
    </dialog>
  </>
}

export function AchievementCollection({section = 'all'}: {section?: 'all' | 'equipment' | 'catalog'}) {
  const auth = useAuth(), avatar = useAvatar(), business = useBusinessOptional()?.business, state = useAchievements(business?.id)
  const [previewIds, setPreviewIds] = useState<AchievementId[]>([])
  const togglePreview = (id: AchievementId) => setPreviewIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id])
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [status, setStatus] = useState(''), inFlight = useRef(false)
  const [filter, setFilter] = useState<'all' | 'claimable' | 'completed'>('all')
  if (!business) return <p className="muted">Abrí el perfil desde la carta de un comercio para ver sus logros.</p>
  if (state.loading) return <p role="status">Cargando tu colección.</p>
  if (state.error) return <div role="status"><p>{state.error}</p><button type="button" className="button-secondary" onClick={state.reload}>Reintentar logros</button></div>
  const data = state.data
  if (!data) return null

  async function equip(kind: 'title' | 'frame', value: AchievementId | null) {
    if (inFlight.current || !business || !data) return
    const owner = auth.session?.user.id
    inFlight.current = true; setBusy(true); setError(''); setStatus('')
    try {
      await equipAchievement(auth.store.getClient(), business.id, kind === 'title' ? value : data.title, kind === 'frame' ? value : data.frame)
      if (auth.store.getSnapshot().session?.user.id === owner) notifyAchievements()
    } catch (cause) {
      if (auth.store.getSnapshot().session?.user.id === owner) setError(cause instanceof Error ? cause.message : 'No pudimos guardar la selección.')
    } finally { inFlight.current = false; setBusy(false) }
  }

  async function claimBonus(id: AchievementId, points: number) {
    if (inFlight.current || !business || !data) return
    const owner = auth.session?.user.id
    inFlight.current = true; setBusy(true); setError(''); setStatus('')
    try {
      const confirmed = await claimAchievementBonus(auth.store.getClient(), business.id, id)
      if (!confirmed.claimed_bonuses?.includes(id)) throw Error('No pudimos confirmar el bonus. Actualizá tu colección e intentá de nuevo.')
      if (auth.store.getSnapshot().session?.user.id === owner) {
        setStatus(`¡Bonus de +${confirmed.claimed_bonus_points?.[id] ?? points} PTS confirmado en ${business.name}!`)
        notifyAchievements()
      }
    } catch (cause) {
      if (auth.store.getSnapshot().session?.user.id === owner) setError(cause instanceof Error ? cause.message : 'No pudimos acreditar los puntos.')
    } finally { inFlight.current = false; setBusy(false) }
  }

  const realUnlocked = data.real_unlocked ?? []
  const claimed = data.claimed_bonuses ?? []
  const claimableIds = data.enabled && (data.claims_enabled ?? true) ? realUnlocked.filter(id => !claimed.includes(id) && bonusOf(id, data.settings) > 0) : []
  const completedIds = new Set([...realUnlocked, ...claimed])
  const catalog = visibleAchievements(data).filter(a => filter === 'all' || (filter === 'claimable' ? claimableIds.includes(a.id) : completedIds.has(a.id)))

  return (
    <section className="achievement-collection" aria-labelledby="collection-title" aria-busy={busy}>
      <div>
        <span className="eyebrow">TU HISTORIA EN {business.name}</span>
        <h2 id="collection-title">{section === 'equipment' ? 'Equipá tu tarjeta' : 'Tus logros'}</h2>
        <p className="muted">{section === 'equipment' ? 'Elegí el título y el marco que querés mostrar en este comercio.' : 'Títulos, marcos exclusivos y puntos bonus por tus visitas confirmadas.'}</p>
        <button type="button" className="button-secondary achievement-refresh" disabled={busy} onClick={state.reload}>Actualizar logros</button>
      </div>
      {data.admin_preview && (
        <p className="achievement-notice">Vista previa de personalización para administradores: podés previsualizar títulos y marcos de tu comercio. Los puntos bonus solo se acreditan con compras reales confirmadas.</p>
      )}
      {!data.enabled && !data.admin_preview && (
        <p className="achievement-notice">El comercio todavía no activá sus logros. Podés conocer los diseños; las recompensas están bloqueadas.</p>
      )}
      {status && <p role="status" className="rewards-status-message">{status}</p>}
      {section !== 'equipment' && <>
      <div className="achievement-filters" role="group" aria-label="Filtrar logros">
        <button type="button" className="button-secondary" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Todos</button>
        <button type="button" className="button-secondary" aria-pressed={filter === 'claimable'} onClick={() => setFilter('claimable')}>Reclamables ({claimableIds.length})</button>
        <button type="button" className="button-secondary" aria-pressed={filter === 'completed'} onClick={() => setFilter('completed')}>Obtenidos</button>
      </div>
      <div className="achievement-cards">
        {catalog.map(achievement => {
          const unlocked = (data.enabled || data.admin_preview) && data.unlocked.includes(achievement.id)
          const genuinelyUnlocked = data.enabled && realUnlocked.includes(achievement.id)
          const claimable = genuinelyUnlocked && (data.claims_enabled ?? true)
          const alreadyClaimed = claimed.includes(achievement.id)
          const bonus = alreadyClaimed ? data.claimed_bonus_points?.[achievement.id] ?? bonusOf(achievement.id, data.settings) : bonusOf(achievement.id, data.settings)
          const progress = progressOf(achievement.id, data)
          const goal = goalOf(achievement.id, data.settings)
          const canEquipFrame = data.frame_unlocked?.includes(achievement.id) === true
          const frame = achievement.frame ?? (canEquipFrame ? frameName(achievement.id) : null)
          const isAdminPreview = data.admin_preview && !genuinelyUnlocked && !alreadyClaimed
          const previewOpen = previewIds.includes(achievement.id)
          const showInlinePreview = achievement.metric === 'ranking' || previewOpen
          return (
            <article key={achievement.id} className={`achievement-card reward-frame-${frame ? achievement.id : "default"} ${unlocked ? "achievement-card-ready" : "achievement-card-locked"}`}>
              <div className="achievement-card-top">
                <span className="achievement-sigil" aria-hidden="true"><Icon name={achievement.icon} /></span>
                <h3>{achievement.name}</h3>
                {isAdminPreview && achievement.metric !== 'ranking' ? (
                  <button type="button" className="achievement-state achievement-preview-toggle" aria-expanded={previewOpen} onClick={() => togglePreview(achievement.id)}>
                    {previewOpen ? 'OCULTAR VISTA' : 'VISTA PREVIA'}
                  </button>
                ) : (
                  <span className="achievement-state">
                  {alreadyClaimed ? 'COMPLETADO' : data.admin_preview && !genuinelyUnlocked ? 'VISTA PREVIA' : claimable && bonus > 0 ? 'RECLAMABLE' : unlocked ? 'COMPLETADO' : 'BLOQUEADO'}
                </span>
                )}
              </div>
              <p className="achievement-description">{achievement.description}</p>
              {showInlinePreview && (
                <div className="achievement-inline-preview" aria-label={`Vista previa de ${achievement.name}`}>
                  <ProfileFrameCard compact frame={frame ? achievement.id : null} avatar={<AvatarImage {...avatar} />} name={auth.profile?.displayName || 'Tu perfil'} title={achievement.title} />
                </div>
              )}
              {bonus > 0 && (
                <div className="achievement-bonus-row">
                  {(!claimable || alreadyClaimed) && <PointsBadge>+{bonus} PTS</PointsBadge>}
                  {alreadyClaimed ? (
                    <span className="muted">Bonus acreditado V</span>
                  ) : claimable ? (
                    <button type="button" className="button-primary achievement-claim-button" disabled={busy} onClick={() => void claimBonus(achievement.id, bonus)}>
                      Reclamar <PointsBadge>+{bonus} PTS</PointsBadge>
                    </button>
                  ) : genuinelyUnlocked ? (
                    <span className="muted">Acreditación de puntos pausada</span>
                  ) : (
                    <span className="muted">Se desbloquea al completar el logro</span>
                  )}
                </div>
              )}
              {bonus === 0 && !alreadyClaimed && <p className="muted">{frame ? 'Marco + título' : 'Título'} · Sin puntos bonus</p>}
              <div className="achievement-reward-row"><strong className="achievement-reward-title">{achievement.title}</strong>
              {frame && <p className="achievement-frame-preview"><span aria-hidden="true" className="achievement-frame-swatch"/> Marco {frame}</p>}</div>
              <p className="achievement-condition">{conditionText(achievement.id, data.settings)}</p>
              <div className="achievement-progress-row"><progress max={goal} value={Math.min(progress, goal)} aria-label={`Progreso de ${achievement.name}`} />
              <span className="muted">{Math.min(progress, goal)} / {goal} {progressUnit(achievement.id)}</span></div>
              <div className="achievement-equip-actions">
                <button type="button" className="button-secondary" disabled={busy || !unlocked} aria-pressed={data.title === achievement.id} onClick={() => void equip('title', achievement.id)}>
                  {data.title === achievement.id ? 'Título equipado' : 'Usar título'}
                </button>
                {frame && <button type="button" className="button-secondary" disabled={busy || !canEquipFrame} aria-pressed={data.frame === achievement.id} onClick={() => void equip('frame', achievement.id)}>
                  {data.frame === achievement.id ? 'Marco equipado' : 'Usar marco'}
                </button>}
              </div>
            </article>
          )
        })}
        {catalog.length === 0 && <p className="achievement-filter-empty muted">{filter === 'claimable' ? 'No tenés bonos pendientes de reclamo.' : 'Todavía no hay logros en esta sección.'}</p>}
      </div>
      </>}
      {section !== 'catalog' && <><fieldset className="achievement-equipment-picker" disabled={busy}>
        <legend>Personalizá tu tarjeta</legend>
        <label>Título
          <select value={data.title ?? ''} onChange={e => void equip('title', (e.target.value || null) as AchievementId | null)}>
            <option value="">Sin título</option>
            {achievements.filter(a => data.unlocked.includes(a.id)).map(a => <option key={a.id} value={a.id}>{a.title}</option>)}
          </select>
        </label>
        <label>Marco
          <select value={data.frame ?? ''} onChange={e => void equip('frame', (e.target.value || null) as AchievementId | null)}>
            <option value="">Marco clásico</option>
            {data.frame_unlocked?.map(id => <option key={id} value={id}>{frameName(id)}</option>)}
          </select>
        </label>
      </fieldset>
      <div className="achievement-reset">
        <button type="button" className="button-secondary" disabled={busy || !data.title} onClick={() => void equip('title', null)}>Sin título</button>
        <button type="button" className="button-secondary" disabled={busy || !data.frame} onClick={() => void equip('frame', null)}>Marco clásico</button>
      </div>
      </>}
      {error && <p role="alert">{error}</p>}
      <p className="muted">Cuenta como máximo una visita por día local con un consumo registrado y no anulado. El comercio confirma tus consumos.</p>
    </section>
  )
}
