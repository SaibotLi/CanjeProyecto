import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../features/auth/authContext'
import { authBusinessMenu, authEntryPath, mfaLoginDestination, normalLoginDestination } from '../features/auth/authNavigation'
import { AuthStatus } from '../features/auth/components/AuthStatus'
import { beginGoogleSignIn, finishGoogleSignIn, googleStartPath } from '../features/auth/googleOAuth'
import { needsMfa } from '../features/auth/sessionStore'
import { googleAuthEnabled } from '../lib/env'

export function GoogleOAuthPage() {
  const auth = useAuth()
  const started = useRef(false)
  const [failure, setFailure] = useState(false)
  const [returnTo, setReturnTo] = useState<string | null>(null)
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
      if (url.pathname === googleStartPath) await beginGoogleSignIn(client, setReturnTo)
      else setResult(await finishGoogleSignIn(client, url, setReturnTo))
    }
    void run().catch(() => setFailure(true))
  }, [auth.initializing, auth.store])

  useEffect(() => {
    if (!result || auth.signingOut || auth.session?.user.id !== result.userId) return
    if (auth.profileStatus !== 'ready' && auth.profileStatus !== 'error') return
    const destination = auth.assurance
      ? normalLoginDestination(auth.profile?.displayName, result.returnTo)
      : '/profile'
    if (needsMfa(auth.assurance)) window.location.replace(mfaLoginDestination(destination))
    else if (authBusinessMenu(destination) === destination) window.location.replace(authEntryPath('/login', destination))
    else window.location.replace(destination)
  }, [auth.assurance, auth.profile, auth.profileStatus, auth.session, auth.signingOut, result])

  return <main className="auth-panel auth-google-page">
    {failure ? <>
      <h1>Ingresá a tu cuenta</h1>
      <AuthStatus error message="No pudimos completar el ingreso con Google. Volvé a intentarlo desde el ingreso." />
      <a className="button-primary" href={authEntryPath('/login', returnTo)}>Volver al ingreso</a>
    </> : <AuthStatus message="Preparando tu sesión con Google." />}
  </main>
}
