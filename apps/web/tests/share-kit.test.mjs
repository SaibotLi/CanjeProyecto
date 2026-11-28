import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultShareKitCopy, resolvePosterColors } from '../src/features/business/shareKit.ts'

test('Share kit adapts headline and CTA for loyalty vs menu-only businesses', () => {
  const loyalty = defaultShareKitCopy({ loyaltyEnabled: true })
  assert.match(loyalty.headline, /SUMÁ PUNTOS/i)
  assert.match(loyalty.subline, /250 PTS/)

  const menuOnly = defaultShareKitCopy({ loyaltyEnabled: false })
  assert.match(menuOnly.headline, /VER LA CARTA/i)
  assert.doesNotMatch(menuOnly.subline, /PTS/)
})

test('Poster colors resolve from curated theme tokens and support ink-saving print mode', () => {
  const darkBrand = resolvePosterColors(
    { presentation: { template: 'forest', accent: 'lime' } },
    'brand',
  )
  assert.equal(darkBrand.bg, '#071713')
  assert.equal(darkBrand.accent, '#a3e635')

  const print = resolvePosterColors(
    { presentation: { template: 'forest', accent: 'lime' } },
    'print',
  )
  assert.equal(print.bg, '#ffffff')
  assert.equal(print.text, '#0f172a')
  assert.equal(print.accent, '#3f6212')
})
