import webpush from 'npm:web-push@3.6.7'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const INTERNAL_PATH_RE = /^\/[a-zA-Z0-9/_?=&%-]*$/

const encoder = new TextEncoder()

function jsonResponse(payload: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function timingSafeEqualStr(a: string | null, b: string | undefined): boolean {
  if (!a || !b) return false
  const aBytes = encoder.encode(a)
  const bBytes = encoder.encode(b)
  const maxLen = Math.max(aBytes.length, bBytes.length)
  let diff = aBytes.length ^ bBytes.length
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0)
  }
  return diff === 0
}

function extractInternalSecret(req: Request): string | null {
  const headerSecret = req.headers.get('x-internal-secret')
  if (headerSecret) return headerSecret

  const authHeader = req.headers.get('authorization')
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim()
  }
  return null
}

function sanitizeInternalPath(link: unknown): string {
  if (typeof link !== 'string') return '/'
  if (!link.startsWith('/') || link.startsWith('//')) return '/'
  return INTERNAL_PATH_RE.test(link) ? link : '/'
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const publicKey = Deno.env.get('PUSH_PUBLIC_KEY')
  const privateKey = Deno.env.get('PUSH_PRIVATE_KEY')
  const internalSecret = Deno.env.get('INTERNAL_FUNCTION_SECRET')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:support@oraza.ru'

  if (!publicKey || !privateKey || !internalSecret || !supabaseUrl || !serviceRoleKey) {
    console.error('Missing required environment configuration for send-push')
    return jsonResponse({ error: 'Service misconfigured' }, 500)
  }

  if (!timingSafeEqualStr(extractInternalSecret(req), internalSecret)) {
    return jsonResponse({ error: 'Unauthorized' }, 401)
  }

  let body: Record<string, any>
  try {
    body = await req.json()
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload' }, 400)
  }

  const record = body?.record
  const userId = record?.user_id

  if (typeof userId !== 'string' || !UUID_RE.test(userId)) {
    return jsonResponse({ error: 'Invalid record' }, 400)
  }

  const restHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
  }

  try {
    webpush.setVapidDetails(vapidSubject, publicKey, privateKey)

    const fetchUrl = `${supabaseUrl}/rest/v1/push_subscriptions?user_id=eq.${encodeURIComponent(userId)}&select=subscription`
    const fetchRes = await fetch(fetchUrl, { headers: restHeaders })

    if (!fetchRes.ok) {
      console.error('push_subscriptions lookup failed with status:', fetchRes.status)
      return jsonResponse({ error: 'Subscription lookup failed' }, 500)
    }

    const subscriptions = await fetchRes.json()
    if (!Array.isArray(subscriptions) || subscriptions.length === 0) {
      return jsonResponse({ success: true, sent: 0, failed: 0 }, 200)
    }

    const payload = JSON.stringify({
      title: String(record?.title || 'ORAZA').slice(0, 150),
      body: String(record?.body || '').slice(0, 500),
      url: sanitizeInternalPath(record?.link),
    })

    const results = await Promise.allSettled(
      subscriptions.map(async (row: any) => {
        const sub = row?.subscription
        if (!sub || typeof sub.endpoint !== 'string') {
          throw new Error('Malformed subscription')
        }

        try {
          await webpush.sendNotification(sub, payload)
        } catch (err: any) {
          if (err?.statusCode === 404 || err?.statusCode === 410) {
            const deleteUrl =
              `${supabaseUrl}/rest/v1/push_subscriptions` +
              `?user_id=eq.${encodeURIComponent(userId)}` +
              `&subscription->>endpoint=eq.${encodeURIComponent(sub.endpoint)}`
            await fetch(deleteUrl, {
              method: 'DELETE',
              headers: restHeaders,
            })
          }
          throw err
        }
      })
    )

    const sent = results.filter((r) => r.status === 'fulfilled').length
    const failed = results.length - sent

    return jsonResponse({ success: true, sent, failed }, 200)
  } catch (error) {
    console.error('Error in send-push handler:', error instanceof Error ? error.message : 'unknown')
    return jsonResponse({ error: 'Internal server error' }, 500)
  }
})
