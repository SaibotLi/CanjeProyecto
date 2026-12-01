import { Link } from 'react-router-dom'
import { useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../features/auth/authContext'
import { authMessage, displayNameMaxLength, updateDisplayName } from '../features/auth/authData'
import { needsMfa } from '../features/auth/sessionStore'
import { AuthStatus } from '../features/auth/components/AuthStatus'
import { useAuthority } from '../features/authority/authorityContext'
import {useBusinessOptional} from '../features/business/businessContext'
import {businessPath} from '../features/business/businessRoutes'
import { AchievementCollection, ProfileIdentity } from '../features/achievements/ProfileRewards'
import type {AchievementId} from '../features/achievements/achievementModel'
import { AvatarEditor } from '../features/auth/AvatarEditor'
import { RankingPrivacyForm } from '../features/ranking/RankingPrivacyForm'

export function ProfilePage() {
  const auth = useAuth()
  const business = useBusinessOptional()?.business
  if (!auth.session) return null
  return <ProfileWorkspace key={`${auth.session.user.id}:${business?.id ?? 'global'}`} />
}
function ProfileWorkspace() {
  const auth = useAuth()
  const authority = useAuthority()
  const context=useBusinessOptional(),business=context?.business
  const [view, setView] = useState<'card' | 'achievements' | 'account'>(business?.loyaltyEnabled ? 'card' : 'account')
  const [preview,setPreview]=useState<AchievementId|null>(null)
  const [accountVisited, setAccountVisited] = useState(!business?.loyaltyEnabled)
  if (!auth.session) return null
  return <section className="auth-panel profile-panel"><span className="eyebrow">{business?`TU CUENTA · ${business.name}`:'TU CUENTA'}</span><h1>Mi perfil</h1>
    {business?.loyaltyEnabled && <><div className="profile-section-tabs" role="group" aria-label="Secciones del perfil">
      <button type="button" aria-pressed={view === 'card'} onClick={() => setView('card')}>Mi tarjeta</button>
      <button type="button" aria-pressed={view === 'achievements'} onClick={() => setView('achievements')}>Logros</button>
      <button type="button" aria-pressed={view === 'account'} onClick={() => {setAccountVisited(true);setView('account')}}>Cuenta</button>
    </div>
    <div className="profile-view" hidden={view === 'account'}>
      {view === 'card' && <><ProfileIdentity preview={preview}/><Link className="button-primary" to={businessPath(business.slug,'points')}>Ver mis puntos y mi QR</Link></>}
      <AchievementCollection section={view === 'achievements' ? 'catalog' : 'equipment'} preview={preview} onPreview={setPreview}/>
    </div></>}
    {(!business?.loyaltyEnabled || accountVisited) && <div className="profile-view" hidden={!!business?.loyaltyEnabled && view !== 'account'}>
    <p className="auth-email">{auth.session.user.email}</p>
    <AvatarEditor key={auth.session.user.id} />
    {auth.profileStatus === 'loading' && <AuthStatus message="Cargando tu perfil…" />}
    {auth.profileStatus === 'error' && <><AuthStatus error message="No pudimos cargar tu perfil." /><button type="button" className="button-secondary" onClick={() => { void auth.store.reload() }}>Reintentar</button></>}
    {auth.profile && auth.profile.id === auth.session.user.id && <><ProfileForm key={auth.profile.id} displayName={auth.profile.displayName ?? ''} /><RankingPrivacyForm key={`ranking-privacy:${auth.profile.id}`} /></>}
    <div className="auth-security"><h2>Seguridad de tu cuenta</h2><p className="muted">{needsMfa(auth.assurance) ? 'Verificá tu segundo factor para completar esta sesión.' : auth.assurance?.currentLevel === 'aal2' ? 'Segundo factor verificado en esta sesión.' : 'Podés activar un segundo factor con una app de autenticación.'}</p><Link className="text-link" to="/auth/mfa">{needsMfa(auth.assurance) ? 'Verificar segundo factor' : 'Configurar segundo factor'}</Link></div>
    <LogoutButton />
    {business?.loyaltyEnabled&&<Link className="button-secondary" to={businessPath(business.slug,'points')}>Ver mis puntos y mi código</Link>}
    {business?.loyaltyEnabled&&authority.status === 'ready' && !authority.checking && authority.data?.operatorTenant?.id===business.id && <Link className="button-primary" to={businessPath(business.slug,'operar')}>Acreditar consumos</Link>}
    {business&&authority.status === 'ready' && !authority.checking && authority.data?.tenant?.id===business.id && <Link className="button-secondary" to={businessPath(business.slug,'admin')}>Administrar mi carta</Link>}
    {!business&&authority.status==='ready'&&authority.data&&<section className="profile-businesses"><h2>Mis comercios</h2><div className="profile-business-list">{authority.data.operatorBusinesses.map(b=><article className="profile-business" key={b.id}><strong>{b.name} · {b.role==='admin'?'Administración':'Staff'}</strong><div className="profile-business-actions"><Link className="button-secondary" to={businessPath(b.slug)}>Ver carta</Link>{b.role==='admin'&&<Link className="button-secondary" to={businessPath(b.slug,'operar')}>Operar</Link>}<Link className="button-primary" to={businessPath(b.slug,b.role==='admin'?'admin':'operar')}>Abrir panel</Link></div></article>)}</div>{!authority.data.operatorBusinesses.length&&<p className="muted">No administrás comercios. Podés abrir una carta desde Inicio o con su QR.</p>}</section>}
    {authority.status === 'ready' && !authority.checking && authority.data?.platform.isAdmin && <Link className="button-secondary" to="/platform">Platform · Vista de negocios</Link>}
    <p className="context-note">Tu identidad es única. Los permisos y la actividad se mantienen separados en cada comercio. <Link className="text-link" to="/terms">Información de tu cuenta y tus puntos.</Link></p>
    </div>}
  </section>
}
function ProfileForm({ displayName }: { displayName: string }) {
  const { store, session } = useAuth()
  const [name, setName] = useState(displayName)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState(false)
  const submitting = useRef(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session || submitting.current) return
    submitting.current = true; setBusy(true); setMessage('')
    try {
      await updateDisplayName(store.getClient(), session.user.id, name)
      if (store.getSnapshot().session?.user.id !== session.user.id) return
      setError(false); setMessage('Nombre guardado.'); await store.reload()
    } catch { setError(true); setMessage('No pudimos guardar tu nombre. Intentá de nuevo.') }
    finally { submitting.current = false; setBusy(false) }
  }
  return <form className="auth-form" onSubmit={submit} aria-busy={busy}><label htmlFor="display-name">Cómo te llamamos</label><input id="display-name" name="display-name" autoComplete="nickname" maxLength={displayNameMaxLength} value={name} onChange={e => setName(e.target.value)} /><small className="muted">Tu nombre visible o apodo. Opcional, hasta {displayNameMaxLength} caracteres.</small>{message && <AuthStatus error={error} message={message} />}<button className="button-primary" type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar nombre'}</button></form>
}
function LogoutButton() {
  const { store } = useAuth()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function logout() {
    if (busy) return
    setBusy(true)
    try { await store.signOut() } catch (failure) { setError(authMessage(failure)); setBusy(false) }
  }
  return <div className="auth-logout">{error && <AuthStatus error message={error} />}<button className="button-secondary" type="button" disabled={busy} onClick={() => { void logout() }}>{busy ? 'Cerrando…' : 'Cerrar sesión en este navegador'}</button></div>
}
