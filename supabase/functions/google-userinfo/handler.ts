const googleUserInfo = 'https://openidconnect.googleapis.com/v1/userinfo'
const headers = { 'Cache-Control': 'no-store' }

export async function googleUserInfoHandler(request: Request, fetchUserInfo = fetch): Promise<Response> {
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } })

  const authorization = request.headers.get('Authorization')
  if (!authorization || !/^Bearer [A-Za-z0-9._~+\/=-]+$/i.test(authorization)) {
    return new Response(null, { status: 401, headers })
  }

  try {
    // Accept claims only from Google's fixed HTTPS endpoint. The bearer is a
    // Google token supplied by Supabase Auth after the code exchange.
    const response = await fetchUserInfo(googleUserInfo, {
      headers: { Authorization: authorization },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return new Response(null, { status: response.status === 401 ? 401 : 502, headers })

    const claims = await response.json()
    const { sub, email, email_verified, hd, name, picture } = claims ?? {}
    const validEmail = typeof email === 'string' && /^[^@\s]+@[^@\s]+$/.test(email)
    const hostedDomain = typeof hd === 'string' && hd.trim().length > 0
    const [local, domain] = typeof email === 'string' ? email.toLowerCase().split('@') : []
    const isGmail = domain === 'gmail.com' || domain === 'googlemail.com'
    if (typeof sub !== 'string' || !sub || !validEmail || email_verified !== true ||
        (!isGmail && !hostedDomain)) {
      // Fail the provider request before Supabase creates or links an identity.
      return new Response(null, { status: 403, headers })
    }

    // Match the existing email signup canonicalization before Auth links by email.
    const mailbox = isGmail ? local.split('+', 1)[0].replaceAll('.', '') : local
    if (!mailbox) return new Response(null, { status: 403, headers })

    return Response.json({
      sub,
      email: `${mailbox}@${isGmail ? 'gmail.com' : domain}`,
      email_verified: true,
      ...(typeof name === 'string' ? { name } : {}),
      ...(typeof picture === 'string' ? { picture } : {}),
    }, { headers })
  } catch {
    return new Response(null, { status: 502, headers })
  }
}
