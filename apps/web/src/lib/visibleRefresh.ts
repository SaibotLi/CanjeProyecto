/** Focus and visibility events often arrive together. The first remains immediate. */
export function createVisibleRefresh(refresh: () => void, isVisible: () => boolean, now = () => performance.now(), interval = 150) {
  let last = -Infinity
  return () => {
    if (!isVisible()) return
    const time = now()
    if (time - last < interval) return
    last = time
    refresh()
  }
}

export function listenForVisibleRefresh(refresh: () => void) {
  const listener = createVisibleRefresh(refresh, () => document.visibilityState === 'visible')
  window.addEventListener('focus', listener)
  document.addEventListener('visibilitychange', listener)
  return () => {
    window.removeEventListener('focus', listener)
    document.removeEventListener('visibilitychange', listener)
  }
}
