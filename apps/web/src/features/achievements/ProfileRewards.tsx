import {useRef, useState} from 'react'
import {Link} from 'react-router-dom'
import {PointsBadge} from '../../components/PointsBadge'
import {useAuth} from '../auth/authContext'
import {AvatarImage} from '../auth/UserAvatar'
import {useAvatar} from '../auth/useAvatar'
import {useBusinessOptional} from '../business/businessContext'
import {businessPath} from '../business/businessRoutes'
import {achievements, bonusOf, conditionText, goalOf, progressOf, progressUnit, frameName, visibleAchievements, type AchievementId} from './achievementModel'
import {useAchievements, notifyAchievements} from './useAchievements'
import {claimAchievementBonus, equipAchievement} from './achievementData'
import {ProfileFrameCard} from './ProfileFrameCard'
import './achievements.css'

export function ProfileIdentity({compact = false}: {compact?: boolean}) {
  const auth = useAuth(), avatar = useAvatar(), business = useBusinessOptional()?.business, {data} = useAchievements(business?.id)
  const title = achievements.find(a => a.id === data?.title)
  return <ProfileFrameCard frame={data?.frame ?? null} compact={compact} avatar={<AvatarImage {...avatar}/>}
    name={auth.profile?.displayName || (auth.session ? 'Tu perfil' : 'Ingresar')}
    title={title?.title ?? (compact ? (auth.session ? 'Ver mi perfil' : 'Cre� tu cuenta') : 'Tu historia empieza ac�')}
    business={business?.name} balance={auth.session && !auth.signingOut && business?.loyaltyEnabled ? data?.balance : undefined} badge={title ? `${title.icon} ${title.name}` : undefined}/>
}

export function ProfilePopover() {
  const auth = useAuth(), business = useBusinessOptional()?.business, dialog = useRef<HTMLDialogElement>(null)
  const profilePath = business ? businessPath(business.slug, 'profile') : '/profile'
  return <>
    <button type="button" className="header-profile-card" aria-label="Abrir tarjeta de perfil" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <ProfileIdentity compact />
    </button>
    <dialog ref={dialog} className="profile-popover" aria-labelledby="profile-popover-title" onClick={e => { if (e.target === e.currentTarget) dialog.current?.close() }}>
      <div className="profile-popover-heading">
        <h2 id="profile-popover-title">Tu espacio</h2>
        <button type="button" className="button-secondary" aria-label="Cerrar tarjeta de perfil" onClick={() => dialog.current?.close()}>Cerrar</button>
      </div>
      <ProfileIdentity />
      {auth.session ? (
        <Link to={profilePath} className="button-primary" onClick={() => dialog.current?.close()}>Personalizar perfil y ver logros</Link>
      ) : (
        <>
          <p>Cre� tu cuenta para elegir tu foto y comenzar tu historia.</p>
          <div className="profile-popover-actions">
            <Link className="button-primary" to="/login" state={{returnTo: profilePath}} onClick={() => dialog.current?.close()}>Ingresar</Link>
            <Link className="button-secondary" to="/register" state={{returnTo: profilePath}} onClick={() => dialog.current?.close()}>Crear cuenta</Link>
          </div>
        </>
      )}
    </dialog>
  </>
}

export function AchievementCollection({section = 'all'}: {section?: 'all' | 'equipment' | 'catalog'}) {
  const auth = useAuth(), business = useBusinessOptional()?.business, state = useAchievements(business?.id)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [status, setStatus] = useState(''), inFlight = useRef(false)
  const [filter, setFilter] = useState<'all' | 'claimable' | 'completed'>('all')
  if (!business) return <p className="muted">Abr� el perfil desde la carta de un comercio para ver sus logros.</p>
  if (state.loading) return <p role="status">Cargando tu colecci�n.</p>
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
      if (auth.store.getSnapshot().session?.user.id === owner) setError(cause instanceof Error ? cause.message : 'No pudimos guardar la selecci�n.')
    } finally { inFlight.current = false; setBusy(false) }
  }

  async function claimBonus(id: AchievementId, points: number) {
    if (inFlight.current || !business || !data) return
    const owner = auth.session?.user.id
    inFlight.current = true; setBusy(true); setError(''); setStatus('')
    try {
      const confirmed = await claimAchievementBonus(auth.store.getClient(), business.id, id)
      if (!confirmed.claimed_bonuses?.includes(id)) throw Error('No pudimos confirmar el bonus. Actualiz� tu colecci�n e intent� de nuevo.')
      if (auth.store.getSnapshot().session?.user.id === owner) {
        setStatus(`�Bonus de +${confirmed.claimed_bonus_points?.[id] ?? points} PTS confirmado en ${business.name}!`)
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
        <h2 id="collection-title">{section === 'equipment' ? 'Equip� tu tarjeta' : 'Tus logros'}</h2>
        <p className="muted">{section === 'equipment' ? 'Eleg� el t�tulo y el marco que quer�s mostrar en este comercio.' : 'T�tulos, marcos exclusivos y puntos bonus por tus visitas confirmadas.'}</p>
        <button type="button" className="button-secondary achievement-refresh" disabled={busy} onClick={state.reload}>Actualizar logros</button>
      </div>
      {data.admin_preview && (
        <p className="achievement-notice">Vista previa de personalizaci�n para administradores: pod�s previsualizar t�tulos y marcos de tu comercio. Los puntos bonus solo se acreditan con compras reales confirmadas.</p>
      )}
      {!data.enabled && !data.admin_preview && (
        <p className="achievement-notice">El comercio todav�a no activ� sus logros. Pod�s conocer los dise�os; las recompensas est�n bloqueadas.</p>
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
          return (
            <article key={achievement.id} className={`achievement-card reward-frame-${frame ? achievement.id : "default"} ${unlocked ? "achievement-card-ready" : "achievement-card-locked"}`}>
              <div className="achievement-card-top">
                <span className="achievement-sigil" aria-hidden="true">{achievement.icon}</span>
                <h3>{achievement.name}</h3>
                <span className="achievement-state">
                  {alreadyClaimed ? 'COMPLETADO' : data.admin_preview && !genuinelyUnlocked ? 'VISTA PREVIA' : claimable && bonus > 0 ? 'RECLAMABLE' : unlocked ? 'COMPLETADO' : 'BLOQUEADO'}
                </span>
              </div>
              <p className="achievement-description">{achievement.description}</p>
              {achievement.metric === 'ranking' && <ProfileFrameCard compact frame={achievement.id} avatar={<AvatarImage src={null} onError={() => {}} />} name="Tu perfil" title={achievement.title} />}
              {bonus > 0 && (
                <div className="achievement-bonus-row">
                  <PointsBadge>+{bonus} PTS</PointsBadge>
                  {alreadyClaimed ? (
                    <span className="muted">Bonus acreditado V</span>
                  ) : claimable ? (
                    <button type="button" className="button-primary" disabled={busy} onClick={() => void claimBonus(achievement.id, bonus)}>
                      Reclamar +{bonus} PTS
                    </button>
                  ) : genuinelyUnlocked ? (
                    <span className="muted">Acreditaci�n de puntos pausada</span>
                  ) : (
                    <span className="muted">Se desbloquea al completar el logro</span>
                  )}
                </div>
              )}
              {bonus === 0 && !alreadyClaimed && <p className="muted">{frame ? 'Marco + t�tulo' : 'T�tulo'} � Sin puntos bonus</p>}
              <div className="achievement-reward-row"><strong className="achievement-reward-title">{achievement.title}</strong>
              {frame && <p className="achievement-frame-preview"><span aria-hidden="true" className="achievement-frame-swatch"/> Marco {frame}</p>}</div>
              <p className="achievement-condition">{conditionText(achievement.id, data.settings)}</p>
              <div className="achievement-progress-row"><progress max={goal} value={Math.min(progress, goal)} aria-label={`Progreso de ${achievement.name}`} />
              <span className="muted">{Math.min(progress, goal)} / {goal} {progressUnit(achievement.id)}</span></div>
              <div className="achievement-equip-actions">
                <button type="button" className="button-secondary" disabled={busy || !unlocked} aria-pressed={data.title === achievement.id} onClick={() => void equip('title', achievement.id)}>
                  {data.title === achievement.id ? 'T�tulo equipado' : 'Usar t�tulo'}
                </button>
                {frame && <button type="button" className="button-secondary" disabled={busy || !canEquipFrame} aria-pressed={data.frame === achievement.id} onClick={() => void equip('frame', achievement.id)}>
                  {data.frame === achievement.id ? 'Marco equipado' : 'Usar marco'}
                </button>}
              </div>
            </article>
          )
        })}
        {catalog.length === 0 && <p className="achievement-filter-empty muted">{filter === 'claimable' ? 'No ten�s bonos pendientes de reclamo.' : 'Todav�a no hay logros en esta secci�n.'}</p>}
      </div>
      </>}
      {section !== 'catalog' && <><fieldset className="achievement-equipment-picker" disabled={busy}>
        <legend>Personaliz� tu tarjeta</legend>
        <label>T�tulo
          <select value={data.title ?? ''} onChange={e => void equip('title', (e.target.value || null) as AchievementId | null)}>
            <option value="">Sin t�tulo</option>
            {achievements.filter(a => data.unlocked.includes(a.id)).map(a => <option key={a.id} value={a.id}>{a.title}</option>)}
          </select>
        </label>
        <label>Marco
          <select value={data.frame ?? ''} onChange={e => void equip('frame', (e.target.value || null) as AchievementId | null)}>
            <option value="">Marco cl�sico</option>
            {data.frame_unlocked?.map(id => <option key={id} value={id}>{frameName(id)}</option>)}
          </select>
        </label>
      </fieldset>
      <div className="achievement-reset">
        <button type="button" className="button-secondary" disabled={busy || !data.title} onClick={() => void equip('title', null)}>Sin t�tulo</button>
        <button type="button" className="button-secondary" disabled={busy || !data.frame} onClick={() => void equip('frame', null)}>Marco cl�sico</button>
      </div>
      </>}
      {error && <p role="alert">{error}</p>}
      <p className="muted">Cuenta como m�ximo una visita por d�a local con un consumo registrado y no anulado. El comercio confirma tus consumos.</p>
    </section>
  )
}
