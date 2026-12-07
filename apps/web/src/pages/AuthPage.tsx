import { useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/authContext'
import { authMessage, isExistingSignup, readProfile, requestRecovery, resendSignupConfirmation, signUp } from '../features/auth/authData'
import { mfaLoginDestination, normalLoginDestination, rememberSignupDestination } from '../features/auth/authNavigation'
import { needsMfa } from '../features/auth/sessionStore'
import { AuthStatus } from '../features/auth/components/AuthStatus'
import { GoogleSignInButton } from '../features/auth/components/GoogleSignInButton'
import { googleStartPath, prepareGoogleSignIn } from '../features/auth/googleOAuth'
import {Turnstile} from '../features/auth/components/Turnstile'
import {googleAuthEnabled, turnstileSiteKey} from '../lib/env'
import {platformBrand} from '../config/platform'

type Mode = 'login' | 'register' | 'forgot'
export function AuthPage({ mode }: { mode: Mode }) {
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success'>('idle')
  const [error, setError] = useState('')
  const [needsConfirmation, setNeedsConfirmation] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendMessage, setResendMessage] = useState('')
  const [resendError, setResendError] = useState(false)
  const [captchaToken,setCaptchaToken]=useState('')
  const [captchaAttempt,setCaptchaAttempt]=useState(0)
  const [startingGoogle, setStartingGoogle] = useState(false)
  const busy = useRef(false)
  const title = mode === 'login' ? 'Ingresá a tu cuenta' : mode === 'register' ? 'Creá tu cuenta' : 'Recuperá tu cuenta'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current || auth.logoutError || auth.signingOut || (turnstileSiteKey && !captchaToken)) return
    if (mode === 'register' && password !== confirmation) { setError('Las contraseñas no coinciden.'); return }
    busy.current = true; setStatus('submitting'); setError(''); setNeedsConfirmation(false); setResendMessage('')
    try {
      const client = auth.store.getClient()
      if (mode === 'register') {
        rememberSignupDestination(location.state?.returnTo)
        const result = await signUp(client, email, password, undefined, captchaToken||undefined)
        if (result.error && !isExistingSignup(result.error)) throw result.error
        setPassword(''); setConfirmation(''); setStatus('success')
        if (result.data?.session) navigate('/profile', { replace: true })
      } else if (mode === 'forgot') {
        const result = await requestRecovery(client, email, undefined, captchaToken||undefined)
        if (result.error) throw result.error
        setStatus('success')
      } else {
        const result = await client.auth.signInWithPassword({ email: email.trim(), password, ...(captchaToken ? {options:{captchaToken}} : {}) })
        if (result.error) throw result.error
        setPassword('')
        const userId = result.data.user.id
        const [level, profile] = await Promise.all([
          client.auth.mfa.getAuthenticatorAssuranceLevel(),
          readProfile(client, userId).catch(() => null),
        ])
        const current = auth.store.getSnapshot()
        if (current.session?.user.id !== userId || current.signingOut) return
        const destination = profile ? normalLoginDestination(profile.displayName, location.state?.returnTo) : '/profile'
        navigate(level.error ? '/profile' : needsMfa(level.data) ? mfaLoginDestination(destination) : destination, { replace: true })
        setStatus('success')
      }
    } catch (failure) {
      setError(authMessage(failure)); setStatus('idle')
      setNeedsConfirmation(mode === 'login' && !!failure && typeof failure === 'object' && 'code' in failure && failure.code === 'email_not_confirmed')
    } finally { busy.current = false; setCaptchaToken(''); setCaptchaAttempt(v=>v+1) }
  }
  function startGoogle() {
    if (busy.current || auth.session || auth.signingOut || auth.logoutError) return
    busy.current = true
    setStartingGoogle(true)
    setError('')
    try {
      prepareGoogleSignIn(location.state?.returnTo)
      window.location.assign(googleStartPath)
    } catch {
      busy.current = false
      setStartingGoogle(false)
      setError('No pudimos iniciar el ingreso con Google. Volvé a intentarlo.')
    }
  }
  async function resendConfirmation() {
    if (!email.trim() || busy.current || auth.signingOut || auth.logoutError || auth.session || (turnstileSiteKey&&!captchaToken)) return
    busy.current = true; setResending(true); setResendMessage(''); setResendError(false)
    try {
      const result = await resendSignupConfirmation(auth.store.getClient(), email, undefined, captchaToken||undefined)
      if (result.error) throw result.error
      setResendMessage('Si corresponde, recibirás un nuevo enlace. Revisá también el correo no deseado.')
    } catch (failure) {
      setResendError(true); setResendMessage(authMessage(failure))
    } finally { busy.current = false; setResending(false); setCaptchaToken(''); setCaptchaAttempt(v=>v+1) }
  }
  if (auth.initializing) return <AuthStatus message="Preparando tu sesión…" />
  return <section className="auth-panel" aria-labelledby="auth-title">
    <span className="eyebrow">{platformBrand.name} · TU CUENTA</span><h1 id="auth-title">{title}</h1>
    <p className="muted">{mode === 'login' ? 'Ingresá para continuar con tu cuenta. La carta siempre está abierta.' : mode === 'register' ? 'Creá tu cuenta y confirmá tu email para comenzar.' : 'Te enviaremos un enlace para elegir una nueva contraseña.'}</p>
    {auth.logoutError && <><AuthStatus error message="Tu perfil se ocultó, pero no pudimos terminar de cerrar la sesión. No está confirmado el cierre; reintentá antes de cambiar de cuenta." /><button className="button-secondary" type="button" onClick={() => { void auth.store.signOut().catch(() => {}) }}>Reintentar cierre de sesión</button></>}
    {auth.unavailable ? <AuthStatus error message="La conexión de cuentas no está disponible. Recargá e intentá de nuevo." />
      : auth.session && mode !== 'forgot' ? <><AuthStatus message="Ya tenés una sesión iniciada." /><Link className="button-primary" to="/profile">Ir a mi perfil</Link></>
      : status === 'success' ? <><AuthStatus message={mode === 'register' ? 'Si corresponde, recibirás un correo para confirmar tu cuenta. Revisá tu bandeja antes de ingresar.' : 'Si esa cuenta existe, recibirás un enlace. Revisá tu bandeja y el correo no deseado.'} /><Link className="text-link" to="/login">Volver al ingreso</Link></>
      : <form className="auth-form" onSubmit={submit} aria-busy={status === 'submitting'}>
        <label htmlFor={`email-${mode}`}>Email</label><input id={`email-${mode}`} type="email" name="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} required value={email} onChange={e => setEmail(e.target.value)} maxLength={254} />
        {mode !== 'forgot' && <><label htmlFor={`password-${mode}`}>Contraseña</label><input id={`password-${mode}`} type="password" name="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} required minLength={mode === 'register' ? 8 : undefined} value={password} onChange={e => setPassword(e.target.value)} />{mode === 'register' && <><small className="muted">Al menos 8 caracteres. Podés usar tu gestor de contraseñas.</small><label htmlFor="password-confirmation">Repetí la contraseña</label><input id="password-confirmation" type="password" name="password-confirmation" autoComplete="new-password" required minLength={8} value={confirmation} onChange={e => setConfirmation(e.target.value)} /></>}</>}
        {turnstileSiteKey&&<Turnstile key={mode+captchaAttempt} siteKey={turnstileSiteKey} onToken={setCaptchaToken}/>}
        {error && <AuthStatus error message={error} />}
        <button className="button-primary" type="submit" disabled={status === 'submitting' || startingGoogle || auth.logoutError || auth.signingOut || (!!turnstileSiteKey&&!captchaToken)}>{status === 'submitting' ? 'Un momento…' : mode === 'login' ? 'Ingresar' : mode === 'register' ? 'Crear cuenta' : 'Enviar enlace'}</button>
      </form>}
    {googleAuthEnabled && mode !== 'forgot' && !auth.session && !auth.unavailable && status !== 'success' &&
      <GoogleSignInButton
        disabled={startingGoogle || status === 'submitting' || resending || auth.signingOut || auth.logoutError}
        starting={startingGoogle}
        onClick={startGoogle}
      />}
    {!auth.session && !auth.unavailable && (needsConfirmation || (mode === 'register' && status === 'success')) && <>
      {turnstileSiteKey&&status==='success'&&<Turnstile key={'resend'+captchaAttempt} siteKey={turnstileSiteKey} onToken={setCaptchaToken}/>}
      <button type="button" className="button-secondary" disabled={resending || startingGoogle || status === 'submitting' || !email.trim() || (!!turnstileSiteKey&&!captchaToken)} onClick={() => { void resendConfirmation() }}>{resending ? 'Enviando…' : 'Reenviar correo de confirmación'}</button>
      {resendMessage && <AuthStatus error={resendError} message={resendMessage} />}
    </>}
    {mode === 'login' && (
      <div className="auth-signup-callout">
        <span>¿Todavía no tenés una cuenta?</span>
        <Link className="button-secondary" to="/register" state={location.state}>Creá una cuenta nueva</Link>
      </div>
    )}
    <div className="auth-links">{mode === 'login' ? <Link to="/auth/forgot-password">Olvidé mi contraseña</Link> : <Link to="/login" state={location.state}>Ya tengo cuenta · Ingresar</Link>}<Link to="/">Ver comercios</Link></div>
    <p className="context-note">Una sola cuenta para tus comercios. Revisá tu bandeja para confirmar tu email. <Link className="text-link" to="/terms">Cómo usamos tus datos y cómo funcionan los puntos.</Link></p>
  </section>
}
