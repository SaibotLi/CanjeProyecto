import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { ManagementNavigation } from '../src/features/admin/ManagementNavigation.tsx'
import { managementNavigation } from '../src/features/admin/managementNavigationModel.ts'
import { canAffordReward, filterRewardOffers } from '../src/features/loyalty/rewardCatalog.ts'
import { cardPaletteStyle, cardPalettes } from '../src/features/business/cardPalettes.ts'
import { createVisibleRefresh } from '../src/lib/visibleRefresh.ts'
import { createInflightReads } from '../src/lib/inflightReads.ts'
import { createOperationRegistry } from '../src/features/loyalty/operationRegistry.ts'
import { ProfileFrameCard } from '../src/features/achievements/ProfileFrameCard.tsx'
import { achievements } from '../src/features/achievements/achievementModel.ts'
import { businessDestination } from '../src/features/business/businessRoutes.ts'

const slug = 'cafe-demo'
const renderNav = (role, loyaltyEnabled, pathname) => renderToStaticMarkup(React.createElement(MemoryRouter, {initialEntries:[pathname]}, React.createElement(ManagementNavigation, {slug, loyaltyEnabled, role})))

test('Management navigation offers a direct return to the public menu, preserves every tenant route and never exposes admin controls to Staff', () => {
  const admin = managementNavigation(slug, true, 'admin')
  assert.equal(admin.primary.length, 4)
  assert.deepEqual(admin.primary.map(link => link.section), ['','operar','admin/products','admin/metrics'])
  assert.ok(admin.more.some(link => link.section === 'admin/settings'))
  assert.ok(admin.more.some(link => link.section === 'admin/share'))
  assert.ok(admin.more.some(link => link.section === 'admin/achievements' && link.label === 'Logros'))
  assert.equal(businessDestination(`/${slug}/admin/achievements`),`/${slug}/admin/achievements`)
  for (const link of [...admin.primary,...admin.catalog,...admin.more]) assert.ok(link.to.startsWith(`/${slug}`))
  const staff = renderNav('staff', true, `/${slug}/operar`)
  assert.match(staff, /Herramientas de barra/)
  assert.equal(managementNavigation(slug, true, 'staff').primary.filter(link => link.to === `/${slug}`).length, 1)
  assert.match(staff, /Volver al inicio/)
  assert.doesNotMatch(staff, /\/admin|Métricas|Mi comercio/)
  assert.match(staff, /aria-current="page"/)
  const catalogOnly = renderNav('admin', false, `/${slug}/admin`)
  assert.doesNotMatch(catalogOnly, /\/operar/)
  assert.match(catalogOnly, /Métricas/)
  const catalog = renderNav('admin', true, `/${slug}/admin/categories`)
  assert.match(catalog, /Editar carta/)
  assert.match(catalog, /Categorías/)
  assert.match(catalog, /aria-expanded="false"/)
})

test('Affordability is derived from confirmed balances with exact integers and never includes paused offers', () => {
  const offers = [
    {id:'first', enabled:true, reward_type:'free_item', points_cost:'250'},
    {id:'paused', enabled:false, reward_type:'free_item', points_cost:'25'},
    {id:'later', enabled:true, reward_type:'discount', points_cost:'9007199254740993'},
  ]
  assert.deepEqual(filterRewardOffers(offers,'available',249n), [])
  assert.deepEqual(filterRewardOffers(offers,'available',250n).map(o=>o.id), ['first'])
  assert.equal(canAffordReward(offers[2],9007199254740992n),false)
  assert.deepEqual(filterRewardOffers(offers,'deals',0n).map(o=>o.id), ['later'])
  assert.deepEqual(filterRewardOffers(offers,'all',0n),offers)
})

function luminance(hex) {
  const [r,g,b] = hex.slice(1).match(/../g).map(value => parseInt(value,16)/255).map(channel => channel <= .04045 ? channel/12.92 : ((channel+.055)/1.055)**2.4)
  return .2126*r+.7152*g+.0722*b
}
test('Badge ink/background pairs meet 4.5:1 in both light and dark modes and every curated palette maps to one pair', () => {
  const css = readFileSync(new URL('../src/components/points-badge.css', import.meta.url),'utf8')
  const token = name => css.match(new RegExp(`--points-${name}:(#[0-9a-f]{6})`,'i'))?.[1]
  for (const tone of ['dark','light']) {
    const values = [luminance(token(`${tone}-bg`)),luminance(token(`${tone}-ink`))].sort((a,b)=>b-a)
    assert.ok((values[0]+.05)/(values[1]+.05)>=4.5, `${tone} contrast`)
  }
  for (const palette of cardPalettes) {
    if (palette.id === 'original') continue
    const variables = cardPaletteStyle(palette.id)
    const tone = ['sand','sage'].includes(palette.id) ? 'light' : 'dark'
    assert.equal(variables['--card-points-bg'],`var(--points-${tone}-bg)`)
    assert.equal(variables['--card-points-ink'],`var(--points-${tone}-ink)`)
  }
})

test('Focus and visibility notifications coalesce immediately without delaying the first permission refresh', () => {
  let now=0, visible=true, calls=0
  const refresh=createVisibleRefresh(()=>calls++,()=>visible,()=>now,150)
  refresh(); assert.equal(calls,1)
  now=20;refresh();assert.equal(calls,1)
  visible=false;now=500;refresh();assert.equal(calls,1)
  visible=true;refresh();assert.equal(calls,2)
})

test('Every cosmetic frame renders optimized artwork and readable identity in both card sizes', () => {
  for(const achievement of achievements.filter(a=>a.frame)) for(const compact of [false,true]) {
    const html=renderToStaticMarkup(React.createElement(ProfileFrameCard,{frame:achievement.id,compact,avatar:React.createElement('span',{className:'user-avatar'}),name:'Nombre de cliente',title:achievement.title,business:'Cards QA',balance:'150'}))
    assert.ok(html.includes(`reward-frame-${achievement.id}`))
    assert.match(html,/frame-artwork/)
    assert.match(html,/width="1100" height="565"/)
    assert.match(html,achievement.id.startsWith('monthly_top_') ? /--copy-right:10%;--copy-y:51\.15%/ : /--copy-right:6\.909%;--copy-y:51\.327%/)
    assert.ok(html.includes('/frames/'+achievement.id+'.webp'))
    const bytes=readFileSync(new URL('../public/frames/'+achievement.id+'.webp',import.meta.url)); assert.equal(bytes.toString('ascii',8,12),'WEBP'); assert.ok(bytes.length<100000)
    assert.match(html,/Nombre de cliente/)
    assert.match(html,/achievement-identity-points-separated/)
    assert.match(html,/achievement-identity-points">.*?150 PTS.*?achievement-user-name.*?achievement-equipped-title/s)
    assert.equal(html.includes('achievement-identity-hexagon'),achievement.id==='rank_diamond')

  }
  const css=readFileSync(new URL('../src/features/achievements/profile-frames.css',import.meta.url),'utf8')
  assert.match(css,/overflow:visible/)
  assert.match(css,/\.frame-artwork[^{]*\{[^}]*object-fit:fill/)
  assert.match(css,/\.achievement-identity-framed \.achievement-user-name\s*\{\s*color:#fff/)
  assert.match(css,/forced-colors:active/)
  assert.match(css,/\.achievement-identity-framed\.achievement-identity-compact \.achievement-equipped-title\s*\{[^}]*white-space:normal/)
  assert.match(css,/inset-inline:var\(--copy-x\) var\(--copy-right\)/)
})

test('Shared outstanding reads never reuse a different identity, client or settled data', async () => {
  const read=createInflightReads(), a={}, b={}
  let calls=0,resolve
  const load=()=>{calls++;return new Promise(r=>{resolve=r})}
  const first=read(a,'user1:tenant1:revision1',load)
  const second=read(a,'user1:tenant1:revision1',load)
  assert.equal(first,second)
  const other=read(b,'user1:tenant1:revision1',async()=>2)
  const identity=read(a,'user2:tenant1:revision1',async()=>3)
  await Promise.resolve();assert.equal(calls,1);resolve(1)
  assert.equal(await first,1);assert.equal(await other,2);assert.equal(await identity,3)
  assert.equal(await read(a,'user1:tenant1:revision1',async()=>4),4)
  await assert.rejects(read(a,'error',async()=>{throw Error('read failed')}))
  assert.equal(await read(a,'error',async()=>5),5)
})

test('Operation registry keeps a sending or unrecoverable intent but releases healthy idle memory', () => {
  const queue=new Set(),schedule=fn=>{queue.add(fn);return ()=>queue.delete(fn)}
  const flush=()=>{for(const fn of [...queue]){queue.delete(fn);fn()}}
  const listeners=new Set();let state={status:'idle',storageError:false}
  const store={getSnapshot:()=>state,subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)}}
  const advance=next=>{state=next;for(const f of [...listeners])f()}
  const registry=createOperationRegistry(schedule), key='endpoint:user:tenant'
  assert.equal(registry.get(key,()=>store),store)
  const release=registry.retain(key,store)
  advance({status:'sending',storageError:false});release();flush();assert.equal(registry.size(),1)
  assert.equal(registry.get(key,()=>{throw Error('must retain sending instance')}),store)
  advance({status:'uncertain',storageError:true});flush();assert.equal(registry.size(),1)
  advance({status:'uncertain',storageError:false});flush();assert.equal(registry.size(),0)
})

test('Compact achievement cards keep progress and reward labels in shared rows with accessible actions',()=>{
  const jsx=readFileSync(new URL('../src/features/achievements/ProfileRewards.tsx',import.meta.url),'utf8')
  const css=readFileSync(new URL('../src/features/achievements/achievements.css',import.meta.url),'utf8')
  assert.match(jsx,/achievement-card-top[\s\S]*?<h3>\{achievement.name\}<\/h3>/)
  assert.match(jsx,/achievement-reward-row[\s\S]*?achievement-reward-title[\s\S]*?achievement-frame-preview/)
  assert.match(jsx,/achievement-progress-row"><progress[\s\S]*?progressUnit/)
  assert.match(css,/\.achievement-equip-actions button\s*\{[^}]*min-height:44px/)
})

test('Profile header keeps a single mobile row with balance in an independent upper-right row',()=>{
  const css=readFileSync(new URL('../src/features/achievements/profile-frames.css',import.meta.url),'utf8')
  const layout=readFileSync(new URL('../src/features/achievements/achievements.css',import.meta.url),'utf8')
  assert.match(css,/\.app-shell:not\(\.admin-shell\) \.header-profile-card:has\(\.achievement-identity-framed\)\s*\{\s*flex-basis:54%/)
  assert.match(css,/\.header-profile-card:has\(\.achievement-identity-framed\)\s*\{\s*flex:0 1 17rem; max-width:17rem/)
  assert.doesNotMatch(layout,/\.header-inner:has\([^\r\n]*achievement-identity-framed/)
  assert.match(css,/\.achievement-identity-framed\.achievement-identity-compact \.achievement-identity-points \.points-badge\s*\{[^}]*font-size:clamp\(\.58rem,3\.5cqw,\.8rem\)/)
  assert.match(css,/\.achievement-identity-points \.points-badge-bolt\s*\{\s*font-size:1em/)
  assert.match(css,/points-separated > \.achievement-identity-copy > \.achievement-identity-points\s*\{[^}]*position:static/)
  assert.match(css,/points-separated > \.achievement-identity-copy\s*\{[^}]*top:var\(--avatar-y\); align-self:center/)
  assert.match(css,/flex-wrap:nowrap/)
  assert.match(css,/flex-basis:22rem; max-width:22rem/)
})

test('Points and rewards share the large balance badge; rewards strip contains only balance and tickets', () => {
  const points = readFileSync(new URL('../src/pages/PointsPage.tsx',import.meta.url),'utf8')
  const rewards = readFileSync(new URL('../src/pages/RewardsPage.tsx',import.meta.url),'utf8')
  assert.match(points, /className="balance-number"[^>]*>[\s\S]*?<PointsBadge large>\{formatPoints\(result\.data\.balance\)\} PTS<\/PointsBadge>/)
  assert.match(rewards, /Tu saldo <PointsBadge large>/)
  assert.match(rewards, /href="#my-vouchers">Mis tickets/)
  assert.doesNotMatch(rewards, /rewards-balance-detail/)
})

test('Management header reserves identity space without a separate return-to-menu button',()=>{
 const layout=readFileSync(new URL('../src/layouts/AdminLayout.tsx',import.meta.url),'utf8')
 const css=readFileSync(new URL('../src/features/admin/management-navigation.css',import.meta.url),'utf8')
 assert.match(layout,/<BusinessBrand\/><ProfilePopover\/>/)
 assert.doesNotMatch(layout,/admin-header-actions|>Ver carta</)
 assert.match(css,/\.admin-shell \.header-inner > \.header-profile-card[^}]*min-width:44px/)
})
