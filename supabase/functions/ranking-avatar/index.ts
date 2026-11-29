import { createClient } from 'npm:@supabase/supabase-js@2.117.2'

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store' }
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  const fail = (status: number) => new Response(null, { status, headers: cors })
  if (req.method !== 'POST') return fail(405)
  const auth = req.headers.get('Authorization')
  if (!auth) return fail(401)
  try {
    const { business_id, period_kind, avatar_ref } = await req.json()
    if (typeof business_id !== 'string' || !['weekly', 'monthly'].includes(period_kind) || typeof avatar_ref !== 'string' || !/^ranking-avatar:[0-9a-f-]{36}$/i.test(avatar_ref)) return fail(400)
    const url = Deno.env.get('SUPABASE_URL')!
    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } })
    const { data: ranking, error } = await client.rpc('get_business_ranking', { business_id, period_kind })
    if (error || !ranking?.enabled || !ranking.current?.entries?.slice(0, 3).some((row: { avatar_url?: string }) => row.avatar_url === avatar_ref)) return fail(403)
    const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    const { data: path, error: pathError } = await service.rpc('ranking_avatar_path', { avatar_id: avatar_ref.slice('ranking-avatar:'.length) })
    if (pathError || !path) return fail(404)
    const { data: blob, error: downloadError } = await service.storage.from('user-avatars').download(path)
    if (downloadError || !blob) return fail(404)
    return new Response(blob, { headers: { ...cors, 'Content-Type': 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' } })
  } catch { return fail(400) }
})
