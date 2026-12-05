import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { AppDatabase } from './databaseContract'
import { readSupabaseEnvironment } from './env'
import { isGoogleOAuthPath } from '../features/auth/googleOAuth'

let browserClient: SupabaseClient<AppDatabase> | undefined

export const browserAuthOptions = {
  flowType: 'implicit', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, debug: false,
} as const

export function authOptionsForDocument(pathname: string) {
  if (!isGoogleOAuthPath(pathname)) return browserAuthOptions
  return { ...browserAuthOptions, flowType: 'pkce', detectSessionInUrl: false } as const
}

/** The only browser client; SDK owns persistence, refresh and URL tokens. */
export function getSupabaseClient(): SupabaseClient<AppDatabase> {
  if (!browserClient) {
    const { url, publishableKey } = readSupabaseEnvironment()
    browserClient = createClient<AppDatabase>(url, publishableKey, {
      auth: authOptionsForDocument(window.location.pathname),
    })
  }
  return browserClient
}
