import { useEffect, useRef, useState } from 'react'
import { AuthStatus } from '../auth/components/AuthStatus'
import { useAuth } from '../auth/authContext'
import { useBusiness } from '../business/businessContext'
import { maxDraftBytes, parseMenuDraft, readMenuDraft } from './menuDraft'

export function PaidMenuActivation({ readyToPublish, onImported }: { readyToPublish: boolean; onImported: () => void }) {
  const { store } = useAuth()
  const { business, reload } = useBusiness()
  const [status, setStatus] = useState('loading')
  const [draft, setDraft] = useState(readMenuDraft)
  const [feedback, setFeedback] = useState('')
  const [working, setWorking] = useState(false)
  const pending = useRef(false)

  useEffect(() => {
    const abort = new AbortController()
    void store.getClient().rpc('paid_menu_status', { p_business: business.id }).abortSignal(abort.signal).then(({ data }) => {
      if (!abort.signal.aborted) setStatus(data ?? 'unavailable')
    })
    return () => abort.abort()
  }, [store, business.id])

  async function run(operation: 'import' | 'publish') {
    if (pending.current || (operation === 'import' && !draft)) return
    pending.current = true
    setWorking(true)
    setFeedback('')
    try {
      const client = store.getClient()
      const { error } = operation === 'import' && draft
        ? await client.rpc('import_paid_menu', { p_business: business.id, p_draft: draft })
        : await client.rpc('publish_paid_menu', { p_business: business.id })
      if (error) {
        setFeedback(error.message === 'catalog_already_populated'
          ? 'Este comercio ya tiene un catálogo. Podés seguir editándolo desde Productos.'
          : operation === 'import' ? 'No pudimos importar la carta. Revisá los nombres, las categorías y los precios de tu copia.'
          : 'No pudimos publicar. Revisá que haya un producto activo en una categoría activa.')
        return
      }
      if (operation === 'import') {
        setStatus('imported')
        onImported()
      }
      reload()
    } catch {
      setFeedback('Hubo un problema de conexión. Volvé a intentar.')
    } finally {
      pending.current = false
      setWorking(false)
    }
  }

  if (status !== 'ready' && status !== 'imported') return null
  return <section className="admin-card business-summary">
    <h2>Activá tu carta</h2>
    {status === 'ready' && <>
      <p>Ya podés usar la carta que preparaste o seguir cargando tu catálogo desde el panel.</p>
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
      <button type="button" className="button-secondary" disabled={!draft || working || readyToPublish}
        onClick={() => { void run('import') }}>Usar esta carta</button>
    </>}
    {status === 'imported' && <p>La carta se importó. Revisá tu vista previa antes de publicarla.</p>}
    <button type="button" className="button-primary" disabled={working || (!readyToPublish && status !== 'imported')}
      onClick={() => { void run('publish') }}>Publicar carta</button>
    {feedback && <AuthStatus error message={feedback} />}
  </section>
}
