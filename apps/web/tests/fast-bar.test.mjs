import test from 'node:test'
import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {applyAmountDelta, centsToInput, pickQuickMenuItems, safeCents} from '../src/features/loyalty/quickBarModel.ts'
import {claimPurchaseQr, createPurchaseClaimQr, parsePurchaseQr, purchaseClaimUrl} from '../src/features/loyalty/purchaseQr.ts'

const business = 'a11a0000-0000-4000-8000-000000000001'
const tokenId = '44444444-4444-4444-8444-444444444444'
const reqId = '55555555-5555-4555-8555-555555555555'
const json = data => new Response(JSON.stringify(data), {headers: {'Content-Type': 'application/json'}})

function harness(fetch) {
  const client = createClient('http://127.0.0.1:54321', 'public-test-fixture', {
    auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
    global: {fetch},
  })
  return {client, auth: {getSnapshot: () => ({session: {user: {id: 'self'}, access_token: 'unit-session'}}), getClient: () => client}}
}

test('quick bar calculator adds, subtracts, preserves decimals, and clamps at 0', () => {
  assert.equal(applyAmountDelta('', 8500), '8500')
  assert.equal(applyAmountDelta('8500', 4000), '12500')
  assert.equal(applyAmountDelta('12500', -2500), '10000')
  assert.equal(applyAmountDelta('1000', -5000), '')
  assert.equal(centsToInput(safeCents('1250.50')), '1250.50')
})

test('quick bar picks available menu items dynamically with featured first', () => {
  const picked = pickQuickMenuItems([
    {id: 'a', businessId: business, categoryId: 'c1', name: 'Agotado', price: 5000, isAvailable: false, isFeatured: true, displayOrder: 1},
    {id: 'b', businessId: business, categoryId: 'c1', name: 'Brahma', price: 4000, isAvailable: true, isFeatured: false, displayOrder: 10},
    {id: 'c', businessId: business, categoryId: 'c1', name: 'Valhalla Special', price: 12000, isAvailable: true, isFeatured: true, displayOrder: 50},
  ])
  assert.deepEqual(picked.map(x => x.id), ['c', 'b'])
})

test('purchase claim QR URL builds and parses strictly for same origin and tenant', () => {
  const url = purchaseClaimUrl('https://valhallapp.vercel.app', 'valhalla-space', tokenId)
  assert.equal(url, `https://valhallapp.vercel.app/valhalla-space/points?compra=${tokenId}`)
  assert.equal(parsePurchaseQr(url, 'https://valhallapp.vercel.app', 'valhalla-space'), tokenId)
  assert.equal(parsePurchaseQr(tokenId, 'https://valhallapp.vercel.app', 'valhalla-space'), tokenId)
  assert.throws(() => parsePurchaseQr('https://evil.example/valhalla-space/points?compra=' + tokenId, 'https://valhallapp.vercel.app', 'valhalla-space'))
  assert.throws(() => parsePurchaseQr(`https://valhallapp.vercel.app/otro-bar/points?compra=${tokenId}`, 'https://valhallapp.vercel.app', 'valhalla-space'))
})

test('create and claim purchase QR invoke exact RPCs and verify returned receipt', async () => {
  const calls = []
  const h = harness(async (url, options) => {
    calls.push({url, body: JSON.parse(options.body)})
    if (url.includes('create_purchase_claim_qr')) {
      return json({
        id: tokenId, business_id: business, paid_amount: '12500.00', currency_per_point: '100.00',
        points_preview: '125', reference: null, request_id: reqId,
        created_at: '2026-11-28T14:00:00Z', expires_at: '2026-11-28T14:01:30Z',
        status: 'pending', claimed_at: null, claimed_customer_name: null, claimed_customer_code: null,
      })
    }
    return json({
      id: '66666666-6666-4666-8666-666666666666', business_id: business, customer_code: 'FN982ZCP4W',
      entry_type: 'credit', currency_code: 'ARS', paid_amount: '12500.00', currency_per_point: '100.00',
      points_delta: '125', request_id: tokenId, reference: null, reverses_id: null, reason: null,
      created_at: '2026-11-28T14:00:15Z',
    })
  })
  try {
    const token = await createPurchaseClaimQr(h.auth, business, '12500', reqId)
    assert.equal(token.points_preview, '125')
    assert.deepEqual(calls[0].body, {business_id: business, paid_amount: '12500.00', request_id: reqId, reference: null})
    const tx = await claimPurchaseQr(h.auth, business, tokenId)
    assert.equal(tx.points_delta, '125')
    assert.deepEqual(calls[1].body, {business_id: business, token_id: tokenId})
  } finally { await h.client.auth.dispose() }
})
