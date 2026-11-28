import test from 'node:test'
import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {claimReward,consumeVoucher,lookupVoucher,pendingClaim,readRewardInbox,readRewards,readVoucher,voucherCode} from '../src/features/loyalty/rewardData.ts'
const business='a11a0000-0000-4000-8000-000000000001',id='11111111-1111-4111-8111-111111111111',request='22222222-2222-4222-8222-222222222222'
const voucher={id,business_id:business,points_cost:'40',discount_amount:'1000.00',created_at:'2026-11-28T00:00:00Z',status:'available',used_at:null,applied_discount:null}
const json=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}})
function harness(fetch){const client=createClient('http://127.0.0.1:54321','public-test-fixture',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch}});return {client,auth:{getSnapshot:()=>({session:{user:{id:'self'},access_token:'unit-session'}}),getClient:()=>client}}}
test('claim sends only business and durable request id, never a forged cost, balance or customer',async()=>{
 const calls=[],h=harness(async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return json(voucher)})
 try{assert.equal((await claimReward(h.auth,business,request)).id,id);assert.deepEqual(calls[0].body,{business_id:business,request_id:request})}finally{await h.client.auth.dispose()}
})
test('voucher lookup and final use are separate; use preserves exact monetary string and idempotency key',async()=>{
 const calls=[],h=harness(async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return json({...voucher,status:calls.length>1?'used':'available',used_at:calls.length>1?'2026-11-28T01:00:00Z':null,applied_discount:calls.length>1?'1000':null})})
 try{await lookupVoucher(h.auth,business,id);assert.match(calls[0].url,/lookup_reward_voucher/);await consumeVoucher(h.auth,business,{code:id,requestId:request,total:'1500.50',reference:'Ticket 1'});assert.deepEqual(calls[1].body,{business_id:business,voucher_id:id,request_id:request,purchase_total:'1500.50',reference:'Ticket 1'})}finally{await h.client.auth.dispose()}
})
test('insufficient balance and missing backend never manufacture a successful voucher',async()=>{
 for(const [code,message,match] of [['PT409','insufficient_points',/suficientes/],['PGRST202','missing rpc',/migración/]]){
 const h=harness(async()=>new Response(JSON.stringify({code,message}),{status:code==='PT409'?409:404,headers:{'Content-Type':'application/json'}}))
 try{await assert.rejects(claimReward(h.auth,business,request),match)}finally{await h.client.auth.dispose()}
 }
})
test('responses stay scoped to the current business; invalid money/status cannot act as a voucher',()=>{
 assert.equal(readVoucher(voucher,business).id,id)
 for(const invalid of [{...voucher,business_id:'other'},{...voucher,discount_amount:'-1000'},{...voucher,status:'forged'},{...voucher,points_cost:'0'}])assert.throws(()=>readVoucher(invalid,business))
 assert.throws(()=>voucherCode('partial-code'))
})
test('a retry uses the persisted request id; storage failure blocks a new intent',()=>{
 const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}
 const first=pendingClaim(storage,'user-a:business-a');assert.equal(pendingClaim(storage,'user-a:business-a'),first)
 assert.notEqual(pendingClaim(storage,'user-a:business-b'),first)
 assert.throws(()=>pendingClaim({getItem:()=>null,setItem(){throw Error('quota')}},'key'),/quota/)
})
test('available balance and spent vouchers are read from server, not computed from client assumptions',async()=>{
 const h=harness(async()=>json({business_id:business,balance:'-2',offer:{enabled:true,points_cost:'40',discount_amount:'1000'},vouchers:[voucher]}))
 try{const account=await readRewards(h.auth,business);assert.equal(account.balance,'-2');assert.equal(account.offer.points_cost,'40');assert.equal(account.vouchers.length,1)}finally{await h.client.auth.dispose()}
})

// QR identifiers are input only: external links never navigate or authorize a discount.

test('staff inbox requests business only and validates returned customer identifiers and scope',async()=>{
 const calls=[],h=harness(async(url,options)=>{calls.push(JSON.parse(options.body));return json({business_id:business,has_more:false,vouchers:[{...voucher,display_name:'Cliente',customer_code:'FN982ZCP4W'}]})})
 try{assert.equal((await readRewardInbox(h.auth,business)).vouchers[0].display_name,'Cliente');assert.deepEqual(calls[0],{business_id:business,page_size:20})}finally{await h.client.auth.dispose()}
 const bad=harness(async()=>json({business_id:'other',has_more:false,vouchers:[]}))
 try{await assert.rejects(readRewardInbox(bad.auth,business))}finally{await bad.client.auth.dispose()}
})
