// Yandex ID OAuth 2.0 Edge Function (0 external deps, pure Deno + crypto.subtle).
// Supports:
//   POST { action: 'start', nonce }                -> { authorize_url }
//   POST { action: 'exchange', code, state, nonce } -> { token_hash, email, type: 'magiclink' }

const encoder = new TextEncoder()
const STATE_TTL_MS = 10 * 60 * 1000
const PREVIEW_ORIGIN_RE = /^https:\/\/oraza-pwa-[a-z0-9-]+\.vercel\.app$/i

function getAllowedOrigin(req: Request): string {
  const origin = req.headers.get('origin') || ''
  if (
    origin === 'https://oraza.ru' ||
    origin === 'https://www.oraza.ru' ||
    PREVIEW_ORIGIN_RE.test(origin)
  ) {
    return origin
  }
  return 'https://oraza.ru'
}

function corsHeaders(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': getAllowedOrigin(req),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Vary': 'Origin',
  }
}

function jsonResponse(req: Request, payload: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders(req),
    },
  })
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i])
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4)
    const bin = atob(padded)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const aBytes = encoder.encode(a)
  const bBytes = encoder.encode(b)
  const maxLen = Math.max(aBytes.length, bBytes.length)
  let diff = aBytes.length ^ bBytes.length
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0)
  }
  return diff === 0
}

async function signState(payloadB64: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64)))
  return toBase64Url(sig)
}

function buildSafeYandexAvatarUrl(avatarId?: string, isEmpty?: boolean): string | null {
  if (!avatarId || isEmpty) return null
  if (!/^[a-zA-Z0-9/_-]+$/.test(avatarId)) return null
  return `https://avatars.yandex.net/get-yapic/${avatarId}/islands-200`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(req) })
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'method_not_allowed' }, 405)
  }

  const clientId = (Deno.env.get('YANDEX_CLIENT_ID') || '').trim()
  const clientSecret = (Deno.env.get('YANDEX_CLIENT_SECRET') || '').trim()
  const signingSecret = (Deno.env.get('INTERNAL_FUNCTION_SECRET') || '').trim()
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '')
  const serviceRoleKey = (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '').trim()
  const siteUrl = (Deno.env.get('SITE_URL') || 'https://oraza.ru').trim().replace(/\/+$/, '')

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return jsonResponse(req, { error: 'invalid_json' }, 400)
  }

  const action = typeof body.action === 'string' ? body.action.trim() : ''
  if (action !== 'start' && action !== 'exchange') {
    return jsonResponse(req, { error: 'invalid_action' }, 400)
  }

  if (!clientId || !clientSecret || !signingSecret || !supabaseUrl || !serviceRoleKey) {
    return jsonResponse(req, { error: 'yandex_not_configured' }, 503)
  }

  const redirectUri = `${siteUrl}/auth/yandex/callback`

  if (action === 'start') {
    const nonce = typeof body.nonce === 'string' ? body.nonce.trim() : ''
    if (!/^[a-zA-Z0-9_-]{16,128}$/.test(nonce)) {
      return jsonResponse(req, { error: 'invalid_nonce' }, 400)
    }

    const payload = JSON.stringify({ nonce, exp: Date.now() + STATE_TTL_MS })
    const payloadB64 = toBase64Url(encoder.encode(payload))
    const sig = await signState(payloadB64, signingSecret)
    const state = `${payloadB64}.${sig}`

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      state,
      force_confirm: 'yes',
    })
    return jsonResponse(
      req,
      { authorize_url: `https://oauth.yandex.ru/authorize?${params.toString()}` },
      200
    )
  }

  // action === 'exchange'
  const code = typeof body.code === 'string' ? body.code.trim() : ''
  const state = typeof body.state === 'string' ? body.state.trim() : ''
  const nonce = typeof body.nonce === 'string' ? body.nonce.trim() : ''

  if (!code || !state || !nonce) {
    return jsonResponse(req, { error: 'missing_parameters' }, 400)
  }

  const parts = state.split('.')
  if (parts.length !== 2) {
    return jsonResponse(req, { error: 'invalid_state' }, 400)
  }
  const [payloadB64, providedSig] = parts
  const expectedSig = await signState(payloadB64, signingSecret)
  if (!timingSafeEqualStr(providedSig, expectedSig)) {
    return jsonResponse(req, { error: 'invalid_state' }, 400)
  }

  const rawPayload = fromBase64Url(payloadB64)
  if (!rawPayload) {
    return jsonResponse(req, { error: 'invalid_state' }, 400)
  }
  let parsedState: { nonce?: unknown; exp?: unknown }
  try {
    parsedState = JSON.parse(new TextDecoder().decode(rawPayload))
  } catch {
    return jsonResponse(req, { error: 'invalid_state' }, 400)
  }

  if (
    typeof parsedState.nonce !== 'string' ||
    !timingSafeEqualStr(parsedState.nonce, nonce) ||
    typeof parsedState.exp !== 'number' ||
    parsedState.exp < Date.now()
  ) {
    return jsonResponse(req, { error: 'state_expired' }, 400)
  }

  // Exchange authorization code with Yandex OAuth
  const tokenRes = await fetch('https://oauth.yandex.ru/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
    }).toString(),
  })

  if (!tokenRes.ok) {
    return jsonResponse(req, { error: 'token_exchange_failed' }, 401)
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string }
  if (!tokenData.access_token) {
    return jsonResponse(req, { error: 'token_exchange_failed' }, 401)
  }

  // Fetch Yandex user profile
  const profileRes = await fetch('https://login.yandex.ru/info?format=json', {
    headers: { Authorization: `OAuth ${tokenData.access_token}` },
  })
  if (!profileRes.ok) {
    return jsonResponse(req, { error: 'profile_fetch_failed' }, 401)
  }

  const yUser = (await profileRes.json()) as {
    id?: string
    default_email?: string
    display_name?: string
    real_name?: string
    first_name?: string
    default_avatar_id?: string
    is_avatar_empty?: boolean
  }

  const email = typeof yUser.default_email === 'string' ? yUser.default_email.trim().toLowerCase() : ''
  if (!email || !email.includes('@')) {
    return jsonResponse(req, { error: 'email_missing' }, 400)
  }

  const fullName =
    (typeof yUser.display_name === 'string' && yUser.display_name.trim()) ||
    (typeof yUser.real_name === 'string' && yUser.real_name.trim()) ||
    (typeof yUser.first_name === 'string' && yUser.first_name.trim()) ||
    email.split('@')[0]
  const avatarUrl = buildSafeYandexAvatarUrl(yUser.default_avatar_id, yUser.is_avatar_empty)

  // Generate Supabase Auth magiclink token (creates user if missing)
  const linkRes = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      type: 'magiclink',
      email,
      data: {
        full_name: fullName,
        ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
        provider: 'yandex',
        yandex_id: yUser.id ? String(yUser.id) : undefined,
      },
    }),
  })

  if (!linkRes.ok) {
    return jsonResponse(req, { error: 'auth_link_failed' }, 500)
  }

  const linkData = (await linkRes.json()) as {
    id?: string
    hashed_token?: string
    verification_type?: string
  }

  if (!linkData.hashed_token) {
    return jsonResponse(req, { error: 'auth_link_failed' }, 500)
  }

  // Best-effort non-destructive profile upsert (NEVER modifies role or overwrites customized name/avatar)
  if (linkData.id) {
    try {
      const existingRes = await fetch(
        `${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(linkData.id)}&select=name,avatar_url`,
        {
          headers: {
            apikey: serviceRoleKey,
            Authorization: `Bearer ${serviceRoleKey}`,
            Accept: 'application/json',
          },
        }
      )
      const existingRows = existingRes.ok ? ((await existingRes.json()) as Array<{ name?: string | null; avatar_url?: string | null }>) : []
      const existing = existingRows[0]
      const patchBody: Record<string, string> = { provider: 'yandex' }
      if (!existing?.name || !existing.name.trim()) {
        patchBody.name = fullName
      }
      if (avatarUrl && (!existing?.avatar_url || !existing.avatar_url.trim())) {
        patchBody.avatar_url = avatarUrl
      }
      await fetch(`${supabaseUrl}/rest/v1/profiles?id=eq.${encodeURIComponent(linkData.id)}`, {
        method: 'PATCH',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(patchBody),
      }).catch(() => undefined)
    } catch {
      // ignore non-critical profile fill error
    }
  }

  return jsonResponse(
    req,
    {
      token_hash: linkData.hashed_token,
      email,
      type: linkData.verification_type === 'signup' ? 'signup' : 'magiclink',
    },
    200
  )
})
