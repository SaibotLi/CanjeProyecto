import {useLayoutEffect} from 'react'
import {Outlet, useLocation} from 'react-router-dom'

export function RouteScroll() {
  const {key, pathname, search, hash} = useLocation()

  useLayoutEffect(() => {
    const previous = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    return () => { window.history.scrollRestoration = previous }
  }, [])

  useLayoutEffect(() => {
    let id = ''
    try { id = decodeURIComponent(hash.slice(1)) } catch { /* Invalid fragment. */ }

    function scrollToAnchor() {
      const target = document.getElementById(id)
      if (!target) return false
      target.focus({preventScroll: true})
      target.scrollIntoView({block: 'start', behavior: 'instant'})
      return true
    }

    if (id && scrollToAnchor()) return
    window.scrollTo({top: 0, left: 0, behavior: 'instant'})
    if (!id) return

    // Business data and staff permissions can resolve after the route renders.
    const observer = new MutationObserver(() => {
      if (scrollToAnchor()) observer.disconnect()
    })
    observer.observe(document.body, {childList: true, subtree: true})
    return () => observer.disconnect()
  }, [key, pathname, search, hash])

  return <Outlet />
}
