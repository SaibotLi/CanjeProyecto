import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {applyAmountDelta, centsToInput, pickQuickMenuItems, safeCents} from '../src/features/loyalty/quickBarModel.ts'
import {claimPurchaseQr, createPurchaseClaimQr, getPurchaseClaimStatus, parsePurchaseQr, purchaseClaimUrl, purchaseQrPresentation} from '../src/features/loyalty/purchaseQr.ts'
import {createSerialVisiblePoll} from '../src/lib/serialVisiblePoll.ts'
import {inboxAutoRefreshPaused} from '../src/features/loyalty/inboxRefresh.ts'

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
    assert.deepEqual(calls[0].body, {business_id: business, paid_amount: '12500.00', request_id: reqId})
    const tx = await claimPurchaseQr(h.auth, business, tokenId)
    assert.equal(tx.points_delta, '125')
    assert.deepEqual(calls[1].body, {business_id: business, token_id: tokenId})
  } finally { await h.client.auth.dispose() }
})

test('device deadline never implies an unclaimed purchase; only server-confirmed terminal state allows leaving',()=>{
  const expiry='2026-11-28T14:01:30Z', boundary=Date.parse(expiry)
  const base={expires_at:expiry,status:'pending'}
  assert.deepEqual(purchaseQrPresentation(base,boundary-1000),{remainingSec:1,showCode:true,confirmingExpiry:false,canLeave:false})
  assert.deepEqual(purchaseQrPresentation(base,boundary+1000),{remainingSec:0,showCode:false,confirmingExpiry:true,canLeave:false})
  assert.equal(purchaseQrPresentation({...base,status:'expired'},boundary+1000).canLeave,false,'Expiry snapshot requires closing on the server')
  for(const status of ['claimed','cancelled']) {
    const state=purchaseQrPresentation({...base,status},boundary+1000)
    assert.equal(state.canLeave,true)
    assert.equal(state.confirmingExpiry,false)
    assert.equal(state.showCode,false)
  }
})

test('inbox auto-refresh preserves paginated results and a pending delivery confirmation',()=>{
  assert.equal(inboxAutoRefreshPaused(false,false,false),false)
  assert.equal(inboxAutoRefreshPaused(true,false,false),true)
  assert.equal(inboxAutoRefreshPaused(false,true,false),true)
  assert.equal(inboxAutoRefreshPaused(false,false,true),true)
})

test('serial visible polling coalesces immediate reads, backs off on failures and discards aborted results', async()=>{
  let visible=true, reads=0, pending, lastSignal
  const timers=new Map(), published=[], failures=[]
  const poll=createSerialVisiblePoll({
    read:signal=>{reads++;lastSignal=signal;return new Promise((resolve,reject)=>{pending={resolve,reject}})},
    publish:value=>published.push(value),fail:error=>failures.push(error),
    isVisible:()=>visible,interval:2500,maxInterval:10000,
    schedule:(callback,ms)=>{const key=Symbol();timers.set(key,{callback,ms});return ()=>timers.delete(key)},
  })
  const flush=async()=>{await Promise.resolve();await Promise.resolve()}
  const next=(ms)=>{assert.equal(timers.size,1);const [key,timer]=[...timers][0];assert.equal(timer.ms,ms);timers.delete(key);timer.callback()}
  poll.request();poll.request();poll.request()
  assert.equal(reads,1,'Never overlap network reads')
  pending.resolve('pending');await flush();next(0)
  assert.equal(reads,2,'Multiple immediate requests collapse into one follow-up')
  pending.reject(Error('offline'));await flush();next(5000)
  assert.equal(failures.length,1)
  pending.reject(Error('offline again'));await flush()
  assert.equal([...timers.values()][0].ms,10000)
  visible=false;poll.visibilityChanged();assert.equal(timers.size,0)
  poll.request();assert.equal(reads,3)
  visible=true;poll.visibilityChanged();assert.equal(reads,4)
  pending.resolve('claimed');await flush();assert.equal([...timers.values()][0].ms,2500)
  assert.deepEqual(published,['pending','claimed'])
  next(2500);poll.stop();assert.equal(lastSignal.aborted,true)
  pending.resolve('late');await flush()
  assert.deepEqual(published,['pending','claimed']);assert.equal(timers.size,0)
})

test('purchase QR status RPC verifies token identity even within the same commerce', async()=>{
  const h=harness(async()=>json({
    id:reqId,business_id:business,paid_amount:'1000.00',currency_per_point:'100.00',
    points_preview:'10',reference:null,request_id:reqId,created_at:'2026-11-28T14:00:00Z',
    expires_at:'2026-11-28T14:01:30Z',status:'pending',claimed_at:null,
    claimed_customer_name:null,claimed_customer_code:null,
  }))
  try {await assert.rejects(getPurchaseClaimStatus(h.auth,business,tokenId),/estado de este QR/)}
  finally {await h.client.auth.dispose()}
})
import {nextReward} from '../src/features/loyalty/purchaseRequestModel.ts'
test('Next reward skips disabled and already affordable rewards',()=>{
 const offers=[{enabled:true,points_cost:'100'},{enabled:false,points_cost:'110'},{enabled:true,points_cost:'300'},{enabled:true,points_cost:'200'}]
 assert.equal(nextReward(offers,100n).points_cost,'200')
 assert.equal(nextReward(offers,300n),undefined)
})

import {rewardProgress} from '../src/features/loyalty/purchaseRequestModel.ts'
test('Reward progress includes estimated order points without changing the target',()=>{
 assert.deepEqual(rewardProgress(150n,0n,60n),{missing:90n,percent:40})
 assert.deepEqual(rewardProgress(150n,40n,110n),{missing:0n,percent:100})
 assert.deepEqual(rewardProgress(150n,40n,200n),{missing:0n,percent:100})
 assert.deepEqual(rewardProgress(150n,30n),{missing:120n,percent:20})
 assert.deepEqual(rewardProgress(150n,-10n,0n),{missing:160n,percent:0})
})

import {parsePurchaseInbox,parsePurchaseSettings,parsePurchaseRow} from '../src/features/loyalty/purchaseRequestData.ts'
test('Purchase response contracts reject invalid or missing data',()=>{
 assert.deepEqual(parsePurchaseSettings({enabled:true,require_table:false,item_ids:['a']}),{enabled:true,require_table:false,item_ids:['a']})
 assert.throws(()=>parsePurchaseSettings({enabled:'true',require_table:false,item_ids:[]}))
 assert.deepEqual(parsePurchaseInbox({rows:[],pending:0,rewards:0}),{rows:[],pending:0,rewards:0})
 assert.throws(()=>parsePurchaseInbox({rows:[],pending:-1,rewards:0}))
 assert.throws(()=>parsePurchaseRow({id:'a',status:'bad'}))
})

import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {RewardProgress} from '../src/features/loyalty/PurchaseRequests.tsx'
test('Reward progress displays projected points and accessible progress',()=>{
 const offers=[{enabled:true,points_cost:'150',title:'Agua'}]
 const html=renderToStaticMarkup(React.createElement(RewardProgress,{offers,balance:0n,estimate:60n}))
 assert.match(html,/90 PTS/)
 assert.match(html,/value="40"/)
 assert.match(html,/Al confirmar este pedido/)
})

test('Purchase errors preserve unknown intent and rotate only explicit idempotency conflicts',async()=>{
 const {purchaseError}=await import('../src/features/loyalty/purchaseRequestData.ts')
 assert.equal(purchaseError({message:'pending_order_exists'}).message,'Ya tenés una solicitud pendiente. Esperá a que sea confirmada o venza.')
 assert.equal(purchaseError({message:'business_inbox_full'}).message,'Alta demanda en este momento, pedí directo en barra/caja.')
 assert.equal(purchaseError({message:'idempotency_conflict'}).resetRequest,true)
 assert.equal(purchaseError(new Error('network')).resetRequest,false)
})
test('Purchase audit fields are optional and validated; idle customers stop polling',async()=>{
 const {purchasePollDelay,shouldPollPurchases,parsePurchaseRow}=await import('../src/features/loyalty/purchaseRequestData.ts')
 const row={id:'p',customer_id:'c',status:'approved',total:100,points:1,items:[],decided_by:'o',decided_by_name:'Staff',has_prior_confirmed_purchases:false}
 assert.equal(parsePurchaseRow(row).decided_by_name,'Staff')
 assert.equal(parsePurchaseRow(row).decided_by,'o')
 assert.equal(parsePurchaseRow(row).has_prior_confirmed_purchases,false)
 assert.throws(()=>parsePurchaseRow({...row,decided_by_name:42}))
 assert.throws(()=>parsePurchaseRow({...row,has_prior_confirmed_purchases:'false'}))
 assert.deepEqual([0,1,2,3,4].map(purchasePollDelay),[15000,30000,60000,120000,120000])
 assert.equal(shouldPollPurchases(false,{rows:[row],pending:0,rewards:0}),false)
 assert.equal(shouldPollPurchases(false,{rows:[{...row,status:'pending'}],pending:1,rewards:0}),true)
 assert.equal(shouldPollPurchases(true,null),true)
})

test('Guest draft preserves quantities, name and table across auth redirects and accepts legacy carts',async()=>{
 const {readPurchaseDraft,serializePurchaseDraft,purchaseDraftKey,emptyPurchaseDraft}=await import('../src/features/loyalty/purchaseRequestModel.ts')
 const draft={cart:{beer:2},name:'Lucía',table:'12'}
 assert.deepEqual(readPurchaseDraft(serializePurchaseDraft(draft)),draft)
 assert.deepEqual(readPurchaseDraft('{"beer":2}'),{cart:{beer:2},name:'',table:''})
 assert.deepEqual(readPurchaseDraft('{"beer":-1,"bad":1.5,"zero":0}'),emptyPurchaseDraft())
 assert.deepEqual(readPurchaseDraft('malformed'),emptyPurchaseDraft())
 assert.notEqual(purchaseDraftKey('a'),purchaseDraftKey('b'))
 const source=readFileSync(new URL('../src/features/loyalty/PurchaseRequests.tsx',import.meta.url),'utf8')
 assert.match(source,/Crear cuenta o ingresar para enviar/)
 assert.match(source,/Tu selección queda guardada/)
 assert.match(source,/navigate\(authEntryPath\('\/login',businessPath\(business\.slug\)\)\)/)
})
