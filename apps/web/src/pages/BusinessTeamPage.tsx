import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../features/auth/authContext'
import { AuthStatus } from '../features/auth/components/AuthStatus'
import { useBusiness } from '../features/business/businessContext'

type Staff = { user_id: string; display_name: string | null }
type Feedback = { message: string; error?: boolean }

export function BusinessTeamPage() {
  const { business } = useBusiness()
  return <BusinessTeam key={business.id} businessId={business.id} />
}

function BusinessTeam({ businessId }: { businessId: string }) {
  const { store } = useAuth()
  const [staff, setStaff] = useState<Staff[] | null>(null)
  const [loadError, setLoadError] = useState<Feedback>()
  const [feedback, setFeedback] = useState<Feedback>()
  const [refresh, setRefresh] = useState(0)
  const [working, setWorking] = useState(false)
  const [selected, setSelected] = useState<string>()
  const pending = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const { data, error } = await store.getClient().rpc('list_business_staff', { p_business: businessId })
          .abortSignal(AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]))
        if (controller.signal.aborted) return
        if (error?.code === 'PT403') {
          setStaff(null)
          setLoadError({ error: true, message: 'Solo el titular puede gestionar el equipo del comercio.' })
          return
        }
        if (error) throw error
        setStaff(data)
        setLoadError(undefined)
      } catch {
        if (controller.signal.aborted) return
        setStaff(null)
        setLoadError({ error: true, message: 'No pudimos cargar el equipo.' })
      }
    }
    void load()
    return () => controller.abort()
  }, [businessId, refresh, store])

  async function change(email?: string, userId?: string) {
    if (pending.current) return false
    if (email === undefined && userId === undefined) return false
    pending.current = true
    setWorking(true)
    setFeedback(undefined)
    try {
      const client = store.getClient()
      const signal = AbortSignal.timeout(15000)
      const { data, error } = email !== undefined
        ? await client.rpc('add_business_staff', { p_business: businessId, p_email: email }).abortSignal(signal)
        : await client.rpc('remove_business_staff', { p_business: businessId, p_user: userId ?? '' }).abortSignal(signal)
      setRefresh(value => value + 1)
      if (error || data === null) {
        setFeedback({ error: true, message: data === null && !error ? 'No pudimos asignar el acceso. Revisá el correo o volvé a intentar más tarde.' : 'No pudimos confirmar el cambio.' })
        return false
      }
      setFeedback({ message: data ? email !== undefined ? 'Acceso operativo asignado.' : 'Acceso operativo revocado.' : 'El equipo ya estaba actualizado.' })
      return true
    } catch {
      setRefresh(value => value + 1)
      setFeedback({ error: true, message: 'No pudimos confirmar el cambio. Revisá el equipo y volvé a intentar.' })
      return false
    } finally {
      pending.current = false
      setWorking(false)
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const email = String(new FormData(form).get('email') ?? '').trim()
    void change(email).then(saved => { if (saved) form.reset() })
  }

  return <section className="admin-workspace">
    <h1>Equipo del comercio</h1>
    {feedback && <AuthStatus {...feedback} />}
    {loadError && <><AuthStatus {...loadError} /><button className="button-secondary" onClick={() => setRefresh(value => value + 1)}>Volver a comprobar</button></>}
    {!staff && !loadError && <AuthStatus message="Cargando equipo." />}
    {staff && <>
      <form className="admin-card" onSubmit={add}>
        <h2>Asignar acceso operativo</h2>
        <p>Ingresá el correo que la persona ya confirmó en Cards.</p>
        <label>Correo electrónico <input name="email" type="email" maxLength={254} required /></label>
        <button className="button-primary" disabled={working}>Asignar acceso</button>
      </form>
      <section className="admin-card">
        <h2>Personal operativo</h2>
        {staff.length === 0 ? <p>Todavía no hay personal asignado.</p> : <ul>{staff.map(member => <li key={member.user_id}>
          <span>{member.display_name?.trim() || `Cuenta ${member.user_id.slice(0, 8)}`}</span>{' '}
          {selected === member.user_id ? <>
            <button type="button" className="button-secondary" disabled={working} onClick={() => {
              void change(undefined, member.user_id).then(saved => { if (saved) setSelected(undefined) })
            }}>Confirmar revocación</button>{' '}
            <button type="button" className="button-secondary" disabled={working} onClick={() => setSelected(undefined)}>Cancelar</button>
          </> : <button type="button" className="button-secondary" disabled={working} onClick={() => setSelected(member.user_id)}>Revocar acceso</button>}
        </li>)}</ul>}
      </section>
    </>}
  </section>
}
