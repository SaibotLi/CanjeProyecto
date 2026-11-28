import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {MemoryRouter} from 'react-router-dom'
import {achievements,defaultSettings,validSettings,readAchievementProfile,conditionText,goalOf,bonusOf,progressOf,visibleAchievements,activeIds} from '../src/features/achievements/achievementModel.ts'
import {equipAchievement,saveAchievementSettings,readAchievements,awardManualAchievement} from '../src/features/achievements/achievementData.ts'
import {ProfilePopover,ProfileIdentity} from '../src/features/achievements/ProfileRewards.tsx'
import {AuthContext} from '../src/features/auth/authContext.ts'
import {initialAuthState} from '../src/features/auth/sessionStore.ts'
const snapshot={enabled:true,settings:{...defaultSettings,enabled:true},visits:3,quiet_visits:0,unlocked:['first','regular'],title:'regular',frame:'regular'}
test('Phase 1 catalog, configurable valid conditions and bounded quiet hours',()=>{
  assert.equal(achievements.length,15)
  assert.equal(validSettings(defaultSettings),true)
  assert.equal(defaultSettings.regular_goal,5)
  assert.equal(achievements.filter(a=>a.recommended&&!a.id.startsWith('rank_')).length,8)
  assert.equal(achievements.filter(a=>a.frame).length,6)
  for(const overrides of [{regular_goal:0},{first_goal:4,regular_goal:3},{quiet_days:[]},{quiet_days:[1,1]},{quiet_start:22,quiet_end:4},{quiet_end:25}]) assert.equal(validSettings({...defaultSettings,...overrides}),false)
  assert.match(conditionText('quiet',defaultSettings),/17:00 a 20:00/)
})
test('server response cannot display a locked or disabled reward',()=>{
  assert.equal(readAchievementProfile(snapshot).frame,'regular')
  assert.equal(readAchievementProfile({...snapshot,frame:'quiet'}).frame,null)
  assert.equal(readAchievementProfile({...snapshot,enabled:false}).title,null)
  assert.throws(()=>readAchievementProfile({...snapshot,unlocked:['forged']}))
})
test('equipment RPC derives user from session, never accepts a customer id or claims',async()=>{
  const calls=[]
  const client={rpc:async(name,args)=>{calls.push([name,args]);return {data:snapshot,error:null}}}
  await equipAchievement(client,'business-a','regular','regular')
  assert.deepEqual(calls,[['equip_achievement',{target_business:'business-a',selected_title:'regular',selected_frame:'regular'}]])
  await assert.rejects(saveAchievementSettings(client,'business-a',{...defaultSettings,quiet_days:[]}))
  assert.equal(calls.length,1)
})
test('RPC failures never return local fake unlocks or false success',async()=>{
  const client={rpc:async()=>({data:null,error:{code:'PT403'}})}
  await assert.rejects(readAchievements(client,'a'))
  await assert.rejects(equipAchievement(client,'a','quiet','quiet'))
  await assert.rejects(saveAchievementSettings(client,'a',defaultSettings))
})
const markup=element=>renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(AuthContext.Provider,{value:{...initialAuthState,initializing:false,store:{getClient(){}}}},element)))
test('guest account card is accessible, with login and register and default identity',()=>{
  const html=markup(React.createElement(ProfilePopover))
  assert.match(html,/aria-haspopup="dialog"/)
  assert.match(html,/Crear cuenta/)
  assert.match(html,/Ingresar/)
  assert.match(html,/reward-frame-default/)
  assert.doesNotMatch(markup(React.createElement(ProfileIdentity)),/DESBLOQUEADO/)
})

test('header trigger contains the horizontal identity, not only an avatar icon',()=>{
  const html=markup(React.createElement(ProfilePopover)), trigger=html.slice(0,html.indexOf('</button>'))
  assert.match(trigger,/header-profile-card/)
  assert.match(trigger,/achievement-identity-compact/)
  assert.match(trigger,/achievement-user-name/)
  assert.doesNotMatch(trigger,/<h2/)
})
test('admin preview keeps cosmetic equipment available without inventing customer progress',()=>{
  const preview=readAchievementProfile({...snapshot,enabled:false,admin_preview:true,visits:0,quiet_visits:0,unlocked:['first','regular','quiet'],frame:'quiet'})
  assert.equal(preview.frame,'quiet');assert.equal(preview.visits,0)
  assert.equal(readAchievementProfile({...preview,admin_preview:false}).frame,null)
  assert.throws(()=>readAchievementProfile({...snapshot,admin_preview:'true'}))
})

test('real server progress represents local date and week milestones; only the next future rank appears',()=>{
  const profile=readAchievementProfile({...snapshot,visits:10,quiet_visits:3,progress:{streak_4_weeks:4,first_redemption:1,follow_ig:1},frame_unlocked:['regular','ten_visits'],unlocked:['first','regular','ten_visits','quiet','streak_4_weeks'],frame:'ten_visits'})
  assert.equal(progressOf('streak_4_weeks',profile),4)
  assert.equal(progressOf('quiet',profile),3)
  assert.equal(progressOf('first_redemption',profile),1)
  assert.equal(progressOf('ten_visits',profile),10)
  assert.equal(goalOf('rank_diamond',defaultSettings),75)
  assert.equal(bonusOf('rank_diamond',defaultSettings),500)
  assert.equal(bonusOf('account_verified',defaultSettings),25)
  assert.equal(profile.frame,'ten_visits')
  assert.ok(visibleAchievements(profile).some(a=>a.id==='rank_gold'))
  assert.ok(!visibleAchievements(profile).some(a=>a.id==='rank_platinum'))
  assert.ok(!activeIds(defaultSettings).includes('follow_ig'))
  assert.throws(()=>readAchievementProfile({...snapshot,progress:{streak_4_weeks:-1}}))
  assert.equal(readAchievementProfile({...snapshot,unlocked:['first','second_visit'],frame_unlocked:['second_visit'],frame:'second_visit'}).frame,null)
  assert.equal(validSettings({...defaultSettings,active_ids:['regular','regular']}),false)
  assert.equal(readAchievementProfile({...snapshot,claimed_bonuses:['first'],claimed_bonus_points:{first:25}}).claimed_bonus_points.first,25)
  assert.throws(()=>readAchievementProfile({...snapshot,claimed_bonuses:['first'],claimed_bonus_points:{first:501}}))
})

test('manual approval uses customer code, only manual IDs, and refuses an authenticated self-approval denial',async()=>{
  const calls=[]
  const client={rpc:async(name,args)=>{calls.push([name,args]);return {data:{achievement_id:'follow_ig',awarded:true,already_awarded:false},error:null}}}
  assert.deepEqual(await awardManualAchievement(client,'business-a','ABCD-EFGH-JK','follow_ig'),{alreadyAwarded:false})
  assert.deepEqual(calls,[['award_manual_achievement',{target_business:'business-a',customer_code:'ABCDEFGHJK',achievement_id:'follow_ig'}]])
  await assert.rejects(awardManualAchievement(client,'business-a','ABCD-EFGH-JK','regular'))
  assert.equal(calls.length,1)
  const denied={rpc:async()=>({data:null,error:{message:'self_award_forbidden'}})}
  await assert.rejects(awardManualAchievement(denied,'business-a','ABCD-EFGH-JK','follow_ig'),/propia cuenta/)
})

test('Google Maps links are voluntary and restricted to canonical HTTPS map origins',async()=>{
  const {isGoogleMapsUrl}=await import('../src/features/business/googleMapsUrl.ts')
  const {presentationPayload}=await import('../src/features/business/businessSettings.ts')
  for(const url of ['', 'https://maps.google.com/?q=Valhalla', 'https://www.google.com/maps/place/Valhalla/@-31.8485262,-59.0296323,17z', 'https://maps.app.goo.gl/example', 'https://goo.gl/maps/example']) assert.equal(isGoogleMapsUrl(url),true,url)
  for(const url of ['http://maps.google.com','https://google.com/maps','https://www.google.com/search','https://www.google.com/maps-other','https://maps.google.com.example.test/','https://maps.google.com@example.test','https://example.test/maps','https://maps.google.com:443','https://www.google.com/maps/../search','https://www.google.com/maps/%2E%2e/search','https://maps.google.com/with space','https://maps.google.com/\t','https://maps.google.com/\\example.test','https://maps.google.com/'+ 'a'.repeat(2048)]) assert.equal(isGoogleMapsUrl(url),false,url)
  assert.equal(isGoogleMapsUrl('https://maps.google.com/%ZZ'),false)
  assert.equal(isGoogleMapsUrl('https://maps.google.com/a\u00a0b'),false)
  const draft={name:'Valhalla',tagline:'',description:'',city:'Villaguay',region:'Entre Ríos',country_code:'AR',address:'',contact_phone:'',instagram_handle:'',website_url:'',google_maps_url:'https://maps.app.goo.gl/example',template:'night',accent:'amber'}
  assert.equal(presentationPayload(draft).data.google_maps_url,draft.google_maps_url)
  assert.throws(()=>presentationPayload({...draft,google_maps_url:'https://example.test/maps'}))
})

test('database progress contract uses purchased local dates, longest consecutive-week run, and excludes bonus claims',async()=>{
  // The actual database behavior is exercised with rollback-only fixtures in 11_phase_one_metrics.test.sql.
  const {readFile}=await import('node:fs/promises')
  const sql=await readFile(new URL('../../../supabase/migrations/20261128180000_google_maps_and_achievement_phase_one.sql',import.meta.url),'utf8')
  const sqlCatalog=[...sql.matchAll(/\('([a-z0-9_]+)', '(visits|weeks|quiet|redemptions|manual)', (\d+), (\d+), (true|false), (true|false)\)/g)]
    .map(([,id,metric,goal,bonus,frame,recommended])=>({id,metric,goal:Number(goal),bonus:Number(bonus),frame:frame==='true',recommended:recommended==='true'}))
  assert.deepEqual(sqlCatalog,achievements.map(a=>({id:a.id,metric:a.metric,goal:a.target,bonus:a.points,frame:!!a.frame,recommended:a.recommended})))
  const purchaseProjection=sql.slice(sql.indexOf('create or replace function private.achievement_purchase_times'),sql.indexOf('-- All progress'))
  assert.match(purchaseProjection,/entry_type = 'credit'/)
  assert.match(purchaseProjection,/r\.reverses_id = t\.id/)
  assert.match(purchaseProjection,/created_at at time zone p_timezone/)
  assert.doesNotMatch(purchaseProjection,/achievement_point_claims/)
  assert.match(sql,/count\(distinct local_time::date\)/)
  assert.match(sql,/monday - \(row_number\(\) over \(order by monday\)::integer \* 7\)/)
  assert.match(sql,/visits >= 1 and current_progress >= current_goal/)
  assert.match(sql,/if caller = customer then/)
})
