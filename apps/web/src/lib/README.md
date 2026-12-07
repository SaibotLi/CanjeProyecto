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

- Deploy the `google-userinfo` Edge Function. In Supabase Auth add a manual OAuth2 provider with identifier `custom:cards-google`, Google's web client credentials, authorization URL `https://accounts.google.com/o/oauth2/v2/auth`, token URL `https://oauth2.googleapis.com/token`, and UserInfo URL `https://<project-ref>.supabase.co/functions/v1/google-userinfo`. Set scopes `openid`, `email`, `profile`, and keep Google's upstream PKCE enabled if offered. Register the exact callback shown for the custom provider in Google Cloud.
- Before enabling the frontend flag, confirm the built-in `google` provider is disabled so every Google sign-in goes through the UserInfo check. The function rejects Google identities with third-party email addresses that Google does not host. Those users can continue using email and password. Keep email confirmation enabled and the default account-linking domain so the custom provider can reuse the existing Supabase user.
- `VITE_GOOGLE_AUTH_ENABLED` defaults to off. Use it only with an isolated Auth project until verified Google accounts preserve the same UUID and the provider can safely handle non-authoritative email addresses and duplicate signup responses.
- The Google start and callback are full-page routes. The singleton uses PKCE only in those documents and automatic URL session detection is disabled there. The callback validates a short-lived, single-use attempt in the originating tab before exchanging the code through Supabase. Normal app loads, email confirmation and password recovery still use implicit. The app redirects after the existing profile and assurance checks.
- Configure the Google redirect to Supabase's provider callback. Configure the Supabase return to the app's `/auth/oauth/callback` and verify it preserves the attempt query parameter on the actual staging origin, including cancellation. Keep the original email redirects. Never put Google credentials in a Vite variable.
- The Vite flag controls the button and callback screens. The provider toggle in Supabase controls whether Auth accepts Google sign-in. Validate the provider in isolated Auth before enabling public traffic. Check the UUID before and after signing in with Google for an existing confirmed email account, confirm that a new Google account gets one profile and one welcome award, and verify that duplicate password signup does not disclose the account at the Auth endpoint. Include an external Google Account whose email is neither Gmail nor Google Workspace. Google can report that email as verified without being authoritative for it. A Before User Created hook only covers new users and cannot serve as a policy for linking existing identities.

### Cards production domain and transactional mail

- Vercel redirects `cards.com.ar` to `https://www.cards.com.ar`. Use the www origin in Supabase Site URL and in Google Auth Platform. Keep exact Supabase redirects for `/auth/callback`, `/auth/recovery` and `/auth/oauth/callback` on that origin. Keep the old email return URLs while older links or deployments still need them.
- Resend uses `auth.cards.com.ar` for transactional mail, with Vercel DNS managing its records. Use the sender name `Cards` and address `cuentas@auth.cards.com.ar`. This is a sending address. Zoho can handle incoming mail on the root domain independently.
- Once Resend reports the domain as verified, set Supabase Auth custom SMTP to `smtp.resend.com`, port `587`, username `resend` and a sending-only Resend API key scoped to the verified subdomain. Enter the key directly in Supabase Auth SMTP settings. Disable click tracking for authentication links. Verify signup, resend and recovery with a non-team inbox before relying on SMTP in production.
- For Google Auth Platform use a Web application client, Testing with named test users, authorized origin `https://www.cards.com.ar` and Google redirect URI `https://liojmtsopplgzderrrqi.supabase.co/auth/v1/callback` for the Hosted project. Use a separate OAuth client and Supabase project for validation. Complete the branding and explain the account data used by Google sign-in in the privacy policy before publishing. Keep Google disabled in production until matching identities preserve UUID and existing permissions, registrations do not expose account existence, and the handling of Google accounts with non-authoritative external emails is verified before linking.
