import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { CreateBusinessPage } from '../src/pages/CreateBusinessPage.tsx'
import { removeDraftCategory } from '../src/features/onboarding/categoryRemoval.ts'
import { menuDraftImportIssue, parseMenuDraft, serializeMenuDraft, shouldConfirmDraftReplacement, saveMenuDraft } from '../src/features/onboarding/menuDraft.ts'

import { duplicateDraftProduct, filterDraftCatalog } from '../src/features/onboarding/catalogActions.ts'
import { themeAccents, themePresets } from '../src/features/business/themeCatalog.ts'

const categories = [{ id: 'a', displayOrder: 0 }, { id: 'b', displayOrder: 1 }, { id: 'c', displayOrder: 2 }]
const products = [{ id: 'p', categoryId: 'a' }, { id: 'q', categoryId: 'b' }]

test('category removal moves products to the selected destination and keeps their identities', () => {
  const result = removeDraftCategory(categories, products, 'a', 'c')
  assert.deepEqual(result.categories, [{ id: 'b', displayOrder: 0 }, { id: 'c', displayOrder: 1 }])
  assert.deepEqual(result.products, [{ id: 'p', categoryId: 'c' }, { id: 'q', categoryId: 'b' }])
  assert.equal(products[0].categoryId, 'a')
})

test('category removal can delete its own products, but cannot delete the last category or move to an invalid destination', () => {
  assert.deepEqual(removeDraftCategory(categories, products, 'a', null).products, [products[1]])
  assert.equal(removeDraftCategory([categories[0]], products, 'a', null), null)
  assert.equal(removeDraftCategory(categories, products, 'a', 'a'), null)
})

test('backup round trip accepts old drafts and preserves explicit photos and empty catalogs', () => {
  const old = { version: 1, name: 'Casa', tagline: '', theme: { template: 'sand' }, categories: ['Comidas'],
    products: [{ name: 'Pizza', description: '', price: 1200, featured: false, category: 1 }] }
  assert.deepEqual(parseMenuDraft(serializeMenuDraft(old)), old)
  const next = { ...old, products: [{ ...old.products[0], previewImage: '/menu-library/pizza.webp' }] }
  assert.deepEqual(parseMenuDraft(serializeMenuDraft(next)), next)
  assert.deepEqual(parseMenuDraft(serializeMenuDraft({ ...old, products: [] })).products, [])
  assert.throws(() => parseMenuDraft(serializeMenuDraft({ ...old, categories: [] })))
  assert.throws(() => parseMenuDraft(serializeMenuDraft({ ...old, products: [{ ...old.products[0], category: 2 }] })))
})

test('the editor renders four panels, persistent preview, and responsive editor controls', () => {
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(CreateBusinessPage)))
  for (const name of ['Local', 'Carta', 'Estilo', 'Activar']) assert.match(html, new RegExp('id="demo-tab-' + name + '"'))
  assert.match(html, /class="demo-action-secondary demo-mobile-toggle"/)
  assert.match(html, /data-device="phone"/)
  assert.match(html, /Ver detalles de Pizza de muzzarella/)
  assert.match(html, /Editar Pizza de muzzarella/)
  assert.doesNotMatch(html, /Casa Oliva|Cocina de barrio/)
  assert.match(html, /<h1>Tu comercio<\/h1>/)
  assert.match(html, /Ver carta/)
  assert.match(html, /Tamaño de vista previa/)
  assert.match(html, /Activar por WhatsApp/)
  assert.equal((html.match(/class="business-theme demo-menu"/g) ?? []).length, 1)
  const css = readFileSync(new URL('../src/pages/business-demo.css', import.meta.url), 'utf8')
  assert.match(css, /grid-template-columns: minmax\(0, 44fr\) minmax\(0, 56fr\)/)
  assert.match(css, /@media \(max-width: 900px\)/)
  assert.match(css, /data-preview-only=true.*\.demo-preview/)
})

test('catalog search matches product and category names without accents', () => {
  const groups = [{ id: 'a', name: 'Platos' }, { id: 'b', name: 'Cafetería' }]
  const entries = [
    { id: '1', categoryId: 'a', name: 'Canelones' },
    { id: '2', categoryId: 'b', name: 'Croissant' },
    { id: '3', categoryId: 'b', name: 'Café con leche' },
  ]
  assert.deepEqual(filterDraftCatalog(groups, entries, ' CAFE ').flatMap(group => group.visibleItems), entries.slice(1))
  assert.deepEqual(filterDraftCatalog(groups, entries, 'canel').flatMap(group => group.visibleItems), entries.slice(0, 1))
  assert.deepEqual(filterDraftCatalog(groups, entries, 'mate'), [])
  assert.deepEqual(filterDraftCatalog(groups, entries, '').flatMap(group => group.visibleItems), entries)
  assert.deepEqual(filterDraftCatalog(groups, entries, 'mate', '3').flatMap(group => group.visibleItems), entries.slice(2))
})

test('duplicating keeps the catalog data in a new editable, non-featured item', () => {
  const item = { id: '1', displayOrder: 0, name: 'Café', description: 'Con leche', price: 2400,
    categoryId: 'bebidas', imageUrl: '/menu-library/cafe.webp', isFeatured: true }
  assert.deepEqual(duplicateDraftProduct(item, '2', 1), { ...item, id: '2', displayOrder: 1, name: 'Café (copia)', isFeatured: false })
  assert.equal(duplicateDraftProduct({ ...item, name: 'A'.repeat(80) }, '2', 1).name.length, 80)
})

test('replacement requires confirmation for a saved or edited draft including a local logo', () => {
  const original = { version: 1, name: 'Casa', tagline: '', theme: {}, categories: ['Comidas'], products: [] }
  assert.equal(shouldConfirmDraftReplacement(false, original, { ...original }, false), false)
  assert.equal(shouldConfirmDraftReplacement(true, original, original, false), true)
  assert.equal(shouldConfirmDraftReplacement(false, original, { ...original, name: 'Otra Casa' }, false), true)
  assert.equal(shouldConfirmDraftReplacement(false, original, original, true), true)
})

test('local save signals failure after exceeding the draft size', () => {
  const original = { version: 1, name: 'á'.repeat(51000), tagline: '', theme: {}, categories: ['Comidas'], products: [] }
  assert.equal(saveMenuDraft(original), false)
})

test('all twelve presets have Spanish labels and stable, distinct accent choices', () => {
  assert.equal(themePresets.length, 12)
  assert.ok(themePresets.every(preset => !/\b(light|terracotta|modern|midnight|amber|bold|sand|mist|blue|sage|emerald|blush|crimson|carbon|violet|espresso|gold)\b/i.test(preset.subtitle.replace('Espresso tostado', ''))))
  assert.equal(new Set(themeAccents.map(accent => accent.name)).size, themeAccents.length)
  assert.ok(themeAccents.some(accent => accent.id === 'teal'))
  const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(CreateBusinessPage)))
  assert.equal((html.match(/class="theme-preset-swatch"/g) ?? []).length, 12)
  assert.doesNotMatch(html, />Botón<\/span>/)
})

test('only the loyalty preview shows customer navigation, with a dedicated footer outside the scroll area', () => {
  const renderPlan = path => renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [path] },
    React.createElement(Routes, null, React.createElement(Route, {
      path: '/onboarding/:plan?', element: React.createElement(CreateBusinessPage),
    }))))
  const menu = renderPlan('/onboarding')
  assert.doesNotMatch(menu, /class="customer-nav demo-customer-nav/)
  assert.match(menu, /Guardá una copia si vas a usar otro dispositivo/)
  assert.match(menu, /Correo de tu cuenta de Cards/)
  const loyalty = renderPlan('/onboarding/loyalty')
  assert.match(loyalty, /demo-customer-nav-top/)
  assert.match(loyalty, /<\/div><\/div><nav class="customer-nav demo-customer-nav demo-customer-nav-bottom"/)
  assert.match(loyalty, />Ranking<\/span>/)
})

test('older browser drafts drop the previous example identity and preserve the catalog', () => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const draft = { version: 1, name: 'Casa Oliva', tagline: 'Cocina de barrio', theme: {},
    categories: ['Comidas'], products: [{ name: 'Ensalada de la casa', description: '', price: 1000, category: 1, featured: false }] }
  try {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => {
      assert.equal(key, 'cards.menu-draft.v1')
      return JSON.stringify(draft)
    } } })
    const render = () => renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(CreateBusinessPage)))
    assert.doesNotMatch(render(), /Casa Oliva|Cocina de barrio/)
    assert.match(render(), /Ensalada de la casa/)
    draft.name = 'Mi restaurante'
    assert.match(render(), /Mi restaurante/)
  } finally {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
    else delete globalThis.localStorage
  }
})

test('unfinished drafts stay readable and explain why they cannot be imported yet', () => {
  const draft = { version: 1, name: 'Casa', tagline: '', theme: {}, categories: ['Comidas'], products: [] }
  assert.deepEqual(parseMenuDraft(serializeMenuDraft(draft)), draft)
  assert.match(menuDraftImportIssue(draft), /al menos un producto/)
  draft.products.push({ name: 'Pizza', description: '', price: 0, featured: false, category: 1 })
  assert.equal(menuDraftImportIssue(draft), undefined)
  assert.match(menuDraftImportIssue({ ...draft, categories: [' '] }), /cada categoría/)
  assert.match(menuDraftImportIssue({ ...draft, products: [{ ...draft.products[0], name: ' ' }] }), /cada producto/)
  assert.match(menuDraftImportIssue({ ...draft, products: [{ ...draft.products[0], description: 'a'.repeat(181) }] }), /180 caracteres/)
})

test('the English editor and preview use English example content and USD without opening the ARS draft', () => {
  const previous = ['window', 'localStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)])
  try {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: {} })
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: key => {
      if (key === 'cards.commercial-language') return 'en'
      assert.equal(key, 'cards.menu-draft.v1.usd')
      return null
    } } })
    const html = renderToStaticMarkup(React.createElement(MemoryRouter, null, React.createElement(CreateBusinessPage)))
    assert.match(html, /lang="en"/)
    assert.match(html, /Continue to Menu/)
    assert.match(html, /Smoky bacon burger/)
    assert.match(html, /\$11\.50/)
    assert.match(html, /Upload a photo|Search the menu/)
    assert.doesNotMatch(html, /Burger ahumada|ARS 15/)
  } finally {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else delete globalThis[key]
    }
  }
})

test('USD drafts retain their currency and local photo references in the copy', () => {
  const draft = { version: 1, currency: 'USD', name: 'Cafe', tagline: '', theme: {}, categories: ['Food'],
    products: [{ category: 1, name: 'Pizza', description: '', price: 9.8, featured: false,
      previewImage: 'draft-photo:12345678-1234-1234-1234-123456789abc' }] }
  assert.deepEqual(parseMenuDraft(serializeMenuDraft(draft)), draft)
  assert.throws(() => parseMenuDraft(serializeMenuDraft({ ...draft, currency: 'JPY' })))
})

test('all approved illustrations are restorable and have English labels', async () => {
  const { menuLibrary } = await import('../src/features/menu-library/catalog.ts')
  const { englishImageNames } = await import('../src/features/onboarding/englishImageNames.ts')
  const { draftPhotoReference } = await import('../src/features/onboarding/draftPhotos.ts')
  assert.equal(Object.keys(englishImageNames).length, menuLibrary.length)
  for (const image of menuLibrary) {
    assert.ok(englishImageNames[image.id])
    assert.equal(draftPhotoReference(image.url), image.url)
  }
  assert.equal(draftPhotoReference('https://example.com/image.png'), undefined)
  assert.equal(draftPhotoReference('/menu-library/bebidas-cerveza-botella.webp'), '/menu-library/bebidas-cerveza-botella.webp')
  assert.equal(draftPhotoReference('blob:obsolete'), undefined)
})

test('draft thumbnails cover the illustration library while keeping the original available', async () => {
  const { menuLibrary } = await import('../src/features/menu-library/catalog.ts')
  const { draftPhotoThumbnail } = await import('../src/features/onboarding/draftPhotos.ts')
  let originalBytes = 0
  let thumbnailBytes = 0
  for (const image of menuLibrary) {
    const original = readFileSync(new URL('../public' + image.url, import.meta.url))
    const thumbnail = readFileSync(new URL('../public' + draftPhotoThumbnail(image.url), import.meta.url))
    assert.equal(thumbnail.toString('ascii', 8, 12), 'WEBP')
    originalBytes += original.length
    thumbnailBytes += thumbnail.length
  }
  assert.ok(thumbnailBytes < originalBytes * 0.15)
  assert.equal(draftPhotoThumbnail('blob:local-upload'), undefined)
})
