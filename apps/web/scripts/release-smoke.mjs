import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
const expectedPolicy = config.headers.find(rule => rule.source === '/(.*)').headers
  .find(header => header.key === 'Content-Security-Policy').value

function normalizePolicy(value) {
  return value.split(';').map(part => part.trim()).filter(Boolean).map(part => {
    const [directive, ...sources] = part.split(/\s+/)
    return [directive.toLowerCase(), ...sources.sort()].join(' ')
  }).sort().join(';')
}

const expectedDirectives = normalizePolicy(expectedPolicy)

export function releaseTarget(origin, slug) {
  const url = new URL(origin)
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw Error('Use an explicit HTTPS origin (no path, credentials or query).')
  }
  if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    throw Error('Use the slug of an existing public commerce.')
  }
  return {origin: url.origin, slug}
}

function responsePolicy(headers) {
  return headers.get('x-content-type-options')?.toLowerCase() === 'nosniff'
    && headers.get('x-frame-options')?.toUpperCase() === 'DENY'
    && headers.get('referrer-policy') === 'no-referrer'
    && headers.get('permissions-policy')?.includes('camera=(self)')
    && normalizePolicy(headers.get('content-security-policy') ?? '') === expectedDirectives
}

/** A small, anonymous, read-only post-release check. No Auth credentials,
 * economic RPCs, mutations, raw headers, response bodies or cross-origin redirects.
 */
export async function smokeRelease(origin, slug, request = fetch) {
  const target = releaseTarget(origin, slug)
  const checks = [
    {path:'/', label:'Landing Cards', type:'text/html', check:async r=>/<title>[^<]*Cards<\/title>/i.test(await r.text())},
    {path:`/${target.slug}`,label:'Tenant shell',type:'text/html',check:async r=>/id="root"/.test(await r.text())},
    {path:'/auth/callback',label:'Auth callback shell',type:'text/html',check:async r=>r.headers.get('cache-control')?.includes('no-store') && /id="root"/.test(await r.text())},
    {path:'/manifest.webmanifest',label:'Install manifest',type:'json',check:async r=>{
      const m=await r.json()
      return m.short_name==='Cards' && m.start_url==='/' && r.headers.get('cache-control')?.includes('no-cache')
    }},
    {path:'/sw.js',label:'Service worker freshness',type:'javascript',check:async r=>r.headers.get('cache-control')?.includes('no-cache') && (await r.text()).includes('app.html')},
    {path:'/marketing/valhalla-portada.jpg',label:'Commercial screenshot MIME',type:'image/jpeg',check:async r=>{
      const b=new Uint8Array(await r.arrayBuffer())
      return b[0]===255 && b[1]===216 && b[2]===255
    }},
  ]
  for (const path of ['/frames/first.webp', '/frames/monthly_top_1.webp', '/frames/monthly_top_2.webp', '/frames/monthly_top_3.webp', '/ranking/crown.webp', '/ranking/medal-1.webp', '/ranking/medal-2.webp', '/ranking/medal-3.webp']) {
    checks.push({path,label:'WebP '+path,type:'image/webp',check:async r=>{
      const b=new Uint8Array(await r.arrayBuffer())
      return b.length>=12 && String.fromCharCode(...b.slice(0,4))==='RIFF' && String.fromCharCode(...b.slice(8,12))==='WEBP'
    }})
  }
  const report=[]
  for(const check of checks) {
    try {
      const response=await request(new URL(check.path,target.origin),{method:'GET',redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(10000)})
      const mime=response.headers.get('content-type')?.toLowerCase() ?? ''
      const typeOk=check.type==='json' ? /(?:json|manifest\+json)/.test(mime) : mime.includes(check.type)
      const payloadOk=response.status===200 && typeOk && Boolean(await check.check(response))
      report.push({check:check.label,status:response.status,content:payloadOk,headers:Boolean(responsePolicy(response.headers)),ok:payloadOk&&Boolean(responsePolicy(response.headers))})
    } catch {
      report.push({check:check.label,status:null,content:false,headers:false,ok:false})
    }
  }
  return {ok:report.every(r=>r.ok),checks:report}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const result=await smokeRelease(process.argv[2],process.argv[3])
    console.log(JSON.stringify(result,null,2))
    if(!result.ok) process.exitCode=1
  } catch {
    console.error('Release smoke requires explicit HTTPS origin and public commerce slug. No requests were made.')
    process.exitCode=1
  }
}
