import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MarketingPage } from '../src/marketing/MarketingPage.tsx'
import { resolveCommercialLanguage } from '../src/marketing/locale.ts'
import {
  commercialPaths,
  commercialPath,
  marketing,
  pageMetadata,
  contactLink,
} from '../src/marketing/config.ts'
import { isBusinessSlug } from '../src/features/business/businessRoutes.ts'
import {
  measureCommercial,
  setCommercialMeasurementConsent,
} from '../src/marketing/measurement.ts'
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')

test('Commercial URLs use already reserved namespaces, never shadow an allowed tenant', () => {
  for (const path of commercialPaths) {
    assert.equal(commercialPath(path + '/'), path)
    if (path !== '/') assert.equal(isBusinessSlug(path.split('/')[1]), false)
  }
  for (const path of [
    '/valhalla-space',
    '/valhalla-space/admin',
    '/login',
    '/auth/callback',
    '/planes/unknown',
  ])
    assert.equal(commercialPath(path), null)
})
test('WhatsApp destination is exact and encoded; no dispatch, tracking, PII or unsupported channel', () => {
  const url = new URL(contactLink('loyalty'))
  assert.equal(url.origin, 'https://wa.me')
  assert.equal(url.pathname, '/5493455436036')
  assert.match(url.searchParams.get('text'), /Carta \+ Fidelización/)
  assert.equal(url.searchParams.size, 1)
  assert.equal(
    contactLink('demo', { whatsapp: 'javascript:bad', email: '' }),
    null,
  )
  assert.equal(
    contactLink('demo', { whatsapp: '', email: 'bad\n@example.test' }),
    null,
  )
  assert.match(
    contactLink('menu', { whatsapp: '', email: 'hello@example.test' }),
    /^mailto:hello@example.test\?subject=/,
  )
})
test('Commercial pages SSR without Auth, Supabase, profile or browser storage', () => {
  for (const path of commercialPaths) {
    const html = renderToStaticMarkup(
      React.createElement(MarketingPage, { path }),
    )
    assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1)
    assert.match(html, /commercial-main/)
    assert.doesNotMatch(
      html,
      /<form|type="submit"|sb_secret_|service_role|supabase\.co|TobiL8485/i,
    )
  }
  const home = renderToStaticMarkup(React.createElement(MarketingPage))
  for (const text of [
    '15.000',
    '35.000',
    'orientativo',
    'Valhalla Space',
    '/valhalla-space',
    'Premios canjeables',
    'comprobante QR verificable',
    'presentación',
    'Cards',
    'Ver una carta en vivo',
  ])
    assert.ok(home.toLowerCase().includes(text.toLowerCase()), `Missing commercial copy: ${text}`)
  assert.match(home, /Valhalla Space · Vista de su carta digital/i)
  assert.match(home, /\/marketing\/valhalla-portada\.jpg/)
  assert.match(home, /\/marketing\/valhalla-bebidas\.webp/)
  assert.doesNotMatch(home, /menu-real-local\.jpg/)
  assert.equal(marketing.brand, 'Cards')
  assert.match(home, /href="\/valhalla-space"/)
  assert.doesNotMatch(home, /Connected|CanjeProyecto|sin fecha comprometida|premios y canjes todavía no disponibles|sin canjes por el momento|no incluye premios ni canjes/i)
  const loyalty = renderToStaticMarkup(React.createElement(MarketingPage, { path: '/planes/fidelizacion' }))
  assert.match(loyalty, /65 puntos registrados/)
  assert.doesNotMatch(loyalty, /sin fecha comprometida|no incluye premios ni canjes/i)
})
test('Prerendered output has unique metadata, real crawlable text and canonicals on every page', () => {
  const titles = new Set()
  for (const path of commercialPaths) {
    const html = read(
      path === '/' ? '../dist/index.html' : `../dist${path}/index.html`,
    )
    const metadata = pageMetadata(path)
    titles.add(metadata.title)
    assert.equal((html.match(/<title>/g) ?? []).length, 1)
    assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1)
    assert.ok(html.includes(metadata.title))
    assert.ok(html.includes(`href="${new URL(path, marketing.origin).href}"`))
    assert.match(html, /name="robots" content="index,follow"/)
    assert.match(html, /og:image/)
    assert.match(html, /twitter:card/)
    assert.doesNotMatch(
      html,
      /commercial-content|commercial-head|src\/app\/main|registerSW\.js/,
    )
    assert.ok(gzipSync(html).length < 16000, 'HTML must remain small')
  }
  assert.equal(titles.size, commercialPaths.length)
  const app = read('../dist/app.html')
  assert.match(app, /noindex,follow/)
  assert.match(app, /<title>Cards · Cartas digitales<\/title>/)
  assert.equal(JSON.parse(read('../dist/manifest.webmanifest')).short_name, 'Cards')
  assert.doesNotMatch(app, /<h1|class="marketing"|rel="canonical"/)
  assert.match(read('../dist/sitemap.xml'), /planes\/carta-digital/)
  assert.doesNotMatch(
    read('../dist/sitemap.xml'),
    /\/admin|\/profile|valhalla-space/,
  )
  assert.match(
    read('../dist/robots.txt'),
    /Allow: \//,
    'Crawler must see noindex, not be blocked from it',
  )
  assert.equal(
    readFileSync(
      new URL('../public/marketing/social.png', import.meta.url),
    ).readUInt32BE(16),
    1200,
  )
})
test('Vercel static routes and PWA fallback preserve tenant/Auth documents', () => {
  const routes = JSON.parse(read('../vercel.json')).rewrites
  for (const path of commercialPaths)
    assert.equal(
      routes.find((r) => r.source === path)?.destination,
      path === '/' ? '/index.html' : `${path}/index.html`,
    )
  assert.equal(routes.at(-1).destination, '/app.html')
  const sw = read('../dist/sw.js')
  assert.match(sw, /createHandlerBoundToURL\("app\.html"\)/)
  assert.match(sw, /contacto\|privacidad/)
})
test('Vercel response policy protects framing and referrers without breaking the same-origin QR camera', () => {
  const config=JSON.parse(read('../vercel.json'))
  const all=Object.fromEntries(config.headers.find(r=>r.source==='/(.*)').headers.map(h=>[h.key,h.value]))
  assert.equal(all['X-Content-Type-Options'],'nosniff')
  assert.equal(all['X-Frame-Options'],'DENY')
  assert.equal(all['Referrer-Policy'],'no-referrer')
  assert.match(all['Permissions-Policy'],/camera=\(self\)/)
  assert.match(all['Permissions-Policy'],/microphone=\(\)/)
  assert.match(all['Content-Security-Policy'],/frame-ancestors 'none'/)
  assert.match(all['Content-Security-Policy'],/object-src 'none'/)
  assert.match(all['Content-Security-Policy'],/base-uri 'self'/)
  assert.match(all['Content-Security-Policy'],/(?:^|;\s*)script-src 'self' https:\/\/challenges\.cloudflare\.com;/)
  assert.match(all['Content-Security-Policy'],/(?:^|;\s*)form-action 'self'(?:;|$)/)
  assert.equal(all['Cache-Control'],undefined,'Do not set a blanket shared cache policy')
  for(const path of ['/sw.js','/manifest.webmanifest','/app.html']) {
    assert.match(config.headers.find(r=>r.source===path).headers[0].value,/no-cache.*must-revalidate/)
  }
  assert.equal(config.headers.find(r=>r.source==='/auth/:path*').headers[0].value,'private, no-store')
})
test('Measurement stays off by default; opt-in events use only approved nonpersonal dimensions', () => {
  const events = []
  const previousWindow = globalThis.window
  globalThis.window = { dispatchEvent: (event) => events.push(event) }
  try {
    const event = { action: 'contact_open', placement: 'contact', plan: 'menu' }
    measureCommercial(event)
    assert.equal(events.length, 0)
    setCommercialMeasurementConsent(true)
    measureCommercial({
      ...event,
      email: 'must-not-pass',
      url: '?token=must-not-pass',
    })
    assert.equal(events.length, 1)
    assert.deepEqual(events[0].detail, event)
    setCommercialMeasurementConsent(false)
    measureCommercial(event)
    assert.equal(events.length, 1)
  } finally {
    setCommercialMeasurementConsent(false)
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
  }
})

test('Valhalla showcase keeps editorial card and live links outside both screenshots', () => {
  const home = renderToStaticMarkup(React.createElement(MarketingPage))
  assert.match(home, /class="m-phone-stack"><div class="m-phone">.*?<img[^>]+valhalla-portada\.jpg[^>]*\/>\s*<\/div><a class="m-live-link" href="\/valhalla-space">Ver carta en vivo<\/a><\/div><div class="m-editorial">/s)
  assert.match(home, /class="m-demo-frame"><img[^>]+valhalla-bebidas\.webp[^>]*\/>\s*<\/div><a class="m-live-link" href="\/valhalla-space">Abrir carta en vivo<\/a>/s)
  const card = home.match(/class="m-editorial">([\s\S]*?)<\/div><\/div>/)?.[1]
  assert.ok(card)
  assert.doesNotMatch(card, /↗/)
  const css = read('../src/marketing/marketing.css')
  assert.doesNotMatch(css, /\.m-paper\b|\.m-demo-pill\b/)
  assert.match(css, /\.m-showcase\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/)
  assert.match(css, /\.m-showcase\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1\.25fr\) minmax\(0, 1fr\)/)
  assert.doesNotMatch(css, /\.m-live-link\s*\{[^}]*position:\s*absolute/)
})

test('commercial language follows English browser locales and respects an explicit preference', () => {
  assert.equal(resolveCommercialLanguage(null, 'en-US'), 'en')
  assert.equal(resolveCommercialLanguage(null, 'en-GB'), 'en')
  assert.equal(resolveCommercialLanguage('es', 'en-US'), 'es')
  assert.equal(resolveCommercialLanguage('en', 'es-AR'), 'en')
  assert.equal(resolveCommercialLanguage('invalid', 'pt-BR'), 'es')
  assert.equal(resolveCommercialLanguage(null, ''), 'es')
})

test('English commercial pages translate headings, prices and the contact message', () => {
  const headings = ['Your digital QR menu', 'An up-to-date menu', 'Every purchase', 'Meet Cards', 'Privacy, in plain English']
  for (const [index, path] of commercialPaths.entries()) {
    const html = renderToStaticMarkup(React.createElement(MarketingPage, { path, language: 'en' }))
    assert.match(html, /lang="en"/)
    assert.ok(html.includes(headings[index]))
    assert.match(html, /aria-label="English" aria-pressed="true"/)
    assert.doesNotMatch(html, /Probar una carta|Saltar al contenido|Navegación comercial/)
  }
  const home = renderToStaticMarkup(React.createElement(MarketingPage, { language: 'en' }))
  assert.match(home, /15,000/)
  assert.match(home, /Do my customers need an account/)
  const contact = new URL(contactLink('loyalty', undefined, 'en'))
  assert.match(contact.searchParams.get('text'), /interested in Menu \+ Loyalty/)
  assert.match(pageMetadata('/', 'en').title, /Digital QR menus/)
})

test('English commercial links keep direct routes to onboarding and live menus', () => {
  const home = renderToStaticMarkup(React.createElement(MarketingPage, { language: 'en' }))
  assert.match(home, /href="\/onboarding">Try a menu/)
  assert.match(home, /href="\/onboarding\/menu">Try Digital Menu/)
  assert.match(home, /href="\/onboarding\/loyalty">Try Menu \+ Loyalty/)
  assert.match(home, /href="\/valhalla-space">See a live menu/)
  assert.match(home, /href="\/valhalla-space">View live menu/)
  assert.match(home, /href="\/valhalla-space">Open the live menu/)
  assert.match(home, /href="\/valhalla-space"[\s\S]*?See the live menu/)
  const sw = read('../dist/sw.js')
  assert.match(sw, /sw\\\.js/)
})
