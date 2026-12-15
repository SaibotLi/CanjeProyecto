import { useEffect, useRef } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../features/auth/authContext'
import { AuthStatus } from '../features/auth/components/AuthStatus'
import {authEntryPath, takeEmailAuthBusiness} from '../features/auth/authNavigation'

export function AuthCallbackPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const handled = useRef(false)
  const email = auth.session?.user.email
  const accepted = !auth.initializing && auth.callbackAccepted && !!auth.session && !auth.linkError
  useEffect(() => {
    if (!accepted || handled.current) return
    handled.current = true
    const menu = takeEmailAuthBusiness('signup', email)
    navigate(authEntryPath('/login', menu ?? '/profile'), { replace: true, state: { confirmed: true } })
    auth.store.finishCallback()
  }, [accepted, auth.store, email, navigate])
  if (auth.initializing) return <AuthStatus message="Confirmando tu cuenta…" />
  if (accepted) return <AuthStatus message="Cuenta confirmada. Preparando tu sesión…" />
  return <section className="auth-panel"><h1>Revisá el enlace</h1><AuthStatus error message="El enlace no es válido, venció o ya fue utilizado. Si ya confirmaste tu cuenta, podés ingresar." /><div className="auth-links"><Link to="/login">Ingresar</Link><Link to="/register">Crear cuenta</Link><Link to="/">Volver a la carta</Link></div></section>
}
