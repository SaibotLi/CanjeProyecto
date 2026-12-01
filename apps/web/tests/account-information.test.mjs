import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { AccountInformationPage } from '../src/pages/AccountInformationPage.tsx'
import { resendSignupConfirmation } from '../src/features/auth/authData.ts'
import { isBusinessSlug } from '../src/features/business/businessRoutes.ts'

test('Public account notice is distinct from the commercial privacy page and requires no session', () => {
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(AccountInformationPage)))
  assert.match(html, /Tu cuenta, tus datos y tus puntos/)
  assert.match(html, /reseña en Google Maps es voluntaria/)
  assert.match(html, /href="\/contacto"/)
  assert.match(html, /href="\/privacidad"/)
  assert.equal(isBusinessSlug('terms'), false)
})

test('Resending signup confirmation uses the same exact callback and never user metadata', async () => {
  let args
  const client = { auth: { resend: async value => { args = value; return { error: null } } } }
  await resendSignupConfirmation(client, ' example@example.test ', 'https://cards.example.test')
  assert.deepEqual(args, { type: 'signup', email: 'example@example.test', options: { emailRedirectTo: 'https://cards.example.test/auth/callback' } })
})

test('Configured authentication CAPTCHA token is forwarded to the existing Auth APIs',async()=>{
 const {signUp,requestRecovery,resendSignupConfirmation}=await import('../src/features/auth/authData.ts')
 const calls=[]
 const client={auth:{signUp:async v=>calls.push(v),resetPasswordForEmail:async(email,options)=>calls.push({email,options}),resend:async v=>calls.push(v)}}
 await signUp(client,'person@example.test','password','https://cards.example.test','captcha-test')
 await requestRecovery(client,'person@example.test','https://cards.example.test','captcha-test')
 await resendSignupConfirmation(client,'person@example.test','https://cards.example.test','captcha-test')
 assert.equal(calls.length,3)
 for(const c of calls)assert.equal(c.options.captchaToken,'captcha-test')
})
