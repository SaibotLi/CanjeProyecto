import { useCallback, useEffect, useRef, useState } from 'react'
import {listenForVisibleRefresh} from '../../lib/visibleRefresh'

// Same-owner read cache; never authority. Consumers are keyed by user/tenant.
export function useLoyaltyRead<T>(load: () => Promise<T>, revision = 0, refreshOnVisible = true) {
  const [state, setState] = useState<{ source: typeof load; data: T | null; busy: boolean; error: boolean }>({ source: load, data: null, busy: true, error: false })
  const generation = useRef(0)
  const invalidate = useCallback(() => { generation.current++ }, [])
  const refresh = useCallback(async () => {
    const current = ++generation.current
    setState(previous => ({ source: load, data: previous.source === load ? previous.data : null, busy: true, error: false }))
    try {
      const data = await load()
      if (current === generation.current) setState({ source: load, data, busy: false, error: false })
    } catch { if (current === generation.current) setState(previous => ({ source: load, data: previous.source === load ? previous.data : null, busy: false, error: true })) }
  }, [load])
  useEffect(() => {
    const timer = setTimeout(() => { void refresh() }, 0)
    return () => { clearTimeout(timer); invalidate() }
  }, [refresh, revision, invalidate])
  useEffect(() => {
    if (refreshOnVisible) return listenForVisibleRefresh(() => { void refresh() })
  }, [refresh, refreshOnVisible])
  return { data: state.source === load ? state.data : null, busy: state.source !== load || state.busy, error: state.source === load && state.error, refresh }
}
