import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
test('Visible source text contains no Unicode replacement characters',()=>{
 const root=new URL('../src/',import.meta.url)
 function check(path){for(const entry of readdirSync(path,{withFileTypes:true})){const file=join(path,entry.name);if(entry.isDirectory())check(file);else if(/\.(tsx?|css)$/.test(file))assert.ok(!readFileSync(file,'utf8').includes('\uFFFD'),`Damaged text in ${file}`)}}
 check(root.pathname.replace(/^\/([A-Z]:)/,'$1'))
})
test('Profile equipment labels preserve Spanish accents',()=>{
 const source=readFileSync(new URL('../src/features/achievements/ProfileRewards.tsx',import.meta.url),'utf8')
 for(const text of ['Equipá tu tarjeta','Personalizá tu tarjeta','Título','máximo una visita por día'])assert.ok(source.includes(text),text)
})
