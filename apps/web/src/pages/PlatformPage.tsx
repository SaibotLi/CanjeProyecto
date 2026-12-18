import { uploadMenuImage } from '../features/admin/adminData'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import '../features/admin/admin.css'
import { Link } from 'react-router-dom'
import { useAuth } from '../features/auth/authContext'
import { AuthStatus } from '../features/auth/components/AuthStatus'
import { useAuthority } from '../features/authority/authorityContext'
import { readPlatformBusinesses, PlatformAccessLost, type PlatformBusiness } from '../features/authority/platformData'

export function PlatformPage() {
  const auth = useAuth(), authority = useAuthority()
  const [result, setResult] = useState<{ status: 'loading' | 'ready' | 'error'; businesses: PlatformBusiness[] }>({ status: 'loading', businesses: [] })
  const [refresh, setRefresh] = useState(0)
  const [working, setWorking] = useState(false)
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>()
  const pending = useRef(false)
  const logoAttempt = useRef<{ businessId: string; userId: string; file: File; path: string } | null>(null)
  const attempt = useRef<{ key: string; id: string } | null>(null)
  useEffect(() => {
    const controller = new AbortController(), signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
    let mounted = true
    void readPlatformBusinesses(auth.store, signal).then(businesses => {
      if (mounted) setResult({ status: 'ready', businesses })
    }).catch(error => {
      if (!mounted) return
      setResult({ status: 'error', businesses: [] })
      if (error instanceof PlatformAccessLost) { void auth.store.reload(); void authority.store.reload() }
    })
    return () => { mounted = false; controller.abort() }
  }, [auth.store, authority.store, refresh])

  async function run(action: () => Promise<{ code: string; message: string } | null>, message: string) {
    if (pending.current) return false
    pending.current = true
    setWorking(true)
    setFeedback(undefined)
    try {
      const error = await action()
      if (error) {
        const messages: Record<string, string> = {
          owner_lookup_unavailable: 'No pudimos confirmar el titular. Revisá el correo o volvé a intentar más tarde.',
          confirmed_owner_required: 'Usá el correo de una cuenta activa con email confirmado.',
          active_menu_required: 'Cargá un producto activo en una categoría activa antes de publicar.',
          platform_access_required: 'Volvé a verificar tu acceso y el segundo factor.',
        }
        setFeedback({ error: true, message: messages[error.message] ?? (error.code === '23505' ? 'La dirección del comercio ya está en uso.' : 'Revisá los datos y volvé a intentar.') })
        return false
      }
      setFeedback({ message })
      setRefresh(value => value + 1)
      return true
    } catch {
      setFeedback({ error: true, message: 'No pudimos confirmar la operación. Podés reintentar.' })
      return false
    } finally {
      pending.current = false
      setWorking(false)
    }
  }

  async function createDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending.current) return
    const form = event.currentTarget
    const data = new FormData(form)
    const fields = {
      p_name: String(data.get('name')).trim(), p_slug: String(data.get('slug')).trim(),
      p_email: String(data.get('owner')).trim(), p_loyalty: data.get('plan') === 'loyalty',
    }
    const key = JSON.stringify(fields)
    if (attempt.current?.key !== key) attempt.current = { key, id: crypto.randomUUID() }
    const args = { ...fields, p_request: attempt.current.id }
    if (await run(async () => (await auth.store.getClient().rpc('platform_activate_paid_business', args)).error,
      'Pago confirmado. El dueño puede importar y publicar su carta desde el perfil.')) {
      attempt.current = null
      form.reset()
    }
  }
  return <section className="admin-workspace">
    <div className="admin-heading"><div><span className="eyebrow">ADMINISTRACIÓN DE PLATAFORMA</span><h1>Negocios</h1><p className="muted">Dá de alta comercios y publicá sus cartas cuando estén listas.</p></div><button className="button-secondary" onClick={() => { void authority.store.reload(); setRefresh(value => value + 1) }}>Actualizar datos y permisos</button></div>
    <Link className="text-link" to="/profile">Volver a mi cuenta</Link>
    <form className="admin-form" onSubmit={createDraft}>
      <h2>Nuevo comercio</h2>
      <fieldset disabled={working}>
        <label htmlFor="platform-name">Nombre</label><input id="platform-name" name="name" required maxLength={120} />
        <label htmlFor="platform-slug">Dirección (slug)</label><input id="platform-slug" name="slug" required maxLength={80} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" autoCapitalize="none" />
        <label htmlFor="platform-owner">Correo del dueño</label><input id="platform-owner" name="owner" type="email" required maxLength={254} autoComplete="off" />
        <label htmlFor="platform-plan">Plan</label><select id="platform-plan" name="plan"><option value="menu">Carta Digital</option><option value="loyalty">Carta + Fidelización</option></select>
      </fieldset>
      <button className="button-primary" disabled={working}>Confirmar pago y habilitar</button>
    </form>
    {feedback && <AuthStatus {...feedback} />}
    {result.status === 'loading' && <AuthStatus message="Cargando negocios…" />}
    {result.status === 'error' && <AuthStatus error message="No pudimos cargar la vista. Actualizá datos y permisos para reintentar." />}
    {result.status === 'ready' && <ul className="admin-catalog-list" aria-label="Negocios accesibles globalmente">{result.businesses.map(b => <li key={b.id}>
      <div><h2>{b.name}</h2><p className="muted">{b.slug}</p><span className="outline-tag">{!b.isActive ? 'Inactivo' : b.isPublished ? 'Publicado' : 'Borrador'}</span></div>
      {b.isActive && <details>
        <summary>Cargar o cambiar logotipo</summary>
        <form onSubmit={event => {
          event.preventDefault()
          const form = event.currentTarget
          const file = form.querySelector<HTMLInputElement>('input[type=file]')?.files?.[0]
          const session = auth.store.getSnapshot().session
          if (!file || !session) return
          void run(async () => {
            const client = auth.store.getClient()
            const prior = logoAttempt.current
            const path = prior?.businessId === b.id && prior.userId === session.user.id && prior.file === file
              ? prior.path
              : (await uploadMenuImage(client, b.id, session.user.id, file)).path
            logoAttempt.current = { businessId: b.id, userId: session.user.id, file, path }
            if (auth.store.getSnapshot().session?.user.id !== session.user.id || auth.store.getSnapshot().signingOut) {
              return { code: 'PT403', message: 'platform_access_required' }
            }
            return (await client.rpc('platform_set_business_logo', { p_business: b.id, p_path: path })
              .setHeader('Authorization', `Bearer ${session.access_token}`).abortSignal(AbortSignal.timeout(15000))).error
          }, `Logotipo de ${b.name} guardado.`).then(saved => {
            if (saved) { logoAttempt.current = null; form.reset() }
          })
        }}>
          <label>Imagen del logotipo <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" required disabled={working} /></label>
          <button className="button-secondary" disabled={working}>Guardar logotipo</button>
        </form>
      </details>}
      {b.isActive && <details>
        <summary>Asignar titular</summary>
        <p className="muted">El titular anterior conserva el acceso de administrador. Solo el titular actual puede gestionar el equipo.</p>
        <form onSubmit={event => {
          event.preventDefault()
          const form = event.currentTarget
          const email = String(new FormData(form).get('ownerEmail') ?? '').trim()
          void run(async () => {
            const { data, error } = await auth.store.getClient().rpc('platform_assign_owner', { p_business: b.id, p_email: email }).abortSignal(AbortSignal.timeout(15000))
            return error ?? (data === null ? { code: 'PT400', message: 'owner_lookup_unavailable' } : null)
          }, 'Titular confirmado.').then(saved => { if (saved) form.reset() })
        }}>
          <label>Correo del nuevo titular <input name="ownerEmail" type="email" required maxLength={254} /></label>
          <button className="button-secondary" disabled={working}>Confirmar titular</button>
        </form>
      </details>}
      {b.isActive && !b.isPublished && <button type="button" className="button-secondary" disabled={working}
        onClick={() => { void run(async () => (await auth.store.getClient().rpc('platform_publish_business', { p_business: b.id })).error, `Carta de ${b.name} publicada.`) }}>Publicar carta</button>}
    </li>)}</ul>}
    {result.status === 'ready' && !result.businesses.length && <p>No hay negocios para mostrar.</p>}
  </section>
}
