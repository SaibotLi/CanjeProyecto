import {useAuth} from '../authContext'
import {AuthStatus} from './AuthStatus'

export function LogoutButton({onDone, label = 'Cerrar sesión'}: {onDone?: () => void; label?: string}) {
  const {store, signingOut, logoutError} = useAuth()

  async function logout() {
    if (store.getSnapshot().signingOut) return
    try { await store.signOut() } catch { return }
    onDone?.()
  }

  return <div className="auth-logout">
    {logoutError && <AuthStatus error message="No pudimos confirmar que se cerró tu sesión. Reintentá para terminar." />}
    <button className="button-secondary" type="button" disabled={signingOut} onClick={() => { void logout() }}>
      {signingOut ? 'Cerrando sesión…' : logoutError ? 'Reintentar cierre de sesión' : label}
    </button>
  </div>
}
