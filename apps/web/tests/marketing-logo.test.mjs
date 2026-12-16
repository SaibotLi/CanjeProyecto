import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {readFileSync} from 'node:fs'
import {MarketingPage} from '../src/marketing/MarketingPage.tsx'
import {BrandMark} from '../src/components/BrandMark.tsx'

const read=(path)=>readFileSync(new URL(path,import.meta.url))
test('static landing references a published PNG instead of an SSR development asset path',()=>{
 const html=renderToStaticMarkup(React.createElement(MarketingPage,{path:'/'}))
 assert.match(html,/src="\/marketing\/valhalla-logo\.png"/)
 assert.doesNotMatch(html,/src="\/src\/assets\/brand\/valhalla/)
 const png=readFileSync(new URL('../public/marketing/valhalla-logo.png',import.meta.url))
 assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10])
})

test('Cards visual identity has one shared accessible mark for marketing and platform, never merchant replacement',()=>{
 const html=renderToStaticMarkup(React.createElement(MarketingPage,{path:'/'}))
 assert.equal((html.match(/src="\/icons\/app\.svg"/g)??[]).length,2)
 assert.match(html,/aria-label="Cards, inicio"/)
 const mark=renderToStaticMarkup(React.createElement(BrandMark,{size:18}))
 assert.match(mark,/alt=""/)
 assert.match(mark,/width="18" height="18"/)
 const brand=read('../src/features/business/BusinessBrand.tsx').toString()
 assert.match(brand,/!business\?<BrandMark/)
 assert.match(brand,/business\.name\.slice\(0,1\)/)
 const app=read('../app.html').toString(), landing=read('../index.html').toString()
 for(const entry of [app, landing]) {
   assert.match(entry,/href="\/icons\/app\.svg"/)
   assert.match(entry,/rel="apple-touch-icon" href="\/icons\/apple-touch\.png"/)
 }
 const svg=read('../public/icons/app.svg').toString()
 const og=read('../src/marketing/social-card.svg').toString()
 assert.match(svg,/viewBox="0 0 64 64"/)
 for (const match of svg.matchAll(/<path [^>]*\/>|<circle [^>]*\/>/g)) assert.ok(og.includes(match[0]),'Social artwork reuses the platform symbol')
 assert.doesNotMatch(svg,/<script|<image|href=|https?:\/\/(?!www\.w3\.org\/2000\/svg)/)
})

test('Raster icons and Open Graph artwork have exact publishing dimensions and small file budgets',()=>{
 for(const [path,width,height,budget] of [
   ['icons/app-192.png',192,192,20_000],
   ['icons/app-512.png',512,512,35_000],
   ['icons/app-maskable-512.png',512,512,35_000],
   ['icons/apple-touch.png',180,180,20_000],
   ['marketing/social.png',1200,630,120_000],
 ]) {
   const png=read('../public/'+path)
   assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10])
   assert.equal(png.readUInt32BE(16),width)
   assert.equal(png.readUInt32BE(20),height)
   assert.ok(png.length<budget,`${path} exceeds file budget`)
 }
})

test('Commercial hero uses a genuine JPEG with the displayed mobile aspect ratio',()=>{
 const asset=read('../public/marketing/valhalla-portada.jpg')
 assert.deepEqual([...asset.subarray(0,3)],[255,216,255])
 assert.ok(asset.length<130_000)
 const html=renderToStaticMarkup(React.createElement(MarketingPage,{path:'/'}))
 assert.match(html,/src="\/marketing\/valhalla-portada\.jpg" width="660" height="1467"/)
 assert.doesNotMatch(html,/valhalla-portada\.webp/)
})
