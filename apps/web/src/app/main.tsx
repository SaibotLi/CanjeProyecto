import React from 'react'
import ReactDOM from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import '../styles/global.css'
import { router } from './router'
import { AuthProvider } from '../features/auth/AuthProvider'
import { createAuthStore } from '../features/auth/sessionStore'
import '../features/auth/auth.css'
import { AuthorityProvider } from '../features/authority/AuthorityProvider'
import {platformBrand} from '../config/platform'

const preloadReloadKey = 'cards.preload-reload'

// Recover once if a previously cached shell tries to import lazy chunks replaced by a new deploy.
window.addEventListener('vite:preloadError', (event) => {
  try {
    const path = window.location.pathname
    if (window.sessionStorage.getItem(preloadReloadKey) === path) return
    window.sessionStorage.setItem(preloadReloadKey, path)
  } catch {
    // Fall through to a single reload attempt if sessionStorage is unavailable.
  }
  event.preventDefault()
  window.location.reload()
})

const root = ReactDOM.createRoot(document.getElementById('root')!)
root.render(<p className="auth-status" role="status">Abriendo {platformBrand.name}…</p>)
// Attach the listener before rendering consumers or starting a Carta query.
// Lazy SDK chunk is preserved; configuration failure doesn't crash public UI.
void import('../lib/supabase').then(({ getSupabaseClient }) => createAuthStore(getSupabaseClient()))
  .catch(() => createAuthStore(null)).then(store => {
    store.connect()
    root.render(<React.StrictMode><AuthProvider store={store}><AuthorityProvider><RouterProvider router={router} /></AuthorityProvider></AuthProvider></React.StrictMode>)
  })
