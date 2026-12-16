// Navigation intent only. Route guards and PostgreSQL still decide access.
import {businessDestination,businessPath} from '../business/businessRoutes'
import {normalizeSignupEmail} from './authData'
const destinations = new Set(['/', '/profile', '/points', '/operar', '/admin', '/admin/categories', '/admin/products', '/platform', '/onboarding', '/onboarding/menu', '/onboarding/loyalty'])

export function safeAuthDestination(value: unknown): string | null {
  return typeof value === 'string' && destinations.has(value) ? value : businessDestination(value)
}

export function normalLoginDestination(displayName: string | null | undefined, requested?: unknown): string {
  return safeAuthDestination(requested) ?? (displayName?.trim() ? '/' : '/profile')
}

export function mfaLoginDestination(destination: string): string {
  const target = safeAuthDestination(destination) ?? '/profile'
  return target === '/platform' ? '/auth/mfa?continue=platform' : `/auth/mfa?returnTo=${encodeURIComponent(target)}`
}

export function authBusinessMenu(requested: unknown): string | null {
  const target = businessDestination(requested)
  return target ? businessPath(target.split('/')[1]) : null
}

export function authEntryPath(path: '/login' | '/register' | '/auth/forgot-password', requested: unknown): string {
  const target = safeAuthDestination(requested)
  return target ? `${path}?returnTo=${encodeURIComponent(target)}` : path
}

export function authPathAfterCleanup(pathname:string,search=''):string{
  const params = new URLSearchParams(search)
  if (pathname === '/auth/forgot-password') return authEntryPath(pathname, params.get('returnTo'))
  if (pathname !== '/auth/mfa') return pathname
  if(params.get('continue')==='platform')return '/auth/mfa?continue=platform'
  const target=safeAuthDestination(params.get('returnTo'))
  return target?`/auth/mfa?returnTo=${encodeURIComponent(target)}`:pathname
}
// Email confirmation frequently opens in a new tab. Keep a short-lived hint
// scoped to the email; it has no effect on authentication or authorization.
function emailAuthDestination(requested: unknown): string | null {
  const target = safeAuthDestination(requested)
  return target && (target === '/onboarding' || target.startsWith('/onboarding/')) ? target : authBusinessMenu(requested)
}

type EmailAuthFlow = 'signup' | 'recovery'
const hintLifetime = 24 * 60 * 60 * 1000
type EmailAuthHint = {email: string; menu: string; expiresAt: number}
const emailHintKey = (flow: EmailAuthFlow) => `canje.${flow}-business`

function readEmailHints(key: string): EmailAuthHint[] {
  const hints: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]')
  if (!Array.isArray(hints)) return []
  const now = Date.now()
  return hints.filter(hint => typeof hint?.email === 'string' && typeof hint.menu === 'string' && Number.isFinite(hint.expiresAt) &&
    hint.expiresAt > now && emailAuthDestination(hint.menu) === hint.menu)
}

export function rememberEmailAuthBusiness(flow: EmailAuthFlow, email: string, requested: unknown) {
  const menu = emailAuthDestination(requested)
  const normalized = normalizeSignupEmail(email)
  try {
    const key = emailHintKey(flow)
    const hints = readEmailHints(key).filter(hint => hint.email !== normalized)
    if (menu) hints.push({email: normalized, menu, expiresAt: Date.now() + hintLifetime})
    if (hints.length) window.localStorage.setItem(key, JSON.stringify(hints.slice(-5)))
    else window.localStorage.removeItem(key)
  } catch { /* Email auth remains available without browser storage. */ }
}

export function takeEmailAuthBusiness(flow: EmailAuthFlow, email?: string): string | null {
  if (email) {
    try {
      const key = emailHintKey(flow)
      const normalized = normalizeSignupEmail(email)
      const hints = readEmailHints(key)
      const menu = hints.find(hint => hint.email === normalized)?.menu
      const remaining = hints.filter(hint => hint.email !== normalized)
      if (remaining.length) window.localStorage.setItem(key, JSON.stringify(remaining))
      else window.localStorage.removeItem(key)
      if (menu) return menu
    } catch { /* Ignore unavailable or invalid browser storage. */ }
  }
  // Confirmations initiated before this release may still have the same-tab hint.
  if (flow === 'signup') {
    try {
      const target = window.sessionStorage.getItem('canje.signup-destination')
      window.sessionStorage.removeItem('canje.signup-destination')
      return authBusinessMenu(target)
    } catch { /* No legacy hint. */ }
  }
  return null
}
