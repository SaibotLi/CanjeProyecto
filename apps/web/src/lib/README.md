# Cliente compartido — Tasks 2D/2E/2F

env.ts valida lazy URL + publishable key antes del único cliente browser tipado Database.
SDK 2.117.2 fijado, chunk dinámico iniciado en bootstrap antes de consumidores/listeners.
2E: flowType=implicit, persistSession/autoRefreshToken/detectSessionInUrl=true, debug=false.
SDK administra storage/refresh/fragment; sin copia manual de JWT. Sin env, cuenta no disponible
y Carta error controlado. AuthProvider/sessionStore en features/auth, query/mapper en
features/menu; cards no importan tipos DB. No secretos, Auth Admin API ni economía.
2F usa este mismo singleton en features/authority/admin; filtro membership self, contexto tenant
por DB, whitelist de catálogo y upload nuevo sin metadata/overwrite/delete. Sin private REST.
A-S2-006 APPROVED incorpora únicamente RPC pública booleana self sin AAL y vista
Platform read-only con MFA SDK separado. Config y SDK de 2E intactos; sin autoridad durable.

## Auth hardening rollout (2026-12-01)
- Set VITE_TURNSTILE_SITE_KEY in Vercel only after creating the Turnstile widget for the production hostname. Configure the matching secret in Supabase Auth CAPTCHA settings, never in VITE_ variables. Deploy and enable together; test sign-in, signup, recovery and resend. CSP permits the official challenge script and frame origin. Without a configured public site key, the UI does not load the third-party script.
- Purchase/redemption CAPTCHA is not enabled: it needs an authoritative server-side verification endpoint and a corresponding RPC contract. A browser-only challenge would not protect those operations.
- A global PKCE change remains out of scope. The existing email callback checks the implicit fragment and recovery requires PASSWORD_RECOVERY. Before switching that flow, preserve direct/malformed callback denial, old email links, signup return intent and recovery event handling. Test same-browser and cross-device email links, expired/reused links, existing sessions, MFA, refresh and sign-out. See https://supabase.com/docs/guides/auth/sessions/pkce-flow.

### Google OAuth staging

- `VITE_GOOGLE_AUTH_ENABLED` defaults to off. Use it only with an isolated Auth project until verified Google accounts preserve the same UUID and the provider can safely handle non-authoritative email addresses and duplicate signup responses.
- The Google start and callback are full-page routes. The singleton uses PKCE only in those documents and automatic URL session detection is disabled there. The callback validates a short-lived, single-use attempt in the originating tab before exchanging the code through Supabase. Normal app loads, email confirmation and password recovery still use implicit. The app redirects after the existing profile and assurance checks.
- Configure the Google redirect to Supabase's provider callback. Configure the Supabase return to the app's `/auth/oauth/callback` and verify it preserves the attempt query parameter on the actual staging origin, including cancellation. Keep the original email redirects. Never put Google credentials in a Vite variable.
