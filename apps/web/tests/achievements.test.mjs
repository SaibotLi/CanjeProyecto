import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {MemoryRouter} from 'react-router-dom'
import {achievements,eventIds,defaultSettings,validSettings,readAchievementProfile,conditionText,goalOf,bonusOf,progressOf,visibleAchievements,activeIds,isManualAchievementId,enableSeasonalAchievements} from '../src/features/achievements/achievementModel.ts'
import {equipAchievement,saveAchievementSettings,readAchievements,awardManualAchievement} from '../src/features/achievements/achievementData.ts'
import {ProfilePopover,ProfileIdentity} from '../src/features/achievements/ProfileRewards.tsx'
import {AuthContext} from '../src/features/auth/authContext.ts'
import {initialAuthState} from '../src/features/auth/sessionStore.ts'
import {SeasonalAchievementSettings} from '../src/features/achievements/SeasonalAchievementSettings.tsx'
const snapshot={enabled:true,settings:{...defaultSettings,enabled:true},visits:3,quiet_visits:0,unlocked:['first','regular'],title:'regular',frame:'regular'}
test('Phase 1 catalog, configurable valid conditions and bounded quiet hours',()=>{
  const phaseOne=achievements.filter(a=>!a.id.startsWith('event_'))
  assert.equal(phaseOne.length,24)
  assert.equal(validSettings(defaultSettings),true)
  assert.equal(defaultSettings.regular_goal,5)
  assert.equal(phaseOne.filter(a=>a.recommended&&!a.id.startsWith('rank_')).length,14)
  assert.equal(phaseOne.filter(a=>a.frame).length,22)
  assert.equal(achievements.find(a=>a.id==='three_visits').frame,'Gatito')
  assert.equal(achievements.find(a=>a.id==='streak_4_weeks').frame,'Demonio')
  assert.equal(achievements.find(a=>a.id==='quiet').frame,'Lunático')
  assert.equal(eventIds.length,6)
  for(const overrides of [{regular_goal:0},{first_goal:4,regular_goal:3},{quiet_days:[]},{quiet_days:[1,1]},{quiet_start:22,quiet_end:4},{quiet_end:25}]) assert.equal(validSettings({...defaultSettings,...overrides}),false)
  assert.match(conditionText('quiet',defaultSettings),/17:00 a 20:00/)
})
test('server response cannot display a locked or disabled reward',()=>{
  assert.equal(readAchievementProfile(snapshot).frame,'regular')
  assert.equal(readAchievementProfile({...snapshot,frame:'quiet'}).frame,null)
  const unlockedQuiet = {...snapshot,unlocked:['regular','quiet'],frame_unlocked:['regular','quiet'],frame:'quiet'}
  assert.equal(readAchievementProfile(unlockedQuiet).frame,'quiet')
  assert.throws(()=>readAchievementProfile({...unlockedQuiet,frame_unlocked:['quiet','quiet']}))
  assert.equal(readAchievementProfile({...snapshot,enabled:false}).title,null)
  assert.throws(()=>readAchievementProfile({...snapshot,unlocked:['forged']}))
})

test('Seasonal cosmetics require explicit server unlock and remain manually awardable',()=>{
  for (const id of eventIds) {
    assert.equal(isManualAchievementId(id),true)
    const eventProfile={...snapshot,frame:id,unlocked:[id],frame_unlocked:[id],real_unlocked:[id]}
    assert.equal(readAchievementProfile(eventProfile).frame,id)
    assert.equal(readAchievementProfile({...eventProfile,unlocked:[]}).frame,null)
    assert.equal(readAchievementProfile({...eventProfile,frame_unlocked:[]}).frame,null)
    assert.match(conditionText(id,defaultSettings),/validación presencial/)
  }
})
test('Existing merchant settings keep opt-outs; seasonal activation adds only the seasonal IDs and persists through the existing RPC',async()=>{
  const old={...defaultSettings,enabled:true,quiet_goal:8,regular_bonus:75,active_ids:['first','regular','quiet']}
  const next=enableSeasonalAchievements(old)
  assert.deepEqual(next,{...old,active_ids:[...old.active_ids,...eventIds]})
  assert.deepEqual(enableSeasonalAchievements(next),next)
  assert.equal(enableSeasonalAchievements({...old,enabled:false}).enabled,false)
  assert.deepEqual(old.active_ids,['first','regular','quiet'])
  const before=readAchievementProfile({...snapshot,settings:old,admin_preview:true,unlocked:['first','regular','quiet'],real_unlocked:[],frame_unlocked:['regular','quiet']})
  assert.equal(visibleAchievements(before).filter(a=>eventIds.includes(a.id)).length,0)
  const calls=[]
  const client={rpc:async(name,args)=>{
    calls.push([name,args])
    return {data:{...before,settings:next,unlocked:[...before.unlocked,...eventIds],frame_unlocked:[...before.frame_unlocked,...eventIds]},error:null}
  }}
  const stored=await saveAchievementSettings(client,'old-tenant',next)
  assert.deepEqual(calls,[['save_achievement_settings',{target_business:'old-tenant',settings:next}]])
  assert.equal(visibleAchievements(stored).filter(a=>eventIds.includes(a.id)).length,6)
  assert.ok(eventIds.every(id=>stored.frame_unlocked.includes(id)))
  assert.deepEqual(stored.real_unlocked,[],'Admin preview never invents real eligibility for bonuses')
})
test('Seasonal settings display all six frame previews even for a saved pre-event configuration',()=>{
  const old={...defaultSettings,enabled:true,active_ids:['regular']}
  const render=(settings,saved,disabled=false)=>renderToStaticMarkup(React.createElement(SeasonalAchievementSettings,{settings,saved,disabled,onToggle(){},onActivateAll(){}}))
  const html=render(old,old)
  assert.match(html,/0 de 6 guardados/)
  assert.match(html,/Activar todos los eventos y guardar/)
  for(const id of eventIds) {
    assert.match(html,new RegExp('reward-frame-'+id))
    assert.match(html,new RegExp(achievements.find(a=>a.id===id).name))
  }
  assert.equal((html.match(/type="checkbox"/g)??[]).length,6)
  assert.doesNotMatch(html,/checked=""/)
  const activated=enableSeasonalAchievements(old)
  const updated=render(activated,activated)
  assert.match(updated,/6 de 6 guardados/)
  assert.equal((updated.match(/checked=""/g)??[]).length,6)
  assert.match(updated,/<button[^>]+disabled=""[^>]*>Activar todos los eventos y guardar/)
})
test('All seasonal awards and equipment use typed RPCs, reject inactive events and are confirmed by server response',async()=>{
  for(const id of eventIds){
    const calls=[]
    const client={rpc:async(name,args)=>{
      calls.push([name,args])
      if(name==='award_manual_achievement')return{data:{achievement_id:id,awarded:true,already_awarded:false},error:null}
      return{data:{...snapshot,unlocked:[id],real_unlocked:[id],frame_unlocked:[id],title:id,frame:id},error:null}
    }}
    assert.deepEqual(await awardManualAchievement(client,'tenant','ABCD-EFGH-JK',id),{alreadyAwarded:false})
    assert.equal((await equipAchievement(client,'tenant',id,id)).frame,id)
    assert.deepEqual(calls.map(([name])=>name),['award_manual_achievement','equip_achievement'])
    await assert.rejects(awardManualAchievement({rpc:async()=>({data:null,error:{message:'achievement_disabled'}})},'tenant','ABCD-EFGH-JK',id),/no está activo/)
  }
})
test('equipment RPC derives user from session, never accepts a customer id or claims',async()=>{
  const calls=[]
  const client={rpc:async(name,args)=>{calls.push([name,args]);return {data:snapshot,error:null}}}
  await equipAchievement(client,'business-a','regular','regular')
  assert.deepEqual(calls,[['equip_achievement',{target_business:'business-a',selected_title:'regular',selected_frame:'regular'}]])
    await equipAchievement(client,'business-a',null,null)
    assert.deepEqual(calls[1],['equip_achievement',{target_business:'business-a',selected_title:null,selected_frame:null}])
  await assert.rejects(saveAchievementSettings(client,'business-a',{...defaultSettings,quiet_days:[]}))
    assert.equal(calls.length,2)
})
test('RPC failures never return local fake unlocks or false success',async()=>{
  const client={rpc:async()=>({data:null,error:{code:'PT403'}})}
  await assert.rejects(readAchievements(client,'a'))
  await assert.rejects(equipAchievement(client,'a','quiet','quiet'))
  await assert.rejects(saveAchievementSettings(client,'a',defaultSettings))
})
const markup=element=>renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(AuthContext.Provider,{value:{...initialAuthState,initializing:false,store:{getClient(){}}}},element)))
test('guest account card is accessible and preview-only',()=>{
  const html=markup(React.createElement(ProfilePopover))
  assert.match(html,/aria-haspopup="dialog"/)
  assert.doesNotMatch(html,/Crear cuenta|Ingresar|Personalizar perfil|href=/)
  assert.match(html,/Tu tarjeta/)
  assert.match(html,/reward-frame-default/)
  assert.doesNotMatch(html,/achievement-identity-points|0 PTS/)
  assert.doesNotMatch(markup(React.createElement(ProfileIdentity)),/DESBLOQUEADO/)
})

test('public header trigger contains the horizontal identity',()=>{
  const html=markup(React.createElement(ProfilePopover)), trigger=html.slice(0,html.indexOf('</button>'))
  assert.match(trigger,/header-profile-card/)
  assert.match(trigger,/achievement-identity-compact/)
  assert.match(trigger,/achievement-user-name/)
  assert.doesNotMatch(trigger,/<h2/)
})
test('workspaces show the avatar trigger and keep the profile dialog available',()=>{
  const html=markup(React.createElement(ProfilePopover,{avatarOnly:true}))
  const trigger=html.slice(0,html.indexOf('</button>'))
  assert.match(trigger,/header-profile-avatar/)
  assert.match(trigger,/user-avatar/)
  assert.doesNotMatch(trigger,/achievement-identity-compact/)
  assert.match(html,/Tu tarjeta/)
})
test('admin preview keeps cosmetic equipment available without inventing customer progress',()=>{
  const preview=readAchievementProfile({...snapshot,enabled:false,admin_preview:true,visits:0,quiet_visits:0,unlocked:['first','regular','quiet'],frame:'quiet'})
  assert.equal(preview.frame,'quiet');assert.equal(preview.visits,0)
  assert.equal(readAchievementProfile({...preview,admin_preview:false}).frame,null)
  assert.throws(()=>readAchievementProfile({...snapshot,admin_preview:'true'}))
})

test('real server progress represents local date and week milestones; all enabled rank milestones appear in order',()=>{
  const profile=readAchievementProfile({...snapshot,visits:10,quiet_visits:3,progress:{streak_4_weeks:4,first_redemption:1,follow_ig:1},frame_unlocked:['regular','ten_visits'],unlocked:['first','regular','ten_visits','quiet','streak_4_weeks'],frame:'ten_visits'})
  assert.equal(progressOf('streak_4_weeks',profile),4)
  assert.equal(progressOf('quiet',profile),3)
  assert.equal(progressOf('first_redemption',profile),1)
  assert.equal(progressOf('ten_visits',profile),10)
  assert.equal(goalOf('rank_diamond',defaultSettings),75)
  assert.equal(bonusOf('rank_diamond',defaultSettings),0)
  assert.equal(bonusOf('account_verified',defaultSettings),15)
  assert.equal(profile.frame,'ten_visits')
  assert.ok(visibleAchievements(profile).some(a=>a.id==='rank_gold'))
  assert.deepEqual(visibleAchievements(profile).filter(a=>a.id.startsWith('rank_')).map(a=>a.id),['rank_gold','rank_platinum','rank_emerald','rank_diamond','rank_retro','rank_cyber','rank_imperial'])
  assert.ok(!activeIds(defaultSettings).includes('follow_ig'))
  assert.throws(()=>readAchievementProfile({...snapshot,progress:{streak_4_weeks:-1}}))
  assert.equal(readAchievementProfile({...snapshot,unlocked:['first','second_visit'],frame_unlocked:['second_visit'],frame:'second_visit'}).frame,'second_visit')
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
  const draft={name:'Valhalla',tagline:'',description:'',city:'Villaguay',region:'Entre R�os',country_code:'AR',address:'',contact_phone:'',instagram_handle:'',website_url:'',google_maps_url:'https://maps.app.goo.gl/example',template:'night',accent:'amber'}
  assert.equal(presentationPayload(draft).data.google_maps_url,draft.google_maps_url)
  assert.throws(()=>presentationPayload({...draft,google_maps_url:'https://example.test/maps'}))
})

test('database progress contract uses purchased local dates, longest consecutive-week run, and excludes bonus claims',async()=>{
  // The actual database behavior is exercised with rollback-only fixtures in 11_phase_one_metrics.test.sql.
  const {readFile}=await import('node:fs/promises')
  const sql=await readFile(new URL('../../../supabase/migrations/20261128180000_google_maps_and_achievement_phase_one.sql',import.meta.url),'utf8')
  // The latest additive migration owns the catalog contract without rewriting
  // any already-applied migration; progress logic remains the same.
  const lunaticoMigration=await readFile(new URL('../../../supabase/migrations/20261128220000_quiet_lunatico_frame.sql',import.meta.url),'utf8')
  const currentCatalog=await readFile(new URL('../../../supabase/migrations/20261129000000_event_frames_contract.sql',import.meta.url),'utf8')
  const collectibleCatalog=await readFile(new URL('../../../supabase/migrations/20261129090000_monthly_podium_collectibles.sql',import.meta.url),'utf8')
  const sqlCatalog=[...collectibleCatalog.matchAll(/\('([a-z0-9_]+)', '(visits|weeks|quiet|redemptions|manual|ranking)', (\d+), (\d+), (true|false), (true|false)\)/g)]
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
  assert.match(lunaticoMigration,/and not \(frames \? l\.frame_id\)/)
  assert.match(lunaticoMigration,/private\.reward_user\(\)/)
  assert.doesNotMatch(lunaticoMigration,/grant\s+(?:select|insert|update|delete)\s+on\s+public\./i)
  for(const id of eventIds) assert.match(collectibleCatalog,new RegExp(`'${id}'`))
  assert.match(currentCatalog,/c\.metric = 'manual'/)
  assert.match(currentCatalog,/private\.loyalty_operator\(p_business, false, true\)/)
  assert.match(currentCatalog,/if caller = customer then/)
  assert.match(currentCatalog,/private\.achievement_purchase_times\(p_business, customer, zone\)/)
  assert.doesNotMatch(currentCatalog,/grant\s+(?:select|insert|update|delete)\s+on\s+public\./i)
})

test('All 28 collectible milestones are visible, with calendar rules for Christmas and New Year', async()=>{
  assert.deepEqual(visibleAchievements({...snapshot,settings:{...snapshot.settings,active_ids:achievements.map(a=>a.id)}}).filter(a=>a.frame).map(a=>a.id),achievements.filter(a=>a.frame).map(a=>a.id))
  assert.equal(achievements.filter(a=>a.frame).length,28)
  assert.match(conditionText('event_christmas',defaultSettings),/23 al 26 de diciembre/)
  assert.match(conditionText('event_new_year',defaultSettings),/30 de diciembre al 2 de enero/)
  assert.match(conditionText('event_neon_night',defaultSettings),/validación presencial/)
  const {readFile}=await import('node:fs/promises')
  const sql=await readFile(new URL('../../../supabase/migrations/20261129020000_seasonal_purchase_achievements.sql',import.meta.url),'utf8')
  assert.match(sql,/security definer set search_path = ''/)
  assert.match(sql,/private\.achievement_purchase_times\(p_business, caller, b\.timezone\)/)
  assert.match(sql,/extract\(month from local_time\) = 12 and extract\(day from local_time\) between 23 and 26/)
  assert.match(sql,/extract\(month from local_time\) = 12 and extract\(day from local_time\) between 30 and 31/)
  assert.match(sql,/extract\(month from local_time\) = 1 and extract\(day from local_time\) between 1 and 2/)
  assert.match(sql,/when manual_ids \? a\.id then 1/)
  assert.match(sql,/when a\.id = 'event_christmas' and christmas_purchase then 1/)
  assert.match(sql,/when a\.id = 'event_new_year' and new_year_purchase then 1/)
  assert.doesNotMatch(sql,/when a\.id = 'event_neon_night'/)
  assert.match(sql,/active and \(cfg->'active_ids'\) \? a\.id and visits >= 1/)
  assert.doesNotMatch(sql,/grant\s+(?:select|insert|update|delete)\s+on\s+public\./i)
})
test('Profile balance is authoritative, optional for older servers, and never coerced to a fake zero',()=>{
  assert.equal(readAchievementProfile(snapshot).balance,undefined)
  assert.equal(readAchievementProfile({...snapshot,balance:null}).balance,null)
  assert.equal(readAchievementProfile({...snapshot,balance:'0'}).balance,'0')
  assert.equal(readAchievementProfile({...snapshot,balance:'-15'}).balance,'-15')
  assert.equal(readAchievementProfile({...snapshot,balance:'90071992547409930'}).balance,'90071992547409930')
  for(const balance of [0,150,'1.5','NaN','<script>']) assert.throws(()=>readAchievementProfile({...snapshot,balance}))
})

test('Seasonal onboarding appends missing IDs only to active programs and profile returns caller-only balance',async()=>{
  const {readFile}=await import('node:fs/promises')
  const sql=await readFile(new URL('../../../supabase/migrations/20261129030000_seasonal_backfill_and_profile_balance.sql',import.meta.url),'utf8')
  assert.match(sql,/set active_ids = s\.active_ids \|\| array\(/)
  assert.match(sql,/where not \(event_id = any\(s\.active_ids\)\) order by position/)
  assert.match(sql,/where s\.enabled/)
  assert.match(sql,/e\.business_id = s\.business_id and e\.loyalty_enabled/)
  assert.match(sql,/\ncreate or replace function private\.achievement_profile\(p_business uuid\)/)
  assert.match(sql,/caller uuid := private\.reward_user\(\)/)
  assert.match(sql,/'balance', case when b\.is_active[\s\S]*?private\.reward_balance\(p_business, caller\)::text else null end/)
  assert.match(sql,/when a\.id = 'event_christmas' and christmas_purchase then 1/)
  assert.match(sql,/when a\.id = 'event_new_year' and new_year_purchase then 1/)
  assert.doesNotMatch(sql,/grant\s+(?:select|insert|update|delete)\s+on\s+public\./i)
  assert.match(sql,/notify pgrst, 'reload schema';\s*commit;/)
})
test('Every collectible has a corresponding WebP with measured aperture and catalog entry', async () => {
  const {readFile, readdir} = await import('node:fs/promises')
  const {default: artwork} = await import('../src/features/achievements/frameArtwork.ts')
  const ids = achievements.filter(a => a.frame).map(a => a.id).sort()
  assert.deepEqual(Object.keys(artwork).sort(), ids)
  const root = new URL('../public/frames/', import.meta.url)
  assert.deepEqual((await readdir(root)).filter(f => f.endsWith('.webp')).sort(), ids.map(id => id + '.webp'))
  for (const id of ids) {
    const bytes = await readFile(new URL(id + '.webp', root))
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
    assert.ok(artwork[id].avatarX > 0 && artwork[id].avatarSize > 0)
  }
})
test('Recalibrated bonus economy is 380 points total and cosmetic milestones have no points', () => {
  const expected = {account_verified:15,first:35,second_visit:40,regular:50,quiet:60,streak_4_weeks:75,first_redemption:25,follow_ig:20,story_mention:60}
  assert.equal(achievements.reduce((sum,a)=>sum+bonusOf(a.id,defaultSettings),0),380)
  for(const a of achievements) assert.equal(bonusOf(a.id,defaultSettings),expected[a.id] ?? 0,a.id)
})
test('Monthly podium cosmetics use immutable finalized rank awards, never manual or preview unlocks', async()=>{
  const {readFile}=await import('node:fs/promises')
  const sql=await readFile(new URL('../../../supabase/migrations/20261129090000_monthly_podium_collectibles.sql',import.meta.url),'utf8')
  assert.match(sql,/ranking_monthly_cosmetics enable row level security/)
  assert.match(sql,/insert into public\.ranking_monthly_cosmetics[\s\S]*where p_period = 'monthly'/)
  assert.match(sql,/a\.metric <> 'ranking' and admin_preview/)
  assert.match(sql,/r\.period_kind='monthly'/)
  for(const a of achievements.filter(a=>a.id.startsWith('monthly_top_'))){assert.equal(a.metric,'ranking');assert.equal(a.points,0);assert.equal(isManualAchievementId(a.id),false)}
})
test('Framed and default cards place balance before identity text, including zero',async()=>{
 const {ProfileFrameCard}=await import('../src/features/achievements/ProfileFrameCard.tsx')
 for(const frame of [null,'first'])for(const compact of [false,true]){
 const html=renderToStaticMarkup(React.createElement(ProfileFrameCard,{frame,compact,avatar:null,name:'Customer',title:'Recién llegado',balance:'0'}))
 assert.ok(html.indexOf('achievement-identity-points')<html.indexOf('achievement-user-name'))
 assert.equal((html.match(/0 PTS/g)||[]).length,1)
 }
})

test('Quick profile editor is enabled across customer and admin header cards while keeping ordinary cards non-editable',()=>{
 const layout=readFileSync(new URL('../src/layouts/CustomerLayout.tsx',import.meta.url),'utf8')
 const adminLayout=readFileSync(new URL('../src/layouts/AdminLayout.tsx',import.meta.url),'utf8')
 const popup=readFileSync(new URL('../src/features/achievements/ProfileRewards.tsx',import.meta.url),'utf8')
 const editor=readFileSync(new URL('../src/features/achievements/QuickProfileEditor.tsx',import.meta.url),'utf8')
 const header=readFileSync(new URL('../src/components/SiteHeader.tsx',import.meta.url),'utf8')
 assert.match(layout,/<SiteHeader avatarOnly=/)
 assert.match(adminLayout,/<SiteHeader avatarOnly\/>/)
 assert.match(header,/<ProfilePopover avatarOnly=/)
 assert.match(popup,/ProfilePopover\(\{editable=true, avatarOnly=false\}/)
 assert.match(popup,/open&&\(editable&&auth.session/)
 assert.match(editor,/import\('\.\.\/auth\/AvatarEditor'\)/)
 assert.match(editor,/Ir a mi perfil y ver logros/)
})

test('Monthly podium equipment is authorized for admins but genuine wins remain award-based',async()=>{
  const sql=readFileSync(new URL('../../../supabase/migrations/20261201110000_admin_monthly_podium_equipment.sql',import.meta.url),'utf8')
  assert.match(sql,/admin_preview := b\.is_active and private\.is_business_admin\(p_business\)/)
  assert.match(sql,/if \(admin_preview and \(cfg->'active_ids'\) \? a\.id\) or real_unlocked \? a\.id then/)
  assert.match(sql,/a\.metric = 'ranking'[\s\S]*current_progress >= current_goal[\s\S]*real_unlocked :=/)
  assert.match(sql,/security definer set search_path = ''/)
  assert.doesNotMatch(sql,/grant\s+(?:select|insert|update|delete)\s+on\s+public\./i)
  const ids=['monthly_top_1','monthly_top_2','monthly_top_3']
  const admin=readAchievementProfile({...snapshot,admin_preview:true,unlocked:[...snapshot.unlocked,...ids],frame_unlocked:['regular',...ids],real_unlocked:[],frame:ids[0]})
  assert.equal(admin.frame,ids[0])
  assert.ok(ids.every(id=>admin.frame_unlocked.includes(id)))
  assert.equal(admin.real_unlocked.length,0)
  assert.equal(readAchievementProfile({...snapshot,frame:ids[0]}).frame,null)
})

test('Menu route matching keeps profile personalization available after returning with a trailing slash',async()=>{
 const {matchPath}=await import('react-router-dom')
 for(const pathname of ['/valhalla-space','/valhalla-space/'])assert.ok(matchPath({path:'/valhalla-space',end:true},pathname))
 assert.equal(matchPath({path:'/valhalla-space',end:true},'/valhalla-space/profile'),null)
 const layout=readFileSync(new URL('../src/layouts/CustomerLayout.tsx',import.meta.url),'utf8')
 assert.match(layout,/matchPath\(\{path:businessPath\(business.slug\),end:true\},pathname\)/)
})
test('Editable cards render the avatar directly with a separate transparent button',async()=>{
 const {ProfileFrameCard}=await import('../src/features/achievements/ProfileFrameCard.tsx')
 const html=renderToStaticMarkup(React.createElement(ProfileFrameCard,{frame:'monthly_top_1',name:'Admin',title:'Socio',avatar:React.createElement('img',{src:'/avatar.webp',alt:''}),onEditAvatar:()=>{}}))
 assert.match(html,/class="frame-avatar"><img[^>]+\/><button[^>]+class="quick-profile-avatar"/)
 assert.match(html,/width="1100" height="565"/)
})
test('Achievement cards use SVG sigils instead of placeholder question marks and provide interactive admin preview',()=>{
 for(const a of achievements) assert.doesNotMatch(String(a.icon),/\?/)
 const jsx=readFileSync(new URL('../src/features/achievements/ProfileRewards.tsx',import.meta.url),'utf8')
 assert.match(jsx,/<span className="achievement-sigil" aria-hidden="true"><Icon name=\{achievement\.icon\} \/><\/span>/)
 assert.match(jsx,/className="achievement-state achievement-preview-toggle"/)
 assert.match(jsx,/showInlinePreview/)
})
