import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createAuthStore, initialAuthState, sessionTransition, authGate, needsMfa } from '../src/features/auth/sessionStore.ts'
import { mapProfile, updateDisplayName, signUp, requestRecovery, authMessage, isExistingSignup, normalizeSignupEmail, verifyTotp, totpQrSource } from '../src/features/auth/authData.ts'
import { AuthContext } from '../src/features/auth/authContext.ts'
import { AuthRequired } from '../src/features/auth/AuthRequired.tsx'
import { AuthPage } from '../src/pages/AuthPage.tsx'
import { AuthCallbackPage } from '../src/pages/AuthCallbackPage.tsx'
import { RecoveryPage } from '../src/pages/RecoveryPage.tsx'
import { mfaLoginDestination, normalLoginDestination, rememberEmailAuthBusiness, safeAuthDestination, takeEmailAuthBusiness } from '../src/features/auth/authNavigation.ts'
import { createClient } from '@supabase/supabase-js'
import { authOptionsForDocument } from '../src/lib/supabase.ts'
import { beginGoogleSignIn, finishGoogleSignIn, googleCallbackPath, googleStartPath, prepareGoogleSignIn } from '../src/features/auth/googleOAuth.ts'
import { memoryStorage, sdkWindow } from './auth-browser-fixture.mjs'
import { googleUserInfoHandler } from '../../../supabase/functions/google-userinfo/handler.ts'

test('Google UserInfo only forwards authoritative, verified identities to Supabase', async () => {
  const request = new Request('https://edge.example.test/google-userinfo', { headers: { Authorization: 'Bearer google-fixture' } })
  const claims = { sub: 'google-subject', email_verified: true, name: 'Cards Test', role: 'admin' }
  const respond = extras => async (url, options) => {
    assert.equal(url, 'https://openidconnect.googleapis.com/v1/userinfo')
    assert.equal(options.headers.Authorization, 'Bearer google-fixture')
    assert.equal(options.redirect, 'error')
    return Response.json({ ...claims, ...extras })
  }

  for (const identity of [{ email: 'test@gmail.com' }, { email: 'T.est+cards@googlemail.com' }, { email: 'test@acme.test', hd: 'acme.test' }]) {
    const response = await googleUserInfoHandler(request, respond(identity))
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    assert.deepEqual(await response.json(), { sub: claims.sub, email: normalizeSignupEmail(identity.email), email_verified: true, name: claims.name })
  }
  for (const identity of [
    { email: 'test@external.test' }, { email: 'test@external.test', hd: '' },
    { email: 'test@gmail.com', email_verified: false }, { email: 'test@gmail.com', email_verified: 'true' },
    { email: 'test@gmail.com', sub: '' }, { email: 'test@gmail.com@other.test', hd: 'other.test' },
  ]) assert.equal((await googleUserInfoHandler(request, respond(identity))).status, 403)

  assert.equal((await googleUserInfoHandler(new Request(request.url))).status, 401)
  assert.equal((await googleUserInfoHandler(new Request(request.url, { method: 'POST' }))).status, 405)
  assert.equal((await googleUserInfoHandler(request, async () => new Response(null, { status: 401 }))).status, 401)
  assert.equal((await googleUserInfoHandler(request, async () => { throw new Error('offline') })).status, 502)
})

test('Google uses PKCE in its own documents and keeps email callbacks implicit', () => {
  for (const path of [googleStartPath, googleCallbackPath]) {
    assert.equal(authOptionsForDocument(path).flowType, 'pkce')
    assert.equal(authOptionsForDocument(path).detectSessionInUrl, false)
  }
  for (const path of ['/login', '/auth/callback', '/auth/recovery']) {
    assert.equal(authOptionsForDocument(path).flowType, 'implicit')
    assert.equal(authOptionsForDocument(path).detectSessionInUrl, true)
  }
})

test('Google starts with a real SDK challenge and exchanges only the matching attempt once', async () => {
  const browser = sdkWindow('http://127.0.0.1:5173/auth/oauth/start')
  let authorizationUrl
  globalThis.window.crypto = globalThis.crypto
  globalThis.window.sessionStorage = memoryStorage()
  globalThis.window.location.replace = url => { authorizationUrl = new URL(url) }
  const client = createClient('http://127.0.0.1:54321', 'fixture-key', {
    auth: { ...authOptionsForDocument(googleStartPath), storage: memoryStorage() },
  })
  let exchanges = 0
  const callbackClient = { auth: {
    exchangeCodeForSession: async () => {
      exchanges++
      return { data: { session: { user: { id: 'same-user' } } }, error: null }
    },
  } }
  try {
    const begin = async target => {
      prepareGoogleSignIn(target)
      await beginGoogleSignIn(client)
      const redirect = new URL(authorizationUrl.searchParams.get('redirect_to'))
      assert.equal(redirect.pathname, googleCallbackPath)
      redirect.searchParams.set('code', 'test-code')
      return redirect
    }
    const valid = await begin('/valhalla-space/operar#purchase-inbox')
    assert.equal(authorizationUrl.searchParams.get('provider'), 'custom:cards-google')
    assert.equal(authorizationUrl.searchParams.get('code_challenge_method'), 's256')
    assert.match(authorizationUrl.searchParams.get('code_challenge'), /^[A-Za-z0-9_-]{43}$/)
    assert.deepEqual(await finishGoogleSignIn(callbackClient, valid), { userId: 'same-user', returnTo: '/valhalla-space/operar#purchase-inbox' })
    await assert.rejects(finishGoogleSignIn(callbackClient, valid))

    const differentAttempt = await begin('/profile')
    differentAttempt.searchParams.set('attempt', 'other-attempt')
    await assert.rejects(finishGoogleSignIn(callbackClient, differentAttempt))

    const cancel = await begin('/profile')
    cancel.searchParams.delete('code')
    cancel.searchParams.set('error', 'access_denied')
    await assert.rejects(finishGoogleSignIn(callbackClient, cancel))

    const external = await begin('https://example.test')
    assert.equal((await finishGoogleSignIn(callbackClient, external)).returnTo, null)
    assert.equal(exchanges, 2)
  } finally {
    await client.auth.dispose()
    browser.close()
  }
})

test('normal login returns configured customers home; missing names go to profile', () => {
  assert.equal(normalLoginDestination('S3D Interno'), '/')
  for (const name of [null, undefined, '', '   ']) assert.equal(normalLoginDestination(name), '/profile')
  assert.equal(normalLoginDestination('Configured', '/points'), '/points')
  assert.equal(normalLoginDestination('Configured', '/admin/products'), '/admin/products')
  assert.equal(normalLoginDestination('Configured', '/platform'), '/platform')
  assert.equal(normalLoginDestination('Configured', '/profile'), '/profile')
})

test('login return intent accepts only known exact local routes, never tokens or redirects', () => {
  for (const target of ['https://example.test', '//example.test', '/\\example.test', '/login', '/auth/callback', '/auth/recovery', '/admin?next=https://example.test', '/points#token', '/points/../profile', {}, 1, null]) {
    assert.equal(safeAuthDestination(target), null)
    assert.equal(normalLoginDestination('Configured', target), '/')
  }
})

test('MFA keeps the existing Platform continuation and safely carries other login destinations', () => {
  assert.equal(mfaLoginDestination('/platform'), '/auth/mfa?continue=platform')
  assert.equal(mfaLoginDestination('/'), '/auth/mfa?returnTo=%2F')
  assert.equal(mfaLoginDestination('/points'), '/auth/mfa?returnTo=%2Fpoints')
  assert.equal(mfaLoginDestination('//example.test'), '/auth/mfa?returnTo=%2Fprofile')
})

test('email flows keep the originating menu across tabs and consume it only for that account', () => {
  const previous = globalThis.window
  const localStorage = memoryStorage()
  globalThis.window = {localStorage, sessionStorage:memoryStorage()}
  try {
    rememberEmailAuthBusiness('signup', 'test.name+new@gmail.com', '/valhalla-space')
    rememberEmailAuthBusiness('signup', 'otra@example.test', '/cafe-demo/points')
    rememberEmailAuthBusiness('recovery', 'testname@gmail.com', '/cafe-demo')
    globalThis.window = {localStorage, sessionStorage:memoryStorage()}
    assert.equal(takeEmailAuthBusiness('signup', 'desconocido@example.test'), null)
    assert.equal(takeEmailAuthBusiness('signup', 'testname@gmail.com'), '/valhalla-space')
    assert.equal(takeEmailAuthBusiness('signup', 'testname@gmail.com'), null)
    assert.equal(takeEmailAuthBusiness('signup', 'otra@example.test'), '/cafe-demo')
    assert.equal(takeEmailAuthBusiness('recovery', 'testname@gmail.com'), '/cafe-demo')
    rememberEmailAuthBusiness('signup', 'testname@gmail.com', '//other.example')
    assert.equal(takeEmailAuthBusiness('signup', 'testname@gmail.com'), null)
    globalThis.window.sessionStorage.setItem('canje.signup-destination', '/valhalla-space/points')
    assert.equal(takeEmailAuthBusiness('signup', 'testname@gmail.com'), '/valhalla-space')
  } finally {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  }
})

test('only duplicate email signup errors share the generic confirmation response', () => {
  assert.equal(isExistingSignup({ code: 'user_already_exists' }), true)
  assert.equal(isExistingSignup({ code: 'email_exists' }), true)
  for (const error of [null, {}, { code: 'weak_password' }, { code: 'captcha_failed' }]) {
    assert.equal(isExistingSignup(error), false)
  }
})

const session = id => ({ user: { id, email: `${id}@example.test` } })
const row = id => ({ id, display_name: id, created_at: '2026-10-05', updated_at: '2026-10-05' })
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r }); return { promise, resolve } }
function harness() {
  let callback
  let unsubscribed = 0
  const reads = []
  const client = {
    auth: { onAuthStateChange(fn) { callback = fn; return { data: { subscription: { unsubscribe() { unsubscribed++ } } } } },
      initialize: async () => ({ error: null }), signOut: async () => ({ error: null }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null }) } },
    from: () => ({ select: () => ({ eq: (_field, id) => ({ single: () => { const d = deferred(); reads.push({ id, ...d }); return d.promise } }) }) }),
  }
  return { client, reads, event: (event, value) => callback(event, value), unsubscribed: () => unsubscribed }
}
test('initial/loading/anonymous/self-only gates have no authority role', () => {
  assert.equal(authGate(initialAuthState), 'loading')
  assert.equal(authGate({ ...initialAuthState, initializing: false }), 'login')
  assert.equal(authGate({ ...initialAuthState, initializing: false, session: session('A') }), 'allowed')
  assert.equal(authGate({ ...initialAuthState, initializing: false, unavailable: true }), 'unavailable')
  assert.equal(needsMfa({ currentLevel: 'aal1', nextLevel: 'aal2' }), true)
  assert.equal(needsMfa({ currentLevel: 'aal2', nextLevel: 'aal2' }), false)
  assert.equal(needsMfa(null), false)
})
test('events update session; logout and A→B clear private data synchronously', () => {
  const a = { ...sessionTransition(initialAuthState, 'SIGNED_IN', session('A')), profile: mapProfile(row('A'), 'A') }
  const b = sessionTransition(a, 'SIGNED_IN', session('B'))
  assert.equal(b.profile, null)
  assert.equal(b.assurance, null)
  assert.equal(sessionTransition(a, 'SIGNED_OUT', null).profile, null)
  assert.equal(sessionTransition(a, 'TOKEN_REFRESHED', session('A')).session.user.id, 'A')
  assert.equal(sessionTransition(a, 'USER_UPDATED', session('A')).profile.id, 'A')
  const recovery = sessionTransition(a, 'PASSWORD_RECOVERY', session('A'))
  assert.ok(recovery.recovery)
  assert.ok(sessionTransition(recovery, 'INITIAL_SESSION', session('A')).recovery)
  assert.equal(sessionTransition(recovery, 'SIGNED_IN', session('B')).recovery, false)
  assert.equal(sessionTransition(recovery, 'SIGNED_OUT', null).recovery, false)
})
test('store subscription + deferred profiles discard late A responses after B login', async () => {
  const h = harness(), store = createAuthStore(h.client)
  store.connect(); h.event('INITIAL_SESSION', session('A'))
  await delay(10)
  assert.equal(store.getSnapshot().initializing, false)
  h.event('SIGNED_OUT', null); h.event('SIGNED_IN', session('B'))
  assert.equal(store.getSnapshot().profile, null)
  await delay(10)
  for (const r of h.reads.filter(r => r.id === 'B')) r.resolve({ data: row('B'), error: null })
  await delay(10)
  for (const r of h.reads.filter(r => r.id === 'A')) r.resolve({ data: row('A'), error: null })
  await delay(10)
  assert.equal(store.getSnapshot().profile.id, 'B')
  store.disconnect(); assert.equal(h.unsubscribed(), 1)
})
test('logout hides private state before network; failure is explicit and retryable', async () => {
  const h = harness(), pending = deferred()
  h.client.auth.signOut = () => pending.promise
  const store = createAuthStore(h.client)
  store.connect(); h.event('INITIAL_SESSION', session('A'))
  await delay(5)
  const logout = store.signOut()
  assert.equal(store.getSnapshot().session, null)
  assert.equal(store.getSnapshot().profile, null)
  h.event('SIGNED_IN', session('A')) // cannot resurrect A during logout
  assert.equal(store.getSnapshot().session, null)
  pending.resolve({ error: { code: 'network_error' } })
  await assert.rejects(logout)
  assert.equal(store.getSnapshot().logoutError, true)
  h.event('TOKEN_REFRESHED', session('A'))
  assert.equal(store.getSnapshot().session, null, 'Failed logout cannot resurrect the hidden identity')
  h.client.auth.signOut = async () => ({ error: null })
  await store.signOut(); assert.equal(store.getSnapshot().logoutError, false)
  store.disconnect()
})
test('malformed callback with prior login stays rejected after reconnect/URL cleanup', async () => {
  const previous = globalThis.window
  globalThis.window = { location: { pathname: '/auth/callback', hash: '#malformed' }, history: { state: null, replaceState() { globalThis.window.location.hash = '' } } }
  const h = harness(), store = createAuthStore(h.client)
  try {
    store.connect(); h.event('INITIAL_SESSION', session('A')); await delay(10)
    assert.equal(store.getSnapshot().callbackAccepted, false)
    store.disconnect(); store.connect(); h.event('INITIAL_SESSION', session('A')); await delay(10)
    assert.equal(store.getSnapshot().callbackAccepted, false)
  } finally { store.disconnect(); if (previous === undefined) delete globalThis.window; else globalThis.window = previous }
})
test('profile mapper never copies email/metadata; UPDATE contains only display_name and own id', async () => {
  assert.deepEqual(Object.keys(mapProfile(row('A'), 'A')), ['id', 'displayName', 'createdAt', 'updatedAt'])
  assert.throws(() => mapProfile(row('A'), 'B'))
  let payload, filter
  const client = { from: table => { assert.equal(table, 'profiles'); return { update(value) { payload = value; return { eq(field, id) { filter = [field, id]; return { select: () => ({ single: async () => ({ data: { ...row(id), display_name: value.display_name }, error: null }) }) } } } } } } }
  assert.equal((await updateDisplayName(client, 'A', ' Alice ')).displayName, 'Alice')
  assert.deepEqual(payload, { display_name: 'Alice' }); assert.deepEqual(filter, ['id', 'A'])
  assert.equal((await updateDisplayName(client, 'A', ' ')).displayName, null)
  assert.equal((await updateDisplayName(client, 'A', 'x'.repeat(20))).displayName.length, 20)
  payload = undefined
  await assert.rejects(() => updateDisplayName(client, 'A', 'x'.repeat(21)), /hasta 20 caracteres/)
  assert.equal(payload, undefined, 'Reject before requesting a DB write')
})
test('signup confirmation state and recovery use exact redirects with no user metadata', async () => {
  let signup, recovery
  const client = { auth: { signUp: async value => { signup = value; return { data: { session: null }, error: null } }, resetPasswordForEmail: async (email, options) => { recovery = { email, options }; return { error: null } } } }
  assert.equal((await signUp(client, ' a@example.test ', 'ephemeral', 'http://127.0.0.1:5173')).data.session, null)
  assert.deepEqual(Object.keys(signup.options), ['emailRedirectTo'])
  assert.equal(signup.options.emailRedirectTo, 'http://127.0.0.1:5173/auth/callback')
  await requestRecovery(client, ' a@example.test ', 'http://127.0.0.1:5173')
  assert.equal(recovery.options.redirectTo, 'http://127.0.0.1:5173/auth/recovery')
})
test('MFA verifies real challenge contract; errors cannot promote a session', async () => {
  const calls = []
  const client = { auth: { mfa: { challenge: async p => { calls.push(p); return { data: { id: 'challenge' }, error: null } }, verify: async p => { calls.push(p); return { error: null } } } } }
  await verifyTotp(client, 'factor', '123456')
  assert.deepEqual(calls, [{ factorId: 'factor' }, { factorId: 'factor', challengeId: 'challenge', code: '123456' }])
  await assert.rejects(() => verifyTotp(client, 'factor', 'bad'))
  client.auth.mfa.verify = async () => ({ error: { code: 'mfa_verification_failed' } })
  await assert.rejects(() => verifyTotp(client, 'factor', '123456'))
})
const markup = (element, overrides = {}) => renderToStaticMarkup(React.createElement(MemoryRouter, null,
  React.createElement(AuthContext.Provider, { value: { ...initialAuthState, initializing: false, ...overrides, store: { getClient() {} } } }, element)))
test('guard/callback/recovery SSR: no private content or password form without valid context', () => {
  const privateContent = React.createElement(AuthRequired, null, React.createElement('span', null, 'private-value'))
  assert.ok(!markup(privateContent).includes('private-value'))
  assert.ok(markup(privateContent, { session: session('A') }).includes('private-value'))
  assert.ok(markup(React.createElement(AuthCallbackPage)).includes('Revisá el enlace'))
  assert.ok(!markup(React.createElement(RecoveryPage), { session: session('A') }).includes('type="password"'))
  assert.ok(markup(React.createElement(RecoveryPage), { session: session('A'), recovery: true }).includes('new-password'))
  assert.ok(!markup(React.createElement(RecoveryPage), { session: session('A'), recovery: true, linkError: true }).includes('type="password"'))
})
test('TOTP QR raw SDK SVG is encoded without URL fragments or external resources', () => {
  const qr = totpQrSource('data:image/svg+xml;utf-8,<svg><path fill="#fff"/></svg>')
  assert.ok(qr.includes('%23fff')); assert.ok(!qr.includes('#'))
  assert.throws(() => totpQrSource('https://example.test/image'))
})
test('auth forms semantic labels/autocomplete/loading and consistent safe errors', () => {
  const login = markup(React.createElement(AuthPage, { mode: 'login' }))
  assert.ok(login.includes('for="email-login"')); assert.ok(login.includes('autoComplete="current-password"'))
  const register = markup(React.createElement(AuthPage, { mode: 'register' }))
  assert.ok(register.includes('autoComplete="new-password"')); assert.ok(register.includes('password-confirmation'))
  assert.ok(!markup(React.createElement(AuthPage, { mode: 'login' }), { initializing: true }).includes('type="password"'))
  assert.ok(!authMessage({ message: 'sensitive secret', code: 'unknown' }).includes('sensitive'))
  assert.ok(authMessage({ code: 'invalid_credentials' }).includes('no son correctos'))
  assert.ok(authMessage({ code: 'otp_expired' }).includes('enlace'))
})
test('normalizeSignupEmail canonicalizes Gmail dots, +aliases, and googlemail.com', async () => {
  const { normalizeSignupEmail } = await import('../src/features/auth/authData.ts')
  assert.equal(normalizeSignupEmail('  U.su.ario+promo@Gmail.com '), 'usuario@gmail.com')
  assert.equal(normalizeSignupEmail('nombre.apellido+1@googlemail.com'), 'nombreapellido@gmail.com')
  assert.equal(normalizeSignupEmail('nombre.apellido+tag@outlook.com'), 'nombre.apellido+tag@outlook.com')
})
