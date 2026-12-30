import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {releaseTarget,smokeRelease} from '../scripts/release-smoke.mjs'

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const csp = config.headers.find(rule => rule.source === '/(.*)').headers
  .find(header => header.key === 'Content-Security-Policy').value
const policy={
  'x-content-type-options':'nosniff','x-frame-options':'DENY',
  'referrer-policy':'no-referrer','permissions-policy':'camera=(self), microphone=()',
  'content-security-policy':csp,
}
const response=(body,type,headers={})=>new Response(body,{headers:{...policy,'content-type':type,...headers}})

function simulatedRelease(transform=(_,r)=>r) {
  const calls=[]
  const fetch=async (url,options)=>{
    calls.push([url,options])
    const shell='<html><title>Cards</title><div id="root"></div></html>'
    let r
    switch(url.pathname){
      case '/manifest.webmanifest':r=response(JSON.stringify({short_name:'Cards',start_url:'/'}),'application/manifest+json',{'cache-control':'no-cache, max-age=0'});break
      case '/sw.js':r=response('precache app.html','application/javascript',{'cache-control':'no-cache, max-age=0'});break
      case '/auth/callback':r=response(shell,'text/html',{'cache-control':'private, no-store'});break
      case '/marketing/valhalla-portada.jpg':r=response(new Uint8Array([255,216,255]),'image/jpeg');break
      default:r=url.pathname.endsWith('.webp')?response(new Uint8Array([82,73,70,70,4,0,0,0,87,69,66,80]),'image/webp'):response(shell,'text/html')
    }
    return transform(url.pathname,r)
  }
  return {fetch,calls}
}

test('release smoke validates explicit origin, never forwards credentials, and uses only a small fixed list of public reads',async()=>{
  for(const origin of ['http://cards.example','https://user:secret@cards.example','https://cards.example/?token=x','https://cards.example/path','https://cards.example/#hash']){
    assert.throws(()=>releaseTarget(origin,'valhalla-space'))
  }
  assert.throws(()=>releaseTarget('https://cards.example','../admin'))
  const h=simulatedRelease()
  const result=await smokeRelease('https://cards.example','valhalla-space',h.fetch)
  assert.equal(result.ok,true);assert.equal(h.calls.length,14)
  for(const [url,options] of h.calls){
    assert.equal(url.origin,'https://cards.example')
    assert.equal(options.method,'GET');assert.equal(options.credentials,'omit')
    assert.equal(options.redirect,'manual');assert.equal(options.headers,undefined)
    assert.equal(url.search,'')
  }
})

test('release smoke fails closed for an obsolete shell, asset MIME mismatch, stale callback cache or redirect',async()=>{
  const h=simulatedRelease((path,r)=>{
    if(path==='/')return response('<title>Connected</title>','text/html')
    if(path==='/auth/callback')return response('<div id="root"></div>','text/html',{'cache-control':'public, max-age=3600'})
    if(path==='/marketing/valhalla-portada.jpg')return response('<html>not an image</html>','text/html')
    if(path==='/ranking/crown.webp')return response('<html>SPA fallback</html>','text/html')
    if(path==='/valhalla-space')return Response.redirect('https://other.example')
    return r
  })
  const result=await smokeRelease('https://cards.example','valhalla-space',h.fetch)
  assert.equal(result.ok,false)
  assert.equal(result.checks.filter(c=>!c.ok).length,5)
  assert.equal(h.calls.length,14)
})

test('release smoke checks the full enforced CSP on Cards and the commerce page', async () => {
  const h = simulatedRelease((path, r) => {
    if (path === '/') r.headers.set('content-security-policy', csp.replace(/script-src [^;]+/, 'script-src *'))
    if (path === '/valhalla-space') r.headers.set('content-security-policy', csp.replace("object-src 'none';", ''))
    if (path === '/auth/callback') r.headers.set('content-security-policy', csp.split(';').reverse().join('; '))
    return r
  })
  const result = await smokeRelease('https://cards.example','valhalla-space',h.fetch)
  assert.equal(result.ok, false)
  assert.deepEqual(result.checks.filter(check => !check.headers).map(check => check.check), ['Landing Cards', 'Tenant shell'])
})

test('DB operational diagnostics are bounded and explicitly read-only',()=>{
  for(const name of ['cards_v1_release_inventory.sql','cards_v1_schema_and_performance.sql']){
    const sql=readFileSync(new URL('../../../supabase/snippets/'+name,import.meta.url),'utf8')
    assert.match(sql,/\bbegin read only;/i)
    assert.match(sql,/set local statement_timeout = '15s';/)
    assert.match(sql,/\bcommit;/i)
    assert.doesNotMatch(sql,/^\s*(?:insert|update|delete|truncate|alter|grant|revoke|create|drop)\s/im)
  }
})
