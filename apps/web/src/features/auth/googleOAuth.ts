import type { AppClient } from './authData'
import { safeAuthDestination } from './authNavigation'

export const googleStartPath = '/auth/oauth/start'
export const googleCallbackPath = '/auth/oauth/callback'
const googleProvider = 'custom:cards-google'
const pendingKey = 'canje.google-oauth'
const maxAge = 10 * 60 * 1000
const nonceFormat = /^[a-f0-9-]{36}$/

type GoogleIntent = { nonce: string; createdAt: number; returnTo: string | null }
type PendingGoogleIntent = GoogleIntent & { phase: 'start' | 'callback' }

export function isGoogleOAuthPath(pathname: string): boolean {
  return pathname === googleStartPath || pathname === googleCallbackPath
}

export function prepareGoogleSignIn(returnTo: unknown) {
  const intent: PendingGoogleIntent = {
    nonce: window.crypto.randomUUID(),
    createdAt: Date.now(),
    returnTo: safeAuthDestination(returnTo),
    phase: 'start',
  }
  window.sessionStorage.setItem(pendingKey, JSON.stringify(intent))
}

function takeIntent(phase: PendingGoogleIntent['phase']): GoogleIntent {
  const value = window.sessionStorage.getItem(pendingKey)
  window.sessionStorage.removeItem(pendingKey)
  const pending: Partial<PendingGoogleIntent> | null = value && JSON.parse(value)
  if (
    !pending || pending.phase !== phase || typeof pending.nonce !== 'string' ||
    !nonceFormat.test(pending.nonce) || !Number.isFinite(pending.createdAt) ||
    typeof pending.createdAt !== 'number'
  ) throw new Error('Intento de Google no disponible.')
  const age = Date.now() - pending.createdAt
  if (age < 0 || age > maxAge) throw new Error('Intento de Google vencido.')
  return { nonce: pending.nonce, createdAt: pending.createdAt, returnTo: safeAuthDestination(pending.returnTo) }
}

export async function beginGoogleSignIn(client: AppClient, onReturnTo?: (target: string | null) => void) {
  const intent = takeIntent('start')
  onReturnTo?.(intent.returnTo)
  const redirect = new URL(googleCallbackPath, window.location.origin)
  redirect.searchParams.set('attempt', intent.nonce)
  const { data, error } = await client.auth.signInWithOAuth({
    provider: googleProvider,
    options: { redirectTo: redirect.href, skipBrowserRedirect: true },
  })
  if (error || !data.url) throw new Error('Inicio de Google no disponible.')
  // The client for this document must generate its own PKCE verifier.
  if (!new URL(data.url).searchParams.has('code_challenge')) throw new Error('Falta la prueba PKCE.')
  const pending: PendingGoogleIntent = { ...intent, phase: 'callback' }
  window.sessionStorage.setItem(pendingKey, JSON.stringify(pending))
  window.location.replace(data.url)
}

export async function finishGoogleSignIn(client: AppClient, url: URL, onReturnTo?: (target: string | null) => void) {
  const intent = takeIntent('callback')
  onReturnTo?.(intent.returnTo)
  const attempts = url.searchParams.getAll('attempt')
  const codes = url.searchParams.getAll('code')
  if (
    url.pathname !== googleCallbackPath || url.origin !== window.location.origin || url.hash ||
    attempts.length !== 1 || attempts[0] !== intent.nonce || codes.length !== 1 || !codes[0] ||
    [...url.searchParams.keys()].some(key => key !== 'attempt' && key !== 'code')
  ) throw new Error('Retorno de Google no disponible.')
  const { data, error } = await client.auth.exchangeCodeForSession(codes[0])
  if (error || !data.session) throw new Error('Sesión de Google no disponible.')
  return { userId: data.session.user.id, returnTo: intent.returnTo }
}
