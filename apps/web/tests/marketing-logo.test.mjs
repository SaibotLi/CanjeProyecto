import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {readFileSync} from 'node:fs'
import {MarketingPage} from '../src/marketing/MarketingPage.tsx'
test('static landing references a published PNG instead of an SSR development asset path',()=>{
 const html=renderToStaticMarkup(React.createElement(MarketingPage,{path:'/'}))
 assert.match(html,/src="\/marketing\/valhalla-logo\.png"/)
 assert.doesNotMatch(html,/src="\/src\/assets\/brand\/valhalla/)
 const png=readFileSync(new URL('../public/marketing/valhalla-logo.png',import.meta.url))
 assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10])
})

