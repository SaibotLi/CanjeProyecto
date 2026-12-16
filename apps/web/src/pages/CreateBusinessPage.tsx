import {useRef, useState, type FormEvent} from 'react'
import {Link, useNavigate, useParams} from 'react-router-dom'
import {useAuth} from '../features/auth/authContext'
import {AuthStatus} from '../features/auth/components/AuthStatus'
import {useAuthority} from '../features/authority/authorityContext'
import {businessPath, isBusinessSlug} from '../features/business/businessRoutes'
import {marketing, money} from '../marketing/config'

export function CreateBusinessPage() {
  const {plan} = useParams()
  return <CreateBusinessForm key={plan} initialLoyalty={plan === 'loyalty'} />
}

function CreateBusinessForm({initialLoyalty}: {initialLoyalty: boolean}) {
  const auth = useAuth()
  const {store} = useAuthority()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [loyalty, setLoyalty] = useState(initialLoyalty)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<{key: string; id: string} | null>(null)
  const inFlight = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return
    const normalizedSlug = slug.trim()
    if (!name.trim() || !isBusinessSlug(normalizedSlug)) {
      setError('Ingresá un nombre y una URL válida. Usá letras minúsculas, números y guiones.')
      return
    }
    const key = JSON.stringify([name.trim(), normalizedSlug, loyalty])
    if (request.current?.key !== key) request.current = {key, id: crypto.randomUUID()}
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const {data, error: failure} = await auth.store.getClient().rpc('create_my_business_draft', {
        p_name: name.trim(), p_slug: normalizedSlug, p_loyalty: loyalty, p_request: request.current.id,
      })
      if (failure || !data) {
        setError(failure?.code === '23505' ? 'Esa URL ya está en uso. Elegí otra o abrí tu borrador en Mis comercios.'
          : failure?.code === 'PT403' ? 'Confirmá tu correo antes de crear una carta.'
          : 'No pudimos confirmar la creación. Volvé a intentar.')
        return
      }
      await store.reload()
      navigate(businessPath(normalizedSlug, 'admin'), {replace: true})
    } catch {
      setError('No pudimos abrir el editor. Reintentá o buscá la carta en Mis comercios.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return <section className="auth-panel">
    <h1>Creá tu carta</h1>
    <p>Armá tu carta en privado. Podés editarla y previsualizarla antes de coordinar el pago.</p>
    <form className="auth-form" onSubmit={event => { void submit(event) }} aria-busy={busy}>
      <fieldset disabled={busy}>
        <label htmlFor="draft-name">Nombre del comercio</label>
        <input id="draft-name" maxLength={120} required value={name} onChange={event => setName(event.target.value)} />
        <label htmlFor="draft-slug">URL de la carta</label>
        <input id="draft-slug" maxLength={80} required autoCapitalize="none" value={slug} onChange={event => setSlug(event.target.value.toLowerCase())} />
        <p className="muted">cards.com.ar/{slug.trim() || 'tu-comercio'}</p>
        <label htmlFor="draft-plan">Plan</label>
        <select id="draft-plan" value={loyalty ? 'loyalty' : 'menu'} onChange={event => setLoyalty(event.target.value === 'loyalty')}>
          <option value="menu">Carta Digital · ARS {money(marketing.prices.menu)} al mes</option>
          <option value="loyalty">Carta + Fidelización · ARS {money(marketing.prices.loyalty)} al mes</option>
        </select>
      </fieldset>
      {error && <AuthStatus error message={error} />}
      <button className="button-primary" disabled={busy}>{busy ? 'Creando carta…' : 'Crear borrador'}</button>
    </form>
    <Link className="text-link" to="/profile">Mis comercios</Link>
  </section>
}
