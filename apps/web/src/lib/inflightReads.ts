/** Shares only an outstanding read, never a resolved private response. Owner
 * is the client instance; callers must include identity, tenant and revision in key.
 */
export function createInflightReads<T>() {
  const owners = new WeakMap<object, Map<string, Promise<T>>>()
  return (owner: object, key: string, load: () => PromiseLike<T>): Promise<T> => {
    let reads = owners.get(owner)
    if (!reads) { reads = new Map(); owners.set(owner, reads) }
    const existing = reads.get(key)
    if (existing) return existing
    const promise = Promise.resolve().then(load)
    reads.set(key, promise)
    const cleanup = () => { if (reads.get(key) === promise) reads.delete(key) }
    void promise.then(cleanup, cleanup)
    return promise
  }
}
