import { customerCode, decimal, LoyaltyError, receipt, type Customer, type Intent, type Receipt } from './loyaltyData'

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem'>
type Draft = { code: string; amount: string; reference: string }
export type OperationState = {
  draft: Draft; customer: Customer | null; reversal: { originalId: string; reason: string } | null
  pending: Intent | null; parked: Intent[]; last: Receipt | null; status: 'idle' | 'resolving' | 'sending' | 'uncertain' | 'rejected' | 'success'
  message: string; storageError: boolean
}
type Actions = { lookup: (userId: string, businessId: string, code: string) => Promise<Customer>; send: (intent: Intent) => Promise<Receipt> }
const blank = (): Draft => ({ code: '', amount: '', reference: '' })
export function operationKey(endpoint: string, userId: string, businessId: string) { return `valhalla-loyalty-v1:${endpoint}:${userId}:${businessId}` }
export function createOperationStore(storage: Storage, key: string, userId: string, businessId: string, actions: Actions, uuid = () => crypto.randomUUID()) {
  let state: OperationState = { draft: blank(), customer: null, reversal: null, pending: null, parked: [], last: null, status: 'idle', message: '', storageError: false }
  const listeners = new Set<() => void>()
  let generation = 0, busy = false, loaded = false
  const emit = (next: OperationState) => { state = next; for (const listener of listeners) listener() }
  const persist = (next: OperationState) => {
    try {
      storage.setItem(key, JSON.stringify({ version: 1, userId, businessId, draft: next.draft, reversal: next.reversal, pending: next.pending, parked: next.parked, last: next.last, rejected: next.status === 'rejected' }))
      if (storage.getItem(key) === null) throw new Error('Unavailable storage')
      return true
    } catch { return false }
  }
  try {
    const raw = storage.getItem(key)
    if (raw) {
      const saved = JSON.parse(raw)
      if (saved.version !== 1 || saved.userId !== userId || saved.businessId !== businessId
        || !saved.draft || !['code', 'amount', 'reference'].every(k => typeof saved.draft[k] === 'string' && saved.draft[k].length <= 240)) throw new Error('Invalid saved draft')
      if (!Array.isArray(saved.parked ?? []) || (saved.parked ?? []).length > 20) throw new Error('Invalid parked intents')
      const intents = [saved.pending, ...(saved.parked ?? [])].filter(Boolean)
      if (new Set(intents.map(p => p.requestId)).size !== intents.length) throw new Error('Duplicate intents')
      for (const p of intents) {
        if (p.userId !== userId || p.businessId !== businessId || !/^[0-9a-f-]{36}$/.test(p.requestId)
          || !['credit', 'reversal'].includes(p.kind)) throw new Error('Invalid intent')
        if (p.kind === 'credit') { customerCode(p.code); decimal(p.amount); if (!(p.reference === null || typeof p.reference === 'string')) throw new Error('Invalid reference') }
        else if (!/^[0-9a-f-]{36}$/.test(p.originalId) || typeof p.reason !== 'string' || p.reason.length < 1 || p.reason.length > 240) throw new Error('Invalid reversal')
      }
      if (saved.reversal && (typeof saved.reversal.originalId !== 'string' || !/^[0-9a-f-]{36}$/.test(saved.reversal.originalId)
        || typeof saved.reversal.reason !== 'string' || saved.reversal.reason.length > 240)) throw new Error('Invalid saved reversal')
      state = { ...state, draft: saved.draft, reversal: saved.reversal, pending: saved.pending, parked: saved.parked ?? [], last: saved.last ? receipt(saved.last) : null,
        status: saved.pending ? saved.rejected ? 'rejected' : 'uncertain' : 'idle',
        message: saved.pending ? 'Hay un intento pendiente. Recuperá su resultado antes de iniciar otra operación.' : '' }
    }
    loaded = true
  } catch { state = { ...state, storageError: true, message: 'No pudimos recuperar el borrador guardado. Revisá el historial antes de continuar en este navegador.' } }
  const update = (next: OperationState) => {
    if (!loaded) { emit({ ...next, storageError: true, message: 'No pudimos recuperar el borrador anterior. No se sobrescribirá ni se iniciarán operaciones.' }); return false }
    const stored = persist(next)
    emit({ ...next, storageError: !stored, message: stored ? next.message : 'No pudimos guardar el intento en este navegador. No se enviarán operaciones hasta recuperar el almacenamiento.' })
    return stored
  }
  const send = async (intent: Intent, recovery: boolean) => {
    if (busy || state.storageError) return
    busy = true; generation++
    if (!update({ ...state, pending: intent, status: 'sending', message: 'Confirmando con el comercio…' })) { busy = false; return }
    try {
      const result = await actions.send(intent)
      // Save the receipt and clear its pending id atomically in one storage write.
      // If that fails, retain the SAME intent rather than enable a new operation.
      const next: OperationState = { ...state, pending: null, last: result, customer: null, reversal: null,
        draft: intent.kind === 'credit' ? blank() : state.draft, status: 'success', message: intent.kind === 'credit' ? 'Acreditación confirmada.' : 'Reversa confirmada.' }
      if (persist(next)) emit(next)
      else emit({ ...state, status: 'uncertain', storageError: true, message: 'La respuesta llegó, pero no pudimos guardar su confirmación. Conservamos el mismo intento.' })
    } catch (error) {
      const rejected = !recovery && error instanceof LoyaltyError && error.definite
      update({ ...state, status: rejected ? 'rejected' : 'uncertain', message: error instanceof LoyaltyError ? error.message : 'La conexión se interrumpió. El servidor puede haber registrado la operación: recuperá el mismo intento.' })
    } finally { busy = false }
  }
  return {
    getSnapshot: () => state,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    edit: (field: keyof Draft, value: string) => {
      if (busy || state.pending) return
      if (field === 'code') generation++
      update({ ...state, draft: { ...state.draft, [field]: value }, ...(field === 'code' ? { customer: null } : {}), status: field !== 'code' && state.status === 'resolving' ? 'resolving' : 'idle', message: '' })
    },
    lookup: async () => {
      if (busy || state.pending) return
      const current = ++generation
      try {
        const code = customerCode(state.draft.code)
        emit({ ...state, status: 'resolving', message: 'Buscando cliente…', customer: null })
        const customer = await actions.lookup(userId, businessId, code)
        if (current === generation) emit({ ...state, customer, status: 'idle', message: '' })
      } catch (error) { if (current === generation) emit({ ...state, status: 'idle', message: error instanceof LoyaltyError ? error.message : 'No pudimos identificar al cliente. Conservamos el formulario.' }) }
    },
    credit: async () => {
      if (busy || state.pending || !state.customer || state.storageError) return
      try {
        if (state.parked.some(p => p.kind === 'credit' && p.code === state.customer!.customer_code)) {
          emit({ ...state, message: 'Ya hay una acreditación por revisar para este cliente. Retomala antes de iniciar otra para evitar duplicados.' }); return
        }
        const amount = decimal(state.draft.amount), reference = state.draft.reference.trim() || null
        if (reference && reference.length > 120) throw new LoyaltyError('La referencia admite hasta 120 caracteres.', true)
        await send({ kind: 'credit', userId, businessId, code: state.customer.customer_code, amount, reference, requestId: uuid() }, false)
      } catch (error) { emit({ ...state, message: error instanceof Error ? error.message : 'Revisá los datos.' }) }
    },
    selectReversal: (originalId: string | null) => {
      if (originalId && state.parked.some(p => p.kind === 'reversal' && p.originalId === originalId)) {
        emit({ ...state, message: 'Ya hay una reversa por revisar para este consumo. Retomala antes de continuar.' }); return
      }
      if (!busy && !state.pending) update({ ...state, reversal: originalId ? { originalId, reason: '' } : null, message: '' }) },
    reason: (reason: string) => { if (!busy && !state.pending && state.reversal) update({ ...state, reversal: { ...state.reversal, reason } }) },
    reverse: async () => {
      if (busy || state.pending || !state.reversal || state.storageError) return
      const reason = state.reversal.reason.trim()
      if (!reason || reason.length > 240) { emit({ ...state, message: 'Ingresá un motivo de hasta 240 caracteres.' }); return }
      await send({ kind: 'reversal', userId, businessId, requestId: uuid(), originalId: state.reversal.originalId, reason }, false)
    },
    recover: async () => { if (state.pending) { const intent = state.pending; await send(intent, true) } },
    leavePending: () => {
      if (busy || state.storageError || !state.pending || state.parked.length >= 20) return false
      generation++
      return update({ ...state, parked: [...state.parked, state.pending], pending: null,
        draft: blank(), customer: null, reversal: null, status: 'idle',
        message: 'Saliste de la operación. Su resultado sigue pendiente de revisar; no se anuló en el servidor.' })
    },
    resumePending: (requestId: string) => {
      if (busy || state.storageError || state.pending) return false
      const intent = state.parked.find(p => p.requestId === requestId)
      if (!intent) return false
      generation++
      return update({ ...state, pending: intent, parked: state.parked.filter(p => p.requestId !== requestId),
        draft: intent.kind === 'credit' ? { code: intent.code, amount: intent.amount, reference: intent.reference ?? '' } : blank(),
        customer: null, reversal: intent.kind === 'reversal' ? { originalId: intent.originalId, reason: intent.reason } : null,
        status: 'uncertain', message: 'Retomaste el mismo intento. Recuperá su resultado antes de repetir la operación.' })
    },
    discardSelfCredit: (ownCode: string) => {
      if (busy || state.storageError || state.pending?.kind !== 'credit') return false
      let code: string
      try { code = customerCode(ownCode) } catch { return false }
      // Only the operator's immutable code fetched from their authenticated
      // profile can prove this self-credit could never have committed.
      if (state.pending.code !== code || state.pending.userId !== userId || state.pending.businessId !== businessId) return false
      generation++
      return update({ ...state, pending: null, customer: null, reversal: null, draft: blank(), status: 'idle', message: 'Autoacreditación descartada. Elegí el código de otro cliente.' })
    },
    editRejected: () => { if (!busy && state.status === 'rejected') update({ ...state, pending: null, status: 'idle', message: '' }) },
    retryStorage: () => { if (!busy && loaded) update({ ...state, status: state.pending ? 'uncertain' : 'idle' }) },
  }
}
export type OperationStore = ReturnType<typeof createOperationStore>
