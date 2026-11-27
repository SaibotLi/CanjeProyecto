// Exclusive LOCAL runtime guard; adds/cleans only its own fixtures, no economy.
import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {localRuntime,localSql} from '../scripts/local-runtime.mjs'
import {signup,http,mfa} from '../scripts/auth-test-runtime.mjs'
localRuntime()
const q=value=>`'${value.replaceAll("'","''")}'`
test('LOCAL card palettes: persistence, tenant isolation, roles and SAME JWT revocation',async t=>{
  const emails=[],users=[],businesses=[],actors={}
  const before=localSql('select count(*) from public.point_transactions;')
  try{
    for(const role of ['admin','other','staff','customer']){
      const pending=await signup();emails.push(pending.email);actors[role]=await pending.create();users.push(actors[role].id)
    }
    for(const owner of ['admin','other'])businesses.push(localSql(`select private.provision_business(${q(actors[owner].id)},'Palette LOCAL',${q(`palette-${randomUUID()}`)},false,'UTC');`))
    const [A,B]=businesses
    localSql(`insert into public.business_memberships(business_id,user_id,role) values (${q(A)},${q(actors.staff.id)},'staff');`)
    const path=id=>`/rest/v1/business_presentation?business_id=eq.${id}&select=business_id,card_palette`
    const patch=(actor,id,palette)=>http(path(id),actor,'PATCH',{card_palette:palette},{Prefer:'return=representation'})
    const denied=async(actor,id)=>{const r=await patch(actor,id,'wine');assert.ok(r.status===403||(!actor&&r.status===401)||(r.status===200&&r.data.length===0),`No row changed (HTTP ${r.status})`)}
    await t.test('Default preserves current appearance; Admin persists one palette read anonymously',async()=>{
      assert.equal((await http(path(A),null)).data[0].card_palette,'original')
      const r=await patch(actors.admin,A,'forest');assert.equal(r.status,200);assert.equal(r.data[0].card_palette,'forest')
      assert.equal((await http(path(A),null)).data[0].card_palette,'forest')
      assert.equal((await http(path(B),null)).data[0].card_palette,'original')
      assert.equal((await patch(actors.admin,A,'custom-css')).status,400)
      assert.equal((await patch(actors.admin,A,null)).status,400)
    })
    await t.test('Anon/Customer/Staff/other Admin cannot alter palette; independent Admin can edit B',async()=>{
      for(const actor of [null,actors.customer,actors.staff,actors.other])await denied(actor,A)
      await denied(actors.admin,B)
      assert.equal((await patch(actors.other,B,'sand')).data[0].card_palette,'sand')
      assert.equal((await http(path(A),null)).data[0].card_palette,'forest')
    })
    await t.test('Platform AAL2 adds no write authority',async()=>{
      localSql(`insert into private.platform_admins(user_id) values (${q(actors.customer.id)});`)
      const platform=await mfa(actors.customer);await denied(platform,A)
    })
    await t.test('Inactive business denies own Admin; SAME JWT membership removal denies immediately',async()=>{
      localSql(`update public.businesses set is_active=false where id=${q(A)};`);await denied(actors.admin,A)
      localSql(`update public.businesses set is_active=true where id=${q(A)};delete from public.business_memberships where business_id=${q(A)} and user_id=${q(actors.admin.id)};`)
      await denied(actors.admin,A)
      assert.equal((await http(path(A),null)).data[0].card_palette,'forest')
      assert.equal(localSql('select count(*) from public.point_transactions;'),before)
    })
  }finally{
    // Exact owned IDs/emails only; preserve all pre-existing LOCAL data.
    for(const id of businesses)localSql(`delete from public.business_memberships where business_id=${q(id)};delete from public.business_presentation where business_id=${q(id)};delete from public.business_entitlements where business_id=${q(id)};delete from public.loyalty_settings where business_id=${q(id)};delete from public.businesses where id=${q(id)};`)
    for(const id of users)localSql(`delete from private.platform_admins where user_id=${q(id)};`)
    for(const email of emails)localSql(`delete from auth.users where email=${q(email)};`)
    for(const id of businesses)assert.equal(localSql(`select count(*) from public.businesses where id=${q(id)};`),'0')
    for(const email of emails)assert.equal(localSql(`select count(*) from auth.users where email=${q(email)};`),'0')
    assert.equal(localSql('select count(*) from public.point_transactions;'),before)
  }
})
