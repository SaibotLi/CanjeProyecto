import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { CreateBusinessPage } from '../src/pages/CreateBusinessPage.tsx'
import { removeDraftCategory } from '../src/features/onboarding/categoryRemoval.ts'
import { parseMenuDraft, serializeMenuDraft } from '../src/features/onboarding/menuDraft.ts'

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
  assert.match(html, /Ver carta/)
  assert.match(html, /Tamaño de vista previa/)
  assert.match(html, /Activar por WhatsApp/)
  assert.equal((html.match(/class="business-theme demo-menu"/g) ?? []).length, 1)
  const css = readFileSync(new URL('../src/pages/business-demo.css', import.meta.url), 'utf8')
  assert.match(css, /grid-template-columns: minmax\(0, 44fr\) minmax\(0, 56fr\)/)
  assert.match(css, /@media \(max-width: 900px\)/)
  assert.match(css, /data-preview-only=true.*\.demo-preview/)
})
