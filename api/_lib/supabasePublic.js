// Public, non-PII Supabase REST fetchers for Vercel Serverless /api/og and /api/meta.
// Never hardcodes project URLs or keys; reads runtime env vars only.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const RITUAL_ID_RE = /^[a-z0-9-]{2,64}$/
const REQUEST_TIMEOUT_MS = 3500

export function isValidUuid(value) {
  return typeof value === 'string' && UUID_RE.test(value.trim())
}

export function isValidRitualId(value) {
  if (typeof value !== 'string') return false
  const clean = value.trim()
  return UUID_RE.test(clean) || RITUAL_ID_RE.test(clean)
}

function getSupabaseEnv() {
  const rawUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || ''
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || ''
  const url = rawUrl.trim().replace(/\/+$/, '')
  const key = anonKey.trim()
  if (!url || !key || !url.startsWith('https://')) {
    return null
  }
  return { url, key }
}

async function fetchPublicRest(pathAndQuery) {
  const env = getSupabaseEnv()
  if (!env) return null

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const res = await fetch(`${env.url}/rest/v1/${pathAndQuery}`, {
      method: 'GET',
      headers: {
        apikey: env.key,
        Authorization: `Bearer ${env.key}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    })
    if (!res.ok) return null
    const data = await res.json()
    return Array.isArray(data) ? (data[0] ?? null) : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchPublicMeeting(id) {
  if (!isValidUuid(id)) return null
  const cleanId = id.trim()
  const select = [
    'id',
    'village',
    'village_crh',
    'meeting_date',
    'meeting_time',
    'location',
    'description',
    'attendees_count',
    'fund_purpose',
    'fund_goal',
    'fund_current',
    'fund_progress',
    'fund_verified',
    'organizer_verified',
    'photo_reports_count',
    'status',
  ].join(',')
  return fetchPublicRest(`meetings_with_stats?select=${encodeURIComponent(select)}&id=eq.${encodeURIComponent(cleanId)}&limit=1`)
}

export async function fetchPublicYardym(id) {
  if (!isValidUuid(id)) return null
  const cleanId = id.trim()
  const select = [
    'id',
    'title',
    'description',
    'type',
    'urgency',
    'location',
    'status',
    'responses_count',
    'fund_verified',
    'organizer_verified',
    'photo_reports_count',
    'created_at',
  ].join(',')
  return fetchPublicRest(`help_requests_with_count?select=${encodeURIComponent(select)}&id=eq.${encodeURIComponent(cleanId)}&limit=1`)
}

export async function fetchPublicRitual(id) {
  if (!isValidRitualId(id)) return null
  const cleanId = id.trim()
  const select = ['id', 'title', 'title_crh', 'subtitle', 'subtitle_crh'].join(',')
  return fetchPublicRest(`rituals?select=${encodeURIComponent(select)}&id=eq.${encodeURIComponent(cleanId)}&limit=1`)
}

export async function fetchPublicMaster(id) {
  if (!isValidUuid(id)) return null
  const cleanId = id.trim()
  const select = [
    'id',
    'title',
    'category',
    'city',
    'description',
    'price_hint',
    'halal_verified',
    'is_verified',
    'is_featured',
    'rating_avg',
    'reviews_count',
    'photos_count',
    'status',
  ].join(',')
  return fetchPublicRest(
    `community_masters?select=${encodeURIComponent(select)}&id=eq.${encodeURIComponent(cleanId)}&status=eq.approved&limit=1`
  )
}
