// Real LOCAL GoTrue JWTs + PostgreSQL concurrency. Never points at linked Hosted.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {localRuntime,localSql} from '../scripts/local-runtime.mjs'
import {signup,http} from '../scripts/auth-test-runtime.mjs'
localRuntime()
const q=s=>`'${s.replaceAll("'","''")}'`,rpc=(name,actor,body)=>http(`/rest/v1/rpc/${name}`,actor,'POST',body)
const ok=r=>{assert.equal(r.status,200,r.data?.message??'RPC success');return r.data}
test('Reward hardening LOCAL: atomic debit/refund, idempotency, abuse and queue limits',{concurrency:false},async t=>{
 const users=[],emails=[],businesses=[],actors={},fixtureUsers=[];let A,B,offer,alternate
 const manifest=()=>writeFileSync(new URL('../.temp/reward-hardening-fixtures.json',import.meta.url),JSON.stringify({localOnly:true,users,emails,businesses,fixtureUsers}))
 const count=(table,where='true')=>Number(localSql(`select count(*) from ${table} where ${where};`))
 const freshAttempts=()=>localSql(`delete from private.reward_attempts where business_id=${q(A)};delete from private.reward_spam where business_id=${q(A)};`)
 const balance=actor=>okResultBalance(actor)
 async function okResultBalance(actor){return ok(await rpc('get_my_rewards',actor,{business_id:A})).balance}
 const claim=(actor,request=randomUUID(),selected=offer)=>rpc('claim_reward',actor,{business_id:A,request_id:request,offer_id:selected})
 const reject=(actor,voucher,request=randomUUID())=>rpc('reject_reward_request',actor,{business_id:A,voucher_id:voucher,request_id:request})
 const deliver=(actor,voucher,request=randomUUID())=>rpc('use_reward_voucher',actor,{business_id:A,voucher_id:voucher,request_id:request})
 try{
  for(const role of ['admin','otherAdmin','staff','customer','other']){const p=await signup();emails.push(p.email);manifest();actors[role]=await p.create();users.push(actors[role].id);manifest()}
  for(const role of ['admin','otherAdmin']){businesses.push(localSql(`select private.provision_business(${q(actors[role].id)},'Reward security LOCAL',${q('reward-'+randomUUID())},true,'UTC');`));manifest()}
  ;[A,B]=businesses
  localSql(`update public.loyalty_settings set currency_per_point=1000,points_enabled=true where business_id in (${q(A)},${q(B)});insert into public.business_memberships(business_id,user_id,role) values(${q(A)},${q(actors.staff.id)},'staff');`)
  offer=ok(await rpc('save_reward_offer',actors.admin,{business_id:A,offer:{title:'Local reward',description:'Test',reward_type:'free_item',points_cost:10,discount_amount:null,display_order:0,is_active:true}})).id
  alternate=ok(await rpc('save_reward_offer',actors.admin,{business_id:A,offer:{title:'Other reward',description:'Test',reward_type:'free_item',points_cost:20,discount_amount:null,display_order:1,is_active:true}})).id
  for(const actor of [actors.customer,actors.other]){
   const code=localSql(`select customer_code from public.profiles where id=${q(actor.id)};`)
   ok(await rpc('credit_points',actors.admin,{business_id:A,customer_code:code,paid_amount:'1000000.00',request_id:randomUUID(),reference:'LOCAL security fixture'}))
  }
  await t.test('Existing vouchers keep their original terms and do not expire retroactively',async()=>{
   const id=randomUUID()
   localSql(`insert into public.reward_redemptions(id,business_id,customer_id,request_id,offer_id,reward_title,reward_description,reward_type,points_cost,discount_amount,created_at) select ${q(id)},${q(A)},${q(actors.other.id)},gen_random_uuid(),id,title,description,reward_type,points_cost,discount_amount,clock_timestamp()-interval '2 hours' from public.reward_offers where id=${q(offer)};`)
   const original=ok(await rpc('get_my_rewards',actors.other,{business_id:A})).vouchers.find(v=>v.id===id)
   assert.equal(original.status,'available');assert.equal(original.expires_at,null)
   assert.equal(ok(await claim(actors.other)).blocked_reason,'pending_reward_exists')
   assert.equal((await reject(actors.staff,id)).status,409)
   assert.equal(ok(await deliver(actors.staff,id)).status,'used')
   freshAttempts()
  })
  await t.test('Concurrent SAME request debits once; changed offer conflicts and recovery after response loss returns original',async()=>{
   const id=randomUUID(),before=await balance(actors.customer)
   const receipts=(await Promise.all(Array.from({length:8},()=>claim(actors.customer,id)))).map(ok)
   assert.equal(new Set(receipts.map(r=>r.id)).size,1);assert.equal(await balance(actors.customer),(BigInt(before)-10n).toString())
   assert.deepEqual(ok(await claim(actors.customer,id)),receipts[0]);assert.equal((await claim(actors.customer,id,alternate)).status,409)
   const r=receipts[0],key=randomUUID()
   const closed=(await Promise.all(Array.from({length:8},()=>reject(actors.staff,r.id,key)))).map(ok)
   assert.ok(closed.every(x=>x.status==='rejected'&&x.refunded===true));assert.equal(await balance(actors.customer),before)
   assert.equal(count('private.reward_refunds',`redemption_id=${q(r.id)}`),1)
   assert.equal(ok(await deliver(actors.staff,r.id)).status,'rejected')
  })
  await t.test('One pending under concurrent distinct IDs; at most one Spam row per rolling hour and no charge for blocked requests',async()=>{
   freshAttempts();const before=await balance(actors.customer)
   const results=(await Promise.all(Array.from({length:12},()=>claim(actors.customer)))).map(ok)
   assert.equal(results.filter(r=>r.status==='available').length,1)
   assert.ok(results.some(r=>r.blocked_reason==='pending_reward_exists'));assert.ok(results.some(r=>r.blocked_reason==='reward_spam_blocked'))
   assert.equal(count('private.reward_spam',`business_id=${q(A)} and customer_id=${q(actors.customer.id)}`),1)
   for(let i=0;i<8;i++)assert.equal(ok(await claim(actors.customer)).blocked_reason,'reward_spam_blocked')
   assert.equal(count('private.reward_spam',`business_id=${q(A)} and customer_id=${q(actors.customer.id)}`),1)
   assert.equal(await balance(actors.customer),(BigInt(before)-10n).toString())
   const pending=results.find(r=>r.status==='available');ok(await reject(actors.admin,pending.id));freshAttempts()
  })
  await t.test('Expiry produces exactly one refund even with concurrent reads and delivery; same request recovers the closed receipt',async()=>{
   const id=randomUUID(),before=await balance(actors.other),r=ok(await claim(actors.other,id))
   localSql(`update private.reward_request_state set created_at=clock_timestamp()-interval '2 hours',expires_at=clock_timestamp()-interval '1 hour' where redemption_id=${q(r.id)};`)
   const results=await Promise.all([deliver(actors.staff,r.id),rpc('get_my_rewards',actors.other,{business_id:A}),rpc('get_my_rewards',actors.other,{business_id:A})]);results.forEach(ok)
   assert.equal(ok(await claim(actors.other,id)).status,'expired');assert.equal(await balance(actors.other),before)
   assert.equal(count('private.reward_refunds',`redemption_id=${q(r.id)}`),1);assert.equal(count('public.reward_redemption_uses',`redemption_id=${q(r.id)}`),0)
  })
  await t.test('Delivery versus rejection chooses a single outcome, never both; no self delivery or cross-tenant authority',async()=>{
   freshAttempts();const before=await balance(actors.other),r=ok(await claim(actors.other))
   assert.equal((await reject(actors.other,r.id)).status,403);assert.equal((await reject(actors.otherAdmin,r.id)).status,403)
   const results=(await Promise.all([deliver(actors.staff,r.id),reject(actors.admin,r.id)])).map(ok)
   const used=count('public.reward_redemption_uses',`redemption_id=${q(r.id)}`),refunded=count('private.reward_refunds',`redemption_id=${q(r.id)}`)
   assert.equal(used+refunded,1);assert.equal(await balance(actors.other),(BigInt(before)-BigInt(used*10)).toString())
   if(used)assert.ok(results.every(r=>r.status==='used'));else assert.ok(results.every(r=>r.status==='rejected'))
  })
  await t.test('Reject/expiry frequency creates cooldown, safe isolation and same-JWT operator revocation',async()=>{
   freshAttempts();const r=ok(await claim(actors.customer))
   ok(await reject(actors.staff,r.id))
   assert.equal(ok(await claim(actors.customer)).blocked_reason,'reward_spam_blocked')
   const spam=ok(await rpc('list_reward_requests',actors.staff,{business_id:A,filter:'spam'}));assert.ok(spam.spam.length>0)
   for(const row of spam.spam)for(const key of ['customer_id','email','actor_id'])assert.ok(!(key in row))
   assert.equal((await rpc('list_reward_requests',actors.otherAdmin,{business_id:A,filter:'spam'})).status,403)
   localSql(`delete from public.business_memberships where business_id=${q(A)} and user_id=${q(actors.staff.id)};`)
   assert.equal((await rpc('list_reward_requests',actors.staff,{business_id:A,filter:'pending'})).status,403)
   localSql(`insert into public.business_memberships(business_id,user_id,role) values(${q(A)},${q(actors.staff.id)},'staff');`)
  })
  await t.test('Insufficient balance attempts also consume the rate limit without creating debits',async()=>{
   freshAttempts()
   for(let i=0;i<5;i++)assert.equal(ok(await claim(actors.otherAdmin)).blocked_reason,'insufficient_points')
   assert.equal(ok(await claim(actors.otherAdmin)).blocked_reason,'reward_spam_blocked')
   assert.equal(count('public.reward_redemptions',`business_id=${q(A)} and customer_id=${q(actors.otherAdmin.id)}`),0)
  })
  await t.test('Queue at 34 admits exactly one of two concurrent customers; 35 blocks without charging',async()=>{
   // Exact test-only historical closure times are moved outside the rolling window.
   localSql(`update private.reward_request_state set closed_at=clock_timestamp()-interval '2 hours' where business_id=${q(A)} and status in ('expired','rejected');`);freshAttempts()
   for(let i=0;i<34;i++){
    const id=randomUUID();fixtureUsers.push(id);users.push(id);manifest()
    localSql(`insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at) values(${q(id)},${q(id+'@example.test')},clock_timestamp(),'{}','{}',clock_timestamp(),clock_timestamp());insert into public.point_transactions(business_id,customer_id,customer_code,actor_id,actor_role,entry_type,paid_amount,currency_per_point,points_delta,request_id) select ${q(A)},id,customer_code,${q(actors.admin.id)},'admin','credit',1000000,1000,1000,gen_random_uuid() from public.profiles where id=${q(id)};select set_config('request.jwt.claim.sub',${q(id)},false);select private.claim_reward(${q(A)},gen_random_uuid(),${q(offer)});`)
   }
   const b1=await balance(actors.customer),b2=await balance(actors.other)
   const results=(await Promise.all([claim(actors.customer),claim(actors.other)])).map(ok)
   assert.equal(results.filter(r=>r.status==='available').length,1);assert.equal(results.filter(r=>r.blocked_reason==='reward_inbox_full').length,1)
   assert.equal(count('private.reward_request_state',`business_id=${q(A)} and status='pending'`),35)
   const one=results[0].status==='available'?10n:0n,two=results[1].status==='available'?10n:0n
   assert.equal(await balance(actors.customer),(BigInt(b1)-one).toString());assert.equal(await balance(actors.other),(BigInt(b2)-two).toString())
  })
  await t.test('Application roles cannot write state/refunds, call cores or mutate an economic receipt',async()=>{
   for(const role of ['anon','authenticated','service_role']){
    assert.equal(localSql(`select has_table_privilege(${q(role)},'private.reward_refunds','INSERT,UPDATE,DELETE');`),'f')
    assert.equal(localSql(`select has_function_privilege(${q(role)},'private.claim_reward_pre_guard(uuid,uuid,uuid)','EXECUTE');`),'f')
   }
   const id=localSql(`select redemption_id from private.reward_refunds limit 1;`)
   assert.throws(()=>localSql(`delete from private.reward_refunds where redemption_id=${q(id)};`))
   assert.throws(()=>localSql(`update public.reward_redemptions set points_cost=1 where business_id=${q(A)};`))
   assert.equal((await rpc('list_reward_requests',null,{business_id:A,filter:'pending'})).status,401)
  })
 }finally{
  manifest()
  // Privileged cleanup is LOCAL-only, exact owned business IDs, one transaction.
  if(businesses.length){const list=businesses.map(q).join(',');localSql(`begin;
  alter table private.reward_refunds disable trigger reward_refunds_immutable;
  alter table public.reward_redemptions disable trigger reward_redemptions_immutable;
  alter table public.reward_redemption_uses disable trigger reward_uses_immutable;
  alter table public.point_transactions disable trigger point_transactions_immutable;
  delete from private.reward_decision_keys where business_id in (${list});
  delete from private.reward_refunds where redemption_id in(select id from public.reward_redemptions where business_id in (${list}));
  delete from private.reward_request_state where business_id in (${list});delete from private.reward_spam where business_id in (${list});delete from private.reward_attempts where business_id in (${list});
  delete from public.reward_redemption_uses where business_id in (${list});delete from public.reward_redemptions where business_id in (${list});delete from public.point_transactions where business_id in (${list});
  delete from public.reward_offers where business_id in (${list});delete from public.achievement_settings where business_id in (${list});delete from public.loyalty_ranking_settings where business_id in (${list});delete from public.business_memberships where business_id in (${list});delete from public.business_presentation where business_id in (${list});delete from public.business_entitlements where business_id in (${list});delete from public.loyalty_settings where business_id in (${list});delete from public.businesses where id in (${list});
  alter table private.reward_refunds enable trigger reward_refunds_immutable;
  alter table public.reward_redemptions enable trigger reward_redemptions_immutable;
  alter table public.reward_redemption_uses enable trigger reward_uses_immutable;
  alter table public.point_transactions enable trigger point_transactions_immutable;
  commit;`)}
  for(const id of users)localSql(`delete from auth.users where id=${q(id)};`)
  for(const email of emails)localSql(`delete from auth.users where email=${q(email)};`)
  assert.equal(localSql(`select count(*) from auth.users where id in (${users.map(q).join(',')||'null'});`),'0')
 }
})
