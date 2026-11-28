import type { OperationStore } from './operationStore'

type Entry = {store: OperationStore; users: number; cancel?: () => void; unsubscribe?: () => void}
const defer = (callback: () => void) => { const timer = setTimeout(callback, 0); return () => clearTimeout(timer) }

/** A mounted workspace shares its current store. Once no UI uses it, remove the
 * memory copy only after active requests settle and durable storage is healthy.
 * Pending/parked intent IDs remain in the existing sessionStorage contract.
 */
export function createOperationRegistry(schedule = defer) {
  const entries = new Map<string, Entry>()

  function stopWatching(entry: Entry) {
    entry.cancel?.(); entry.cancel = undefined
    entry.unsubscribe?.(); entry.unsubscribe = undefined
  }

  function releaseWhenIdle(key: string, entry: Entry) {
    stopWatching(entry)
    entry.cancel = schedule(() => {
      entry.cancel = undefined
      if (entries.get(key) !== entry || entry.users > 0) return
      const state = entry.store.getSnapshot()
      if (state.status === 'sending' || state.status === 'resolving' || state.storageError) {
        // Storage failure can contain the only recoverable in-memory intent.
        // Do not discard it; retry cleanup after a later state transition.
        entry.unsubscribe = entry.store.subscribe(() => releaseWhenIdle(key, entry))
        return
      }
      entries.delete(key)
    })
  }

  return {
    get(key: string, create: () => OperationStore) {
      const existing = entries.get(key)
      if (existing) return existing.store
      const entry: Entry = {store: create(), users: 0}
      entries.set(key, entry)
      return entry.store
    },
    retain(key: string, store: OperationStore) {
      const entry = entries.get(key)
      if (!entry || entry.store !== store) throw new Error('Inconsistent operation workspace')
      stopWatching(entry)
      entry.users++
      return () => {
        entry.users = Math.max(0, entry.users - 1)
        if (entry.users === 0) releaseWhenIdle(key, entry)
      }
    },
    size: () => entries.size,
  }
}
