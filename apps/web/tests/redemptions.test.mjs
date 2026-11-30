import test from 'node:test'
import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {claimReward,consumeVoucher,lookupVoucher,pendingClaim,readRewardInbox,readRewards,readVoucher,voucherCode} from '../src/features/loyalty/rewardData.ts'

const business = 'a11a0000-0000-4000-8000-000000000001'
const id = '11111111-1111-4111-8111-111111111111'
const offerId = '33333333-3333-4333-8333-333333333333'
const request = '22222222-2222-4222-8222-222222222222'

const discountVoucher = {
  id, business_id: business, offer_id: offerId,
  reward_title: 'Descuento en tu próxima compra', reward_description: '', reward_type: 'discount',
  points_cost: '40', discount_amount: '1000.00', created_at: '2026-11-28T00:00:00Z',
  status: 'available', used_at: null, applied_discount: null,
}
const productVoucher = {
  id, business_id: business, offer_id: offerId,
  reward_title: '50% OFF en Fernet Branca o Gin Tonic', reward_description: 'Pagás solo la mitad en barra.',
  reward_type: 'points_and_cash', points_cost: '400', discount_amount: null,
  created_at: '2026-11-28T00:00:00Z', status: 'available', used_at: null, applied_discount: null,
}
const json = data => new Response(JSON.stringify(data), {headers: {'Content-Type': 'application/json'}})
function harness(fetch) {
  const client = createClient('http://127.0.0.1:54321', 'public-test-fixture', {
    auth: {persistSession: false, autoRefreshToken: false, detectSessionInUrl: false},
    global: {fetch},
  })
  return {client, auth: {getSnapshot: () => ({session: {user: {id: 'self'}, access_token: 'unit-session'}}), getClient: () => client}}
}

test('claim sends only business, offer id and durable request id, never a forged cost or balance', async () => {
  const calls = [], h = harness(async (url, options) => { calls.push({url, body: JSON.parse(options.body)}); return json(productVoucher) })
  try {
    assert.equal((await claimReward(h.auth, business, request, offerId)).id, id)
    assert.deepEqual(calls[0].body, {business_id: business, request_id: request, offer_id: offerId})
  } finally { await h.client.auth.dispose() }
})

test('1-tap delivery for non-discount rewards sends null purchase_total and reference', async () => {
  const calls = [], h = harness(async (url, options) => {
    calls.push({url, body: JSON.parse(options.body)})
    return json({...productVoucher, status: 'used', used_at: '2026-11-28T01:00:00Z', applied_discount: null})
  })
  try {
    const res = await consumeVoucher(h.auth, business, {code: id, requestId: request, total: null, reference: null})
    assert.equal(res.status, 'used')
    assert.deepEqual(calls[0].body, {business_id: business, voucher_id: id, request_id: request})
  } finally { await h.client.auth.dispose() }
})

test('discount voucher lookup and final use preserve exact monetary string and idempotency key', async () => {
  const calls = [], h = harness(async (url, options) => {
    calls.push({url, body: JSON.parse(options.body)})
    return json({...discountVoucher, status: calls.length > 1 ? 'used' : 'available', used_at: calls.length > 1 ? '2026-11-28T01:00:00Z' : null, applied_discount: calls.length > 1 ? '1000' : null})
  })
  try {
    await lookupVoucher(h.auth, business, id)
    assert.match(calls[0].url, /lookup_reward_voucher/)
    await consumeVoucher(h.auth, business, {code: id, requestId: request, total: '1500.50', reference: 'Ticket 1'})
    assert.deepEqual(calls[1].body, {business_id: business, voucher_id: id, request_id: request, purchase_total: '1500.50', reference: 'Ticket 1'})
  } finally { await h.client.auth.dispose() }
})

test('insufficient balance and missing backend never manufacture a successful voucher', async () => {
  for (const [code, message, match] of [['PT409', 'insufficient_points', /suficientes/], ['PGRST202', 'missing rpc', /migración/]]) {
    const h = harness(async () => new Response(JSON.stringify({code, message}), {status: code === 'PT409' ? 409 : 404, headers: {'Content-Type': 'application/json'}}))
    try { await assert.rejects(claimReward(h.auth, business, request, offerId), match) } finally { await h.client.auth.dispose() }
  }
})

test('responses stay scoped to the current business; invalid money/status cannot act as a voucher', () => {
  assert.equal(readVoucher(discountVoucher, business).id, id)
  assert.equal(readVoucher(productVoucher, business).reward_type, 'points_and_cash')
  for (const invalid of [{...discountVoucher, business_id: 'other'}, {...discountVoucher, discount_amount: '-1000'}, {...productVoucher, status: 'forged'}, {...productVoucher, points_cost: '0'}]) {
    assert.throws(() => readVoucher(invalid, business))
  }
  assert.throws(() => voucherCode('partial-code'))
})

test('a retry uses the persisted request id; storage failure blocks a new intent', () => {
  const values = new Map(), storage = {getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v)}
  const first = pendingClaim(storage, 'user-a:business-a')
  assert.equal(pendingClaim(storage, 'user-a:business-a'), first)
  assert.notEqual(pendingClaim(storage, 'user-a:business-b'), first)
  assert.throws(() => pendingClaim({getItem: () => null, setItem() { throw Error('quota') }}, 'key'), /quota/)
})

test('multi-reward catalog and spent vouchers are read from server', async () => {
  const h = harness(async () => json({
    business_id: business, balance: '350', points_enabled: true, currency_per_point: '100.00',
    offers: [{
      id: offerId, title: 'Upgrade a vaso grande / doble medida', description: 'En barra',
      reward_type: 'upgrade', points_cost: '250', discount_amount: null, display_order: 10, enabled: true,
    }],
    vouchers: [productVoucher],
  }))
  try {
    const account = await readRewards(h.auth, business)
    assert.equal(account.balance, '350')
    assert.equal(account.currency_per_point, '100.00')
    assert.equal(account.offers.length, 1)
    assert.equal(account.offers[0].points_cost, '250')
    assert.equal(account.vouchers.length, 1)
  } finally { await h.client.auth.dispose() }
})

test('staff inbox requests business only and validates returned customer identifiers and scope', async () => {
  const calls = [], h = harness(async (_url, options) => {
    calls.push(JSON.parse(options.body))
    return json({business_id: business, has_more: false, vouchers: [{...productVoucher, display_name: 'Cliente', customer_code: 'FN982ZCP4W'}]})
  })
  try {
    assert.equal((await readRewardInbox(h.auth, business)).vouchers[0].reward_title, '50% OFF en Fernet Branca o Gin Tonic')
    assert.deepEqual(calls[0], {business_id: business, page_size: 20})
  } finally { await h.client.auth.dispose() }
  const bad = harness(async () => json({business_id: 'other', has_more: false, vouchers: []}))
  try { await assert.rejects(readRewardInbox(bad.auth, business)) } finally { await bad.client.auth.dispose() }
})

test('Valhalla recalibration retires legacy offers and creates exactly eight stable snapshot-safe offers', async () => {
  const {readFile}=await import('node:fs/promises')
  const sql=await readFile(new URL('../../../supabase/migrations/20261129070000_valhalla_economy_rebalance.sql',import.meta.url),'utf8')
  const offers=[...sql.matchAll(/\('a9210000-[^']+','([^']+)','[^']+','(free_item|points_and_cash|bogo)',(\d+),(\d+)\)/g)]
  assert.deepEqual(offers.map(m=>[m[1],m[2],Number(m[3])]),[
    ['Agua mineral o Soda gratis','free_item',150],
    ['50% OFF en Brahma en Lata','points_and_cash',200],
    ['Shot de la casa','free_item',300],
    ['50% OFF en Fernet Branca o Gin Tonic','points_and_cash',400],
    ['2x1 en Cerveza Tirada','bogo',550],
    ['Cerveza Tirada o Brahma Botella gratis','free_item',750],
    ['Fernet Branca, Aperitivo o Gin Tonic gratis','free_item',950],
    ['Ronda Valhalla: 2 Fernets o 2 Gin Tonics','free_item',1800],
  ])
  assert.match(sql,/update public\.reward_offers o set is_active=false/)
  assert.match(sql,/where b\.slug='valhalla-space'\s+on conflict \(id\) do nothing/)
  assert.doesNotMatch(sql,/\b(?:delete from|update) public\.(?:reward_redemptions|reward_redemption_uses|point_transactions|achievement_point_claims|ranking_period_awards)\b/i)
  assert.doesNotMatch(sql,/grant\s+(?:insert|update|delete)\s+on\s+public\./i)
})
