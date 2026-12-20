import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AuthStatus } from '../auth/components/AuthStatus'
import { useAuth } from '../auth/authContext'
import { useBusiness } from '../business/businessContext'
import { maxDraftBytes, menuDraftImportIssue, parseMenuDraft, readMenuDraft } from './menuDraft'

export function PaidMenuActivation({ catalogEmpty, readyToPublish, onCatalogChanged, children }: { catalogEmpty: boolean | undefined; readyToPublish: boolean; onCatalogChanged: () => void; children: ReactNode }) {
  const { store } = useAuth()
  const { business, reload } = useBusiness()
  const [status, setStatus] = useState('loading')
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState(() => readMenuDraft(business.currency))
  const [manual, setManual] = useState(false)
  const draftIssue = draft && ((draft.currency ?? 'ARS') !== business.currency
    ? 'La moneda de esta copia no coincide con la del comercio.'
    : menuDraftImportIssue(draft))
  const [feedback, setFeedback] = useState('')
  const [working, setWorking] = useState(false)
  const pending = useRef(false)

  useEffect(() => {
    const abort = new AbortController()
    async function loadStatus() {
      try {
        const { data, error } = await store.getClient().rpc('paid_menu_status', { p_business: business.id }).abortSignal(abort.signal)
        if (!abort.signal.aborted) setStatus(error ? 'error' : data ?? 'unavailable')
      } catch {
        if (!abort.signal.aborted) setStatus('error')
      }
    }
    void loadStatus()
    return () => abort.abort()
  }, [store, business.id, attempt])

  async function run(operation: 'import' | 'publish') {
    if (pending.current || (operation === 'import' && (!draft || draftIssue || !catalogEmpty))) return
    pending.current = true
    setWorking(true)
    setFeedback('')
    try {
      const client = store.getClient()
      const { error } = operation === 'import' && draft
        ? await client.rpc('import_paid_menu', { p_business: business.id, p_draft: draft })
        : await client.rpc('publish_paid_menu', { p_business: business.id })
      if (error) {
        if (error.message === 'catalog_already_populated') onCatalogChanged()
        setFeedback(error.message === 'catalog_already_populated'
          ? 'Este comercio ya tiene un catálogo. Podés seguir editándolo desde Productos.'
          : operation === 'import' ? 'No pudimos importar la carta. Revisá los nombres, las categorías y los precios de tu copia.'
          : 'No pudimos publicar. Revisá que haya un producto activo en una categoría activa.')
        return
      }
      if (operation === 'import') {
        setStatus('imported')
        onCatalogChanged()
      }
      reload()
    } catch {
      setFeedback('Hubo un problema de conexión. Volvé a intentar.')
    } finally {
      pending.current = false
      setWorking(false)
    }
  }

  if (status === 'error') return <section className="admin-card business-summary">
    <h2>Activá tu carta</h2>
    <AuthStatus error message="No pudimos consultar el estado de activación." />
    <button type="button" className="button-secondary" onClick={() => {
      setStatus('loading')
      setAttempt(current => current + 1)
    }}>Reintentar</button>
  </section>

  if (status === 'loading') return <AuthStatus message="Consultando la activación de tu carta." />
  if (status !== 'ready' && status !== 'imported') return children
  return <><section className={`admin-card business-summary${status === 'ready' && catalogEmpty ? ' paid-menu-priority' : ''}`}>
    <h2>Activá tu carta</h2>
    {status === 'ready' && catalogEmpty && <>
      <p>Elegí cómo querés arrancar. La importación requiere que el catálogo siga vacío.</p>
      <div className="admin-actions">
        <button type="button" className={manual ? "button-secondary" : "button-primary"} aria-pressed={!manual} disabled={working} onClick={() => setManual(false)}>Usar mi borrador</button>
        <button type="button" className={manual ? "button-primary" : "button-secondary"} aria-pressed={manual} disabled={working} onClick={() => { setManual(true); setFeedback('') }}>Empezar desde cero</button>
      </div>
      {manual ? <p>Creá primero una categoría y después cargá los productos de tu carta.</p> : <>
        <label>Elegir una copia de Cards <input type="file" accept=".json,application/json" disabled={working}
          onChange={async event => {
            const file = event.currentTarget.files?.[0]
            event.currentTarget.value = ''
            if (!file) return
            try {
              if (file.size > maxDraftBytes) throw new Error()
              setDraft(parseMenuDraft(await file.text()))
              setFeedback('')
            } catch {
              setFeedback('Elegí una copia válida de Cards de hasta 100 KB.')
            }
          }} /></label>
        {draft && <p>{draft.name || 'Carta sin nombre'} · {draft.products.length} productos</p>}
        {draftIssue && <AuthStatus error message={draftIssue} />}
        <button type="button" className="button-primary" disabled={!draft || !!draftIssue || working}
          onClick={() => { void run('import') }}>Usar esta carta</button>
      </>}
    </>}
    {status === 'imported' && <p>La carta se importó. Revisá tu vista previa antes de publicarla.</p>}
    {status === 'ready' && catalogEmpty === undefined && <p>Estamos consultando tu catálogo.</p>}
    {status === 'ready' && catalogEmpty === false && <p>Revisá tu catálogo antes de publicar. Necesitás un producto activo en una categoría activa.</p>}
    {(status === 'imported' || catalogEmpty === false) && <button type="button" className="button-primary"
      disabled={working || (!readyToPublish && status !== 'imported')}
      onClick={() => { void run('publish') }}>Publicar carta</button>}
    {feedback && <AuthStatus error message={feedback} />}
  </section>
  {(status === 'imported' || catalogEmpty === false || (catalogEmpty && manual)) && children}
  </>
}
