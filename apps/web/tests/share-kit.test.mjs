import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultShareKitCopy, resolvePosterColors } from '../src/features/business/shareKit.ts'

test('Share kit adapts headline and CTA for loyalty vs menu-only businesses', () => {
  const loyalty = defaultShareKitCopy({ loyaltyEnabled: true })
  assert.match(loyalty.headline, /SUMÁ PUNTOS/i)
  assert.match(loyalty.subline, /premios disponibles/)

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

test('Printable kit uses four labels and one exact A4 page with valid byte offsets', async () => {
  const {createA4Pdf, placementLabels}=await import('../src/features/business/shareSheet.ts')
  assert.deepEqual([...placementLabels], ['Barra', 'Mesa 1', 'Mesa 2', 'Mesa 3'])
  const pdf=createA4Pdf(Uint8Array.of(255,216,255,217), 2480, 3508)
  assert.equal(pdf.type, 'application/pdf')
  const bytes=Buffer.from(await pdf.arrayBuffer())
  const text=bytes.toString('latin1')
  assert.match(text, /\/Count 1/)
  const match=text.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/)
  assert.ok(match)
  assert.ok(Math.abs(Number(match[1])*25.4/72-210)<0.0001)
  assert.ok(Math.abs(Number(match[2])*25.4/72-297)<0.0001)
  const xref=Number(text.match(/startxref\n(\d+)/)?.[1])
  assert.equal(text.slice(xref,xref+4),'xref')
  const entries=text.slice(xref).split('\n').slice(3,8)
  for(const [index,entry] of entries.entries()){
    const offset=Number(entry.slice(0,10))
    assert.equal(text.slice(offset,offset+7),`${index+1} 0 obj`)
  }
})
