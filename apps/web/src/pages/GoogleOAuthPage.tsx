import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../features/auth/authContext'
import { mfaLoginDestination, normalLoginDestination } from '../features/auth/authNavigation'
import { AuthStatus } from '../features/auth/components/AuthStatus'
import { beginGoogleSignIn, finishGoogleSignIn, googleStartPath } from '../features/auth/googleOAuth'
import { needsMfa } from '../features/auth/sessionStore'
import { googleAuthEnabled } from '../lib/env'

export function GoogleOAuthPage() {
  const auth = useAuth()
  const started = useRef(false)
  const [failure, setFailure] = useState(false)
  const [result, setResult] = useState<Awaited<ReturnType<typeof finishGoogleSignIn>> | null>(null)

  useEffect(() => {
    if (auth.initializing || started.current) return
    started.current = true
    const url = new URL(window.location.href)
    window.history.replaceState(window.history.state, '', url.pathname)
    async function run() {
      const current = auth.store.getSnapshot()
      if (!googleAuthEnabled || current.session || current.unavailable || current.signingOut || current.logoutError) {
        throw new Error('Ingreso con Google no disponible.')
      }
      const client = auth.store.getClient()
      if (url.pathname === googleStartPath) await beginGoogleSignIn(client)
      else setResult(await finishGoogleSignIn(client, url))
    }
    void run().catch(() => setFailure(true))
  }, [auth.initializing, auth.store])

  useEffect(() => {
    if (!result || auth.signingOut || auth.session?.user.id !== result.userId) return
    if (auth.profileStatus !== 'ready' && auth.profileStatus !== 'error') return
    const destination = auth.assurance && auth.profile
      ? normalLoginDestination(auth.profile.displayName, result.returnTo)
      : '/profile'
    window.location.replace(needsMfa(auth.assurance) ? mfaLoginDestination(destination) : destination)
  }, [auth.assurance, auth.profile, auth.profileStatus, auth.session, auth.signingOut, result])

  return <main className="auth-panel auth-google-page">
    {failure ? <>
      <h1>Ingresá a tu cuenta</h1>
      <AuthStatus error message="No pudimos completar el ingreso con Google. Volvé a intentarlo desde el ingreso." />
      <a className="button-primary" href="/login">Volver al ingreso</a>
    </> : <AuthStatus message="Preparando tu sesión con Google." />}
  </main>
}
