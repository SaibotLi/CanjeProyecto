import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {MemoryRouter} from 'react-router-dom'
import {achievements,defaultSettings,validSettings,readAchievementProfile,conditionText} from '../src/features/achievements/achievementModel.ts'
import {equipAchievement,saveAchievementSettings,readAchievements} from '../src/features/achievements/achievementData.ts'
import {ProfilePopover,ProfileIdentity} from '../src/features/achievements/ProfileRewards.tsx'
import {AuthContext} from '../src/features/auth/authContext.ts'
import {initialAuthState} from '../src/features/auth/sessionStore.ts'
const snapshot={enabled:true,settings:{...defaultSettings,enabled:true},visits:3,quiet_visits:0,unlocked:['first','regular'],title:'regular',frame:'regular'}
test('three cosmetics, configurable valid conditions and bounded quiet hours',()=>{
  assert.equal(achievements.length,3)
  assert.equal(validSettings(defaultSettings),true)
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
