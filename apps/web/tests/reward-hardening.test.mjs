import test from 'node:test'
import assert from 'node:assert/strict'
import {createClient} from '@supabase/supabase-js'
import {readVoucher,checkRewardBlock,readRewardRequests,rejectRewardRequest,RewardError} from '../src/features/loyalty/rewardData.ts'
const business='a11a0000-0000-4000-8000-000000000001',id='11111111-1111-4111-8111-111111111111',request='22222222-2222-4222-8222-222222222222'
const voucher={id,business_id:business,offer_id:null,reward_title:'Premio',reward_description:'',reward_type:'free_item',points_cost:'10',discount_amount:null,created_at:'2026-12-01T00:00:00Z',status:'available',used_at:null,applied_discount:null}
function harness(reply){let seen;const client=createClient('http://127.0.0.1:54321','public-unit-key',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:async(url,options)=>{seen={url:new URL(url),body:JSON.parse(options.body)};return new Response(JSON.stringify(reply),{headers:{'Content-Type':'application/json'}})}}});return {client,auth:{getSnapshot:()=>({session:{user:{id:'self'},access_token:'unit-session'}}),getClient:()=>client},seen:()=>seen}}
test('Saturation, pending and Spam are definite non-economic outcomes with clear recovery instructions',()=>{
 for(const reason of ['pending_reward_exists','reward_inbox_full','reward_spam_blocked'])assert.throws(()=>checkRewardBlock({blocked_reason:reason}),e=>e instanceof RewardError&&e.definite&&/Esperá|esperá|hora|minutos/.test(e.message))
 assert.doesNotThrow(()=>checkRewardBlock(voucher));assert.throws(()=>checkRewardBlock({blocked_reason:'arbitrary-server-input'}),e=>e instanceof RewardError&&!e.definite)
})
test('Closed vouchers require a verified refund, cannot masquerade as an available or used ticket',()=>{
 for(const status of ['expired','rejected']){const parsed=readVoucher({...voucher,status,refunded:true,expires_at:'2026-12-01T01:00:00Z'},business);assert.equal(parsed.status,status);assert.equal(parsed.refunded,true)
 for(const refunded of [undefined,false,'true'])assert.throws(()=>readVoucher({...voucher,status,refunded},business))
 assert.throws(()=>readVoucher({...voucher,status,refunded:true,used_at:'2026-12-01T01:00:00Z'},business))}
 assert.equal(readVoucher(voucher,business).status,'available');assert.throws(()=>readVoucher({...voucher,expires_at:'invalid'},business))
})
test('Operator rejection binds current tenant, voucher and durable request key; sends no refund amount',async()=>{
 const h=harness({...voucher,status:'rejected',refunded:true})
 try{const result=await rejectRewardRequest(h.auth,business,id,request);assert.equal(result.status,'rejected');assert.deepEqual(h.seen().body,{business_id:business,voucher_id:id,request_id:request});assert.equal(h.seen().url.pathname,'/rest/v1/rpc/reject_reward_request')}finally{await h.client.auth.dispose()}
})
test('Inbox validates each filter, closes privacy leaks by reading only known fields and rejects foreign tenants',async()=>{
 const row={...voucher,display_name:'Cliente',customer_code:'ABCDEFGHJK'}
 for(const filter of ['pending','history','spam']){
 const payload={business_id:business,vouchers:filter==='spam'?[]:[filter==='history'?{...row,status:'expired',refunded:true}:row],spam:filter==='spam'?[{id,display_name:'Cliente',customer_code:'ABCDEFGHJK',created_at:voucher.created_at,blocked_until:'2026-12-01T01:00:00Z'}]:[],has_more:false}
 const h=harness(payload);try{const result=await readRewardRequests(h.auth,business,filter);assert.equal(h.seen().body.filter,filter);assert.equal(h.seen().body.page_size,20);assert.equal(result.vouchers.length+result.spam.length,1)}finally{await h.client.auth.dispose()}
 }
 for(const payload of [{business_id:'other',vouchers:[],spam:[],has_more:false},{business_id:business,vouchers:[{...row,status:'expired',refunded:true}],spam:[],has_more:false}]){const h=harness(payload);try{await assert.rejects(()=>readRewardRequests(h.auth,business,'pending'))}finally{await h.client.auth.dispose()}}
})

test('Operator inbox exposes Pending, History and Spam tabs without authorizing an operation',async()=>{
 const React=(await import('react')).default
 const {renderToStaticMarkup}=await import('react-dom/server')
 const {RewardInbox}=await import('../src/features/loyalty/RewardInbox.tsx')
 const {AuthContext}=await import('../src/features/auth/authContext.ts')
 const {BusinessContext}=await import('../src/features/business/businessContext.ts')
 const html=renderToStaticMarkup(React.createElement(AuthContext.Provider,{value:{revision:1,store:{}}},React.createElement(BusinessContext.Provider,{value:{business:{id:business,name:'Local',timezone:'UTC'}}},React.createElement(RewardInbox,{disabled:false,revision:0,busyId:null,onQuickDeliver(){throw Error('No delivery during rendering')},onSelect(){}}))))
 for(const label of ['Pendientes','Historial','Spam','máximo 35','60 minutos'])assert.ok(html.includes(label),label)
 assert.doesNotMatch(html,/Confirmar entrega|Confirmar rechazo/)
})
