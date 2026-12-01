import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createClient} from '@supabase/supabase-js'
import {cardPalettes,cardPaletteStyle,isCardPalette} from '../src/features/business/cardPalettes.ts'
import {canEditCardPalette,saveBusinessTheme,saveCardPalette} from '../src/features/business/cardPaletteData.ts'
import {isThemeAccent,isThemeFont,isThemeTemplate,isThemeTextTone,themeAccents,themeFonts,themePresets,themeTemplates,themeTextTones} from '../src/features/business/themeCatalog.ts'
import {mapAuthority} from '../src/features/authority/authorityData.ts'
import {MenuItemCard} from '../src/features/menu/components/MenuItemCard.tsx'

const businessId='a11a0000-0000-4000-8000-000000000001'
const member=(role='admin',id=businessId,active=true)=>({user_id:'self',business_id:id,role,businesses:{id,slug:'business',name:'Business',is_active:active}})
const authority=(rows=[member()],platform=false)=>mapAuthority(rows,'self','',platform)
const state=data=>({status:'ready',checking:false,data,userId:'self'})
function harness(fetch,permissions=authority()){
  const client=createClient('http://127.0.0.1:54321','public-unit-fixture',{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch}})
  let snapshot={epoch:1,initializing:false,signingOut:false,logoutError:null,session:{user:{id:'self'},access_token:'unit-session'}}
  const auth={getClient:()=>client,getSnapshot:()=>snapshot}
  return {auth,client,store:{reload:async()=>permissions},change(){snapshot={...snapshot,epoch:2,session:null}}}
}
const response=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}})
function luminance(hex){const rgb=hex.match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722}
test('Curated palettes have readable text and cannot inject arbitrary CSS; original preserves the theme',()=>{
  assert.equal(cardPalettes.length,9)
  for(const p of cardPalettes){assert.ok(isCardPalette(p.id));if(p.id==='original')continue
    for(const text of [p.text,p.muted]){const values=[luminance(text),luminance(p.surface)].sort((a,b)=>b-a);assert.ok((values[0]+.05)/(values[1]+.05)>=4.5,`${p.id}: readable text`)}
    const css=cardPaletteStyle(p.id);assert.ok(Object.keys(css).every(k=>k.startsWith('--card-')));assert.equal(css['--card-media'],p.media)
  }
  for(const invalid of ['#ff0000','url(evil)','__proto__',null,{},'NIGHT'])assert.equal(isCardPalette(invalid),false)
  assert.deepEqual(cardPaletteStyle('invalid'),cardPaletteStyle('original'))
  assert.equal(cardPaletteStyle('original')['--card-surface'],'var(--color-surface)')
})
test('Edit entry is limited to current active business Admin, never Staff/Customer/Platform alone or stale authority',()=>{
  const ready=state(authority());assert.equal(canEditCardPalette(ready,businessId,'self'),true)
  for(const data of [authority([member('staff')]),authority([]),authority([],true),authority([member('admin','other')]),authority([member('admin',businessId,false)])])assert.equal(canEditCardPalette(state(data),businessId,'self'),false)
  for(const overrides of [{checking:true},{status:'error'},{status:'loading'},{userId:'another'}])assert.equal(canEditCardPalette({...ready,...overrides},businessId,'self'),false)
  assert.equal(canEditCardPalette(ready,businessId,undefined),false)
})
test('Menu cards only render editor when explicitly enabled; points and image geometry remain unchanged',()=>{
  const props={item:{name:'Bebida',price:3500,isAvailable:true,isFeatured:false,imageUrl:'https://assets.example/image.webp',imagePresentation:'cutout'},currencyPerPoint:1000}
  const render=p=>renderToStaticMarkup(React.createElement(MenuItemCard,p))
  const publicCard=render(props),adminCard=render({...props,onEditPalette(){}})
  assert.doesNotMatch(publicCard,/Editar apariencia|Editar paleta/);assert.match(adminCard,/Editar apariencia/)
  for(const html of [publicCard,adminCard]){assert.match(html,/\+3 PTS/);assert.match(html,/drink-media drink-media-cutout/)}
})
test('Save patches only one business-wide column and confirms returned business and palette',async()=>{
  let seen,calls=0
  const h=harness(async(url,options)=>{calls++;seen={url:new URL(url),options};return response({business_id:businessId,card_palette:'forest'})})
  try{
    assert.equal(await saveCardPalette(h.auth,h.store,businessId,'forest'),'forest');assert.equal(calls,1)
    assert.equal(seen.url.pathname,'/rest/v1/business_presentation');assert.equal(seen.url.searchParams.get('business_id'),`eq.${businessId}`)
    assert.equal(seen.options.method,'PATCH');assert.deepEqual(JSON.parse(seen.options.body),{card_palette:'forest'})
  }finally{await h.client.auth.dispose()}
})
test('Fresh permissions deny Staff, revoked membership, inactive and cross-business Admin before any write',async()=>{
  for(const data of [null,authority([]),authority([member('staff')]),authority([],true),authority([member('admin','other')]),authority([member('admin',businessId,false)])]){
    let writes=0;const h=harness(async()=>{writes++;return response({})},data)
    try{await assert.rejects(()=>saveCardPalette(h.auth,h.store,businessId,'night'),/permiso actual/);assert.equal(writes,0)}finally{await h.client.auth.dispose()}
  }
})
test('Same JWT membership revocation and session changes while checking do not retain editing authority',async()=>{
  let writes=0;const h=harness(async()=>{writes++;return response({})})
  try{
    await assert.rejects(()=>saveCardPalette(h.auth,{reload:async()=>authority([])},businessId,'night'),/permiso actual/)
    await assert.rejects(()=>saveCardPalette(h.auth,{reload:async()=>{h.change();return authority()}},businessId,'night'),/permiso actual/)
    assert.equal(writes,0)
  }finally{await h.client.auth.dispose()}
})
test('No row, mismatched data, denied request and network errors never report a successful save',async()=>{
  for(const fetch of [async()=>response(null),async()=>response({business_id:'other',card_palette:'night'}),async()=>response({business_id:businessId,card_palette:'sand'}),async()=>new Response('{}',{status:403}),async()=>{throw Error('offline')}]){
    const h=harness(fetch);try{await assert.rejects(()=>saveCardPalette(h.auth,h.store,businessId,'night'),/No pudimos confirmar/)}finally{await h.client.auth.dispose()}
  }
})
test('Invalid palettes are rejected before permission reads or network access',async()=>{
  const h=harness(async()=>{throw Error('Unexpected write')})
  try{await assert.rejects(()=>saveCardPalette(h.auth,{reload(){throw Error('Unexpected read')}},businessId,'custom-css'),/paletas disponibles/)}finally{await h.client.auth.dispose()}
})

test('Theme catalog allowlists templates, accents, fonts, text tones and presets without arbitrary CSS',async()=>{
  assert.equal(themeTemplates.length,14)
  assert.equal(themeAccents.length,10)
  assert.equal(themeFonts.length,4)
  assert.equal(themeTextTones.length,3)
  assert.equal(themePresets.length,12)
  for(const preset of themePresets){
    assert.ok(isThemeTemplate(preset.values.template))
    assert.ok(isThemeAccent(preset.values.accent))
    assert.ok(isCardPalette(preset.values.card_palette))
    assert.ok(isThemeFont(preset.values.font_preset))
    assert.ok(isThemeTextTone(preset.values.text_tone))
  }
  assert.equal(isThemeTemplate('url(evil)'),false)
  assert.equal(isThemeAccent('#ff00ff'),false)
  assert.equal(isThemeFont('Comic Sans'),false)
  assert.equal(isThemeTextTone('neon'),false)
  let seen
  const h=harness(async(url,options)=>{seen={url:new URL(url),options};return response({business_id:businessId})})
  try{
    const next={template:'obsidian',accent:'lime',card_palette:'night',font_preset:'bold',text_tone:'crisp'}
    assert.deepEqual(await saveBusinessTheme(h.auth,h.store,businessId,next),next)
    assert.equal(seen.url.pathname,'/rest/v1/business_presentation')
    assert.deepEqual(JSON.parse(seen.options.body),next)
    await assert.rejects(()=>saveBusinessTheme(h.auth,{reload(){throw Error('Unexpected read')}},businessId,{...next,font_preset:'evil'}),/apariencia válida/)
  }finally{await h.client.auth.dispose()}
})

test('Appearance editor embeds a compact horizontal sample and two-column mobile presets',async()=>{
  const {readFile}=await import('node:fs/promises')
  const jsx=await readFile(new URL('../src/features/business/CardPaletteEditor.tsx',import.meta.url),'utf8')
  const css=await readFile(new URL('../src/features/business/cardPalette.css',import.meta.url),'utf8')
  assert.match(jsx,/isFeatured: false, description: undefined/)
  assert.match(jsx,/aria-expanded=\{previewExpanded\}/)
  assert.match(jsx,/aria-controls="theme-live-preview"/)
  assert.match(css,/\.theme-preview-pane \.theme-live-preview\.business-theme\s*\{[^}]*min-height:0/)
  assert.match(css,/\.theme-live-preview \.drink-item\s*\{[^}]*grid-template-columns:3\.5rem minmax\(0,1fr\)/)
  assert.match(css,/\.theme-preset-strip\s*\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/)
  assert.match(css,/\.theme-editor-layout\.theme-preview-hidden\s*\{[^}]*grid-template-columns:minmax\(0,1fr\)/)
})

test('Expanded appearance tokens retain AA contrast for text, buttons and points',async()=>{
  const {readFile}=await import('node:fs/promises')
  const css=await readFile(new URL('../src/features/business/business.css',import.meta.url),'utf8')
  const points=await readFile(new URL('../src/components/points-badge.css',import.meta.url),'utf8')
  const ratio=(a,b)=>{const [hi,lo]=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (hi+.05)/(lo+.05)}
  const tokens=rule=>Object.fromEntries([...rule.matchAll(/--([\w-]+):\s*(#[\da-f]{3,6})(?=[;}])/gi)].map(([,key,value])=>[key,value.length===4?'#'+value.slice(1).split('').map(c=>c+c).join(''):value]))
  for(const template of themeTemplates) {
    const rule=css.match(new RegExp("\\.business-theme\\[data-template='"+template.id+"'\\]\\{([^}]+)\\}"))?.[1]
    assert.ok(rule,template.id)
    const t=tokens(rule+'}')
    for(const background of [t['color-bg'],t['color-surface'],t['color-surface-elevated']]) for(const ink of [t['color-text'],t['color-text-muted']]) assert.ok(ratio(ink,background)>=4.5,template.id+' '+ink+' '+background)
  }
  for(const accent of themeAccents) {
    assert.ok(ratio(accent.dark,'#0b0f14')>=4.5,accent.id+' dark')
    assert.ok(ratio(accent.light,'#ffffff')>=4.5,accent.id+' light')
  }
  assert.ok(ratio('#f4c900','#302713')>=7)
  assert.ok(ratio('#78350f','#fef3c7')>=7)
  assert.match(points,/--points-light-bg:#fef3c7;--points-light-ink:#78350f;--points-light-border:#b45309/)
})

test('New presets persist optional finishes in the same authorized presentation update',async()=>{
  const preset=themePresets.find(p=>p.id==='bar-night').values
  let body
  const h=harness(async(_url,options)=>{body=JSON.parse(options.body);return response({business_id:businessId})})
  try {
    assert.deepEqual(await saveBusinessTheme(h.auth,h.store,businessId,preset),preset)
    assert.equal(body.radius,'soft')
    assert.equal(body.backdrop,'glow')
    await assert.rejects(()=>saveBusinessTheme(h.auth,{reload(){throw Error('Unexpected read')}},businessId,{...preset,radius:'invalid'}),/apariencia válida/)
  } finally {await h.client.auth.dispose()}
})

test('BusinessSettingsPage reuses ThemeAppearanceEditor with the same visual controls and live preview as CardPaletteEditor',async()=>{
  const {readFile}=await import('node:fs/promises')
  const settingsJsx=await readFile(new URL('../src/pages/BusinessSettingsPage.tsx',import.meta.url),'utf8')
  const editorJsx=await readFile(new URL('../src/features/business/CardPaletteEditor.tsx',import.meta.url),'utf8')
  assert.match(settingsJsx,/<ThemeAppearanceEditor\b/)
  assert.doesNotMatch(settingsJsx,/id="business-(?:template|accent|font|text-tone|radius|backdrop)"/)
  assert.match(editorJsx,/export function ThemeAppearanceEditor/)
  assert.match(editorJsx,/<ThemeAppearanceEditor\b/)
})
