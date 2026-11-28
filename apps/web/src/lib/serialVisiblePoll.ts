type PollOptions<T> = {
  read: (signal: AbortSignal) => Promise<T>
  publish: (value: T) => void
  fail: (error: unknown) => void
  isVisible: () => boolean
  interval: number
  maxInterval?: number
  schedule?: (callback: () => void, ms: number) => () => void
}

const scheduleTimer = (callback: () => void, ms: number) => {
  const timer = setTimeout(callback, ms)
  return () => clearTimeout(timer)
}

/** Read-only polling: at most one request in flight, no hidden-tab timers.
 * A foreground/manual request during a read coalesces into one follow-up.
 */
export function createSerialVisiblePoll<T>(options: PollOptions<T>) {
  const schedule = options.schedule ?? scheduleTimer
  let active: AbortController | undefined, cancelTimer: (() => void) | undefined
  let stopped = false, queued = false, failures = 0
  function clearTimer() { cancelTimer?.(); cancelTimer = undefined }
  function request() {
    if (stopped || !options.isVisible()) return
    clearTimer()
    if (active) { queued = true; return }
    queued = false
    const controller = new AbortController()
    active = controller
    void (async () => {
      try {
        const value = await options.read(controller.signal)
        if (stopped || controller.signal.aborted) return
        failures = 0
        options.publish(value)
      } catch (error) {
        if (stopped || controller.signal.aborted) return
        failures = Math.min(8, failures + 1)
        options.fail(error)
      } finally {
        active = undefined
        if (!stopped && options.isVisible()) {
          const delay = queued ? 0 : Math.min(options.maxInterval ?? options.interval * 4, options.interval * 2 ** failures)
          cancelTimer = schedule(request, delay)
        }
      }
    })()
  }
  function visibilityChanged() {
    if (!options.isVisible()) { clearTimer(); queued = false; return }
    request()
  }
  function stop() {
    stopped = true
    queued = false
    clearTimer()
    active?.abort()
  }
  return {request, visibilityChanged, stop}
}
