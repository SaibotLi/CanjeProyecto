import { createClient } from 'npm:@supabase/supabase-js@2.117.2'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store' }
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  const fail = (status: number) => new Response(null, { status, headers: cors })
  if (req.method !== 'POST') return fail(405)
  const auth = req.headers.get('Authorization')
  if (!auth) return fail(401)
  try {
    const { business_id, period_kind, avatar_ref, avatar_refs } = await req.json()
    const batch = Array.isArray(avatar_refs)
    const refs: unknown[] = batch ? avatar_refs : [avatar_ref]
    if (typeof business_id !== 'string' || !['weekly', 'monthly'].includes(period_kind) || refs.length < 1 || refs.length > 3 ||
      !refs.every(ref => typeof ref === 'string' && /^ranking-avatar:[0-9a-f-]{36}$/i.test(ref))) return fail(400)
    const url = Deno.env.get('SUPABASE_URL')!
    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
    const { data: ranking, error } = await client.rpc('get_business_ranking', { business_id, period_kind })
    const allowed = ranking?.current?.entries?.slice(0, 3).map((row: { avatar_url?: string }) => row.avatar_url) ?? []
    if (error || !ranking?.enabled || !refs.every(ref => allowed.includes(ref))) return fail(403)
    const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    const distinctRefs = [...new Set(refs as string[])]
    const avatarId = (ref: string) => ref.slice('ranking-avatar:'.length).toLowerCase()
    const paths = new Map<string, string>()
    let useLegacyLookup = false
    if (distinctRefs.length > 1) {
      const { data: rows, error: lookupError } = await service.rpc('ranking_avatar_paths', {
        avatar_ids: distinctRefs.map(avatarId),
      })
      // A deployment can precede the migration. Never bypass a permission failure.
      if (lookupError && lookupError.code !== 'PGRST202') return fail(503)
      useLegacyLookup = !!lookupError
      if (!lookupError) {
        for (const row of rows ?? []) paths.set(row.avatar_id, row.object_path)
      }
    }
    const download = async (ref: string) => {
      const id = avatarId(ref)
      let path = paths.get(id)
      if (distinctRefs.length === 1 || useLegacyLookup) {
        const { data, error: pathError } = await service.rpc('ranking_avatar_path', { avatar_id: id })
        if (pathError || !data) return null
        path = data
      }
      if (!path) return null
      const { data: blob, error: downloadError } = await service.storage.from('user-avatars').download(path)
      if (downloadError || !blob || blob.size > 2 * 1024 * 1024) return null
      return blob
    }
    if (!batch) {
      const blob = await download(refs[0] as string)
      return blob ? new Response(blob, { headers: { ...cors, 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' } }) : fail(404)
    }
    const images = await Promise.all(distinctRefs.map(async ref => {
      const blob = await download(ref)
      if (!blob) return null
      const bytes = new Uint8Array(await blob.arrayBuffer())
      let binary = ''
      for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
      return [ref, btoa(binary)] as const
    }))
    return Response.json({ images: Object.fromEntries(images.filter(entry => entry !== null)) }, { headers: cors })
  } catch { return fail(400) }
})
