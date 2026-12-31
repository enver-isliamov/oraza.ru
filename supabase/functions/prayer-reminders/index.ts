// Scheduled prayer, suhur, and iftar reminders Edge Function (0 external deps, pure Deno).
// Called every 5 minutes by pg_cron via dispatch_notification_edge_function('prayer-reminders', {}).
// Auth: INTERNAL_FUNCTION_SECRET (x-internal-secret or Authorization: Bearer ...).

const encoder = new TextEncoder()

const CRIMEAN_CITIES = [
  { id: 'simferopol', nameRu: 'Симферополь', nameCrh: 'Aqmescit', nameCyrl: 'Акъмесджит', lat: 44.9521, lng: 34.1024, timeZone: 'Europe/Simferopol' },
  { id: 'bakhchysarai', nameRu: 'Бахчисарай', nameCrh: 'Bağçasaray', nameCyrl: 'Багъчасарай', lat: 44.7528, lng: 33.8608, timeZone: 'Europe/Simferopol' },
  { id: 'sevastopol', nameRu: 'Севастополь', nameCrh: 'Aqyar', nameCyrl: 'Акъяр', lat: 44.6167, lng: 33.5254, timeZone: 'Europe/Simferopol' },
  { id: 'yalta', nameRu: 'Ялта', nameCrh: 'Yalta', nameCyrl: 'Ялта', lat: 44.4952, lng: 34.1663, timeZone: 'Europe/Simferopol' },
  { id: 'yevpatoria', nameRu: 'Евпатория', nameCrh: 'Kezlev', nameCyrl: 'Кезлев', lat: 45.1904, lng: 33.3669, timeZone: 'Europe/Simferopol' },
  { id: 'feodosia', nameRu: 'Феодосия', nameCrh: 'Kefe', nameCyrl: 'Кефе', lat: 45.0319, lng: 35.3824, timeZone: 'Europe/Simferopol' },
  { id: 'kerch', nameRu: 'Керчь', nameCrh: 'Keriç', nameCyrl: 'Керич', lat: 45.3562, lng: 36.4674, timeZone: 'Europe/Simferopol' },
  { id: 'dzhankoi', nameRu: 'Джанкой', nameCrh: 'Canköy', nameCyrl: 'Джанкой', lat: 45.7086, lng: 34.3933, timeZone: 'Europe/Simferopol' },
  { id: 'alushta', nameRu: 'Алушта', nameCrh: 'Aluşta', nameCyrl: 'Алушта', lat: 44.6764, lng: 34.4100, timeZone: 'Europe/Simferopol' },
  { id: 'sudak', nameRu: 'Судак', nameCrh: 'Sudaq', nameCyrl: 'Судакъ', lat: 44.8505, lng: 34.9762, timeZone: 'Europe/Simferopol' },
  { id: 'bilohirsk', nameRu: 'Белогорск', nameCrh: 'Qarasuvbazar', nameCyrl: 'Къарасувбазар', lat: 45.0545, lng: 34.6020, timeZone: 'Europe/Simferopol' },
  { id: 'saky', nameRu: 'Саки', nameCrh: 'Saq', nameCyrl: 'Сакъ', lat: 45.1336, lng: 33.6000, timeZone: 'Europe/Simferopol' },
] as const

const RAMADAN_SEASONS = [
  { startDate: '2026-02-19', endDate: '2026-03-19' },
  { startDate: '2027-02-08', endDate: '2027-03-09' },
  { startDate: '2028-01-28', endDate: '2028-02-26' },
  { startDate: '2029-01-16', endDate: '2029-02-14' },
] as const

const FAJR_ANGLE_DEG = 16
const ISHA_ANGLE_DEG = 16
const SUNRISE_SUNSET_ALTITUDE_DEG = -0.8333
const ASR_SHADOW_FACTOR = 1
const QMDI_TEMKIN_MINUTES: Record<string, number> = {
  fajr: 0,
  sunrise: -10,
  dhuhr: 5,
  asr: 0,
  maghrib: 10,
  isha: 0,
}

const ALL_PRAYER_KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const
const D2R = Math.PI / 180
const R2D = 180 / Math.PI
const MS_PER_MINUTE = 60_000
const MS_PER_HOUR = 3_600_000
const WINDOW_MINUTES = 10

type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'
type EventKey = 'suhur' | 'iftar' | PrayerKey
type AppLang = 'ru' | 'crh-Cyrl' | 'crh-Latn'

interface ReminderSetting {
  user_id: string
  city_id: string
  suhur_enabled: boolean
  iftar_enabled: boolean
  prayers_enabled: boolean
  lead_minutes: number
  only_during_ramadan: boolean
  language: AppLang
}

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

function fixAngle(angle: number): number {
  return angle - 360 * Math.floor(angle / 360)
}

function parseDateKey(dateStr: string): { year: number; month: number; day: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr)
  if (m) return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) }
  const now = new Date()
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, day: now.getUTCDate() }
}

function addDaysToDateKey(dateStr: string, days: number): string {
  const { year, month, day } = parseDateKey(dateStr)
  const d = new Date(Date.UTC(year, month - 1, day + days))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

function julianDay(year: number, month: number, day: number): number {
  let y = year
  let m = month
  if (m <= 2) {
    y -= 1
    m += 12
  }
  const a = Math.floor(y / 100)
  const b = 2 - a + Math.floor(a / 4)
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5
}

function solarPosition(jd: number): { decl: number; eqTimeMin: number } {
  const t = (jd - 2451545.0) / 36525.0
  const l0 = fixAngle(280.46646 + 36000.76983 * t + 0.0003032 * t * t)
  const m = fixAngle(357.52911 + 35999.05029 * t - 0.0001537 * t * t)
  const e = 0.016708634 - 0.000042037 * t - 0.0000001267 * t * t
  const mRad = m * D2R
  const c =
    (1.914602 - 0.004817 * t - 0.000014 * t * t) * Math.sin(mRad) +
    (0.019993 - 0.000101 * t) * Math.sin(2 * mRad) +
    0.000289 * Math.sin(3 * mRad)
  const sunTrueLong = l0 + c
  const omega = 125.04 - 1934.136 * t
  const lambda = sunTrueLong - 0.00569 - 0.00478 * Math.sin(omega * D2R)
  const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60
  const eps = eps0 + 0.00256 * Math.cos(omega * D2R)
  const decl = Math.asin(Math.sin(eps * D2R) * Math.sin(lambda * D2R)) * R2D
  const y = Math.tan((eps / 2) * D2R) ** 2
  const l0Rad = l0 * D2R
  const eqTimeMin =
    4 *
    R2D *
    (y * Math.sin(2 * l0Rad) -
      2 * e * Math.sin(mRad) +
      4 * e * y * Math.sin(mRad) * Math.cos(2 * l0Rad) -
      0.5 * y * y * Math.sin(4 * l0Rad) -
      1.25 * e * e * Math.sin(2 * mRad))
  return { decl, eqTimeMin }
}

function getSimferopolClock(now: Date): { dateKey: string; minuteOfDay: number } {
  const shifted = new Date(now.getTime() + 3 * MS_PER_HOUR)
  const dateKey = `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`
  const minuteOfDay = shifted.getUTCHours() * 60 + shifted.getUTCMinutes()
  return { dateKey, minuteOfDay }
}

function formatTimeUtc3(ms: number): string {
  const shifted = new Date(ms + 3 * MS_PER_HOUR)
  return `${String(shifted.getUTCHours()).padStart(2, '0')}:${String(shifted.getUTCMinutes()).padStart(2, '0')}`
}

function calculateCityPrayerTimes(dateStr: string, city: (typeof CRIMEAN_CITIES)[number]): Record<string, string> {
  const { year, month, day } = parseDateKey(dateStr)
  const safeLat = Math.max(-89.9, Math.min(89.9, city.lat))
  const lng = city.lng
  const jdBase = julianDay(year, month, day)

  const transitUT = (jd: number) => 12 - lng / 15 - solarPosition(jd).eqTimeMin / 60
  const hourAngleHours = (altDeg: number, jd: number): number | null => {
    const { decl } = solarPosition(jd)
    const cosH =
      (Math.sin(altDeg * D2R) - Math.sin(safeLat * D2R) * Math.sin(decl * D2R)) /
      (Math.cos(safeLat * D2R) * Math.cos(decl * D2R))
    if (cosH < -1 || cosH > 1 || Number.isNaN(cosH)) return null
    return (Math.acos(cosH) * R2D) / 15
  }

  let dhuhrUT = transitUT(jdBase + (12 - lng / 15) / 24)
  dhuhrUT = transitUT(jdBase + dhuhrUT / 24)
  dhuhrUT = transitUT(jdBase + dhuhrUT / 24)

  const solveByAltitude = (altDeg: number, isMorning: boolean, initOffsetHours: number): number | null => {
    let t = dhuhrUT + (isMorning ? -initOffsetHours : initOffsetHours)
    for (let i = 0; i < 3; i++) {
      const jd = jdBase + t / 24
      const ha = hourAngleHours(altDeg, jd)
      if (ha === null) return null
      t = isMorning ? transitUT(jd) - ha : transitUT(jd) + ha
    }
    return t
  }

  const solveAsr = (shadowFactor: number): number => {
    let t = dhuhrUT + 3.5
    for (let i = 0; i < 3; i++) {
      const jd = jdBase + t / 24
      const { decl } = solarPosition(jd)
      const altDeg = Math.atan(1 / (shadowFactor + Math.tan(Math.abs(safeLat - decl) * D2R))) * R2D
      const ha = hourAngleHours(altDeg, jd)
      if (ha === null) return dhuhrUT + 3.5
      t = transitUT(jd) + ha
    }
    return t
  }

  const rawSunrise = solveByAltitude(SUNRISE_SUNSET_ALTITUDE_DEG, true, 6)
  const rawMaghrib = solveByAltitude(SUNRISE_SUNSET_ALTITUDE_DEG, false, 6)
  const sunriseUT = rawSunrise ?? dhuhrUT - 6
  const maghribUT = rawMaghrib ?? dhuhrUT + 6
  const nightHours = Math.max(0, 24 - (maghribUT - sunriseUT))
  const fajrUT = solveByAltitude(-FAJR_ANGLE_DEG, true, 7.5) ?? sunriseUT - Math.min(FAJR_ANGLE_DEG / 60, 0.5) * nightHours
  const ishaUT = solveByAltitude(-ISHA_ANGLE_DEG, false, 7.5) ?? maghribUT + Math.min(ISHA_ANGLE_DEG / 60, 0.5) * nightHours
  const asrUT = solveAsr(ASR_SHADOW_FACTOR)

  const baseUtcMs = Date.UTC(year, month - 1, day)
  const rawHours: Record<string, number> = {
    fajr: fajrUT,
    sunrise: sunriseUT,
    dhuhr: dhuhrUT,
    asr: asrUT,
    maghrib: maghribUT,
    isha: ishaUT,
  }

  const result: Record<string, string> = { date: dateStr }
  for (const key of ALL_PRAYER_KEYS) {
    const rawMs = baseUtcMs + rawHours[key] * MS_PER_HOUR + QMDI_TEMKIN_MINUTES[key] * MS_PER_MINUTE
    const roundedMs = Math.round(rawMs / MS_PER_MINUTE) * MS_PER_MINUTE
    result[key] = formatTimeUtc3(roundedMs)
  }
  return result
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function isRamadanDate(dateKey: string): boolean {
  return RAMADAN_SEASONS.some((s) => dateKey >= s.startDate && dateKey <= s.endDate)
}

const LABELS: Record<AppLang, Record<EventKey, string>> = {
  ru: {
    suhur: 'Сухур (Фаджр)',
    iftar: 'Ифтар (Магриб)',
    fajr: 'Фаджр',
    dhuhr: 'Зухр',
    asr: 'Аср',
    maghrib: 'Магриб',
    isha: 'Иша',
  },
  'crh-Cyrl': {
    suhur: 'Саур (Саба)',
    iftar: 'Ифтар (Акъшам)',
    fajr: 'Саба',
    dhuhr: 'Уйле',
    asr: 'Экинди',
    maghrib: 'Акъшам',
    isha: 'Ятсы',
  },
  'crh-Latn': {
    suhur: 'Saur (Saba)',
    iftar: 'İftar (Aqşam)',
    fajr: 'Saba',
    dhuhr: 'Üyle',
    asr: 'Ekindi',
    maghrib: 'Aqşam',
    isha: 'Yatsı',
  },
}

function formatReminderMessage(
  lang: AppLang,
  eventKey: EventKey,
  timeStr: string,
  leadMinutes: number,
  city: (typeof CRIMEAN_CITIES)[number]
): { title: string; body: string; link: string } {
  const safeLang: AppLang = lang === 'crh-Cyrl' || lang === 'crh-Latn' ? lang : 'ru'
  const label = LABELS[safeLang][eventKey]
  const cityName = safeLang === 'crh-Latn' ? city.nameCrh : safeLang === 'crh-Cyrl' ? city.nameCyrl : city.nameRu
  const link = eventKey === 'suhur' || eventKey === 'iftar' ? '/ramadan' : `/prayer-times/${city.id}`

  if (safeLang === 'crh-Latn') {
    return {
      title: `${label} — ${leadMinutes} daqqadan`,
      body: `${cityName}: ${timeStr}. Hayırlı ibadetler!`,
      link,
    }
  }
  if (safeLang === 'crh-Cyrl') {
    return {
      title: `${label} — ${leadMinutes} дакъкъадан`,
      body: `${cityName}: ${timeStr}. Хайырлы ибадетлер!`,
      link,
    }
  }
  return {
    title: `${label} через ${leadMinutes} мин`,
    body: `${cityName}: ${timeStr}. Благодатного времени!`,
    link,
  }
}

async function releaseReminderClaim(
  supabaseUrl: string,
  restHeaders: Record<string, string>,
  userId: string,
  reminderDate: string,
  eventKey: EventKey
): Promise<void> {
  try {
    const delUrl =
      `${supabaseUrl}/rest/v1/prayer_reminder_deliveries` +
      `?user_id=eq.${encodeURIComponent(userId)}` +
      `&reminder_date=eq.${encodeURIComponent(reminderDate)}` +
      `&event_key=eq.${encodeURIComponent(eventKey)}`
    const delRes = await fetch(delUrl, {
      method: 'DELETE',
      headers: { ...restHeaders, Prefer: 'return=minimal' },
    })
    if (!delRes.ok) {
      console.error('Failed to release reminder delivery claim:', delRes.status)
    }
  } catch (e) {
    console.error('Error releasing reminder delivery claim:', e instanceof Error ? e.message : 'unknown')
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405)
  }

  const internalSecret = Deno.env.get('INTERNAL_FUNCTION_SECRET')
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

  if (!internalSecret || !supabaseUrl || !serviceRoleKey) {
    console.error('Missing required environment configuration for prayer-reminders')
    return jsonResponse({ error: 'Service misconfigured' }, 500)
  }

  if (!timingSafeEqualStr(extractInternalSecret(req), internalSecret)) {
    return jsonResponse({ error: 'Unauthorized' }, 401)
  }

  let body: Record<string, unknown> = {}
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    body = {}
  }

  const now = typeof body.nowIso === 'string' && !Number.isNaN(Date.parse(body.nowIso))
    ? new Date(body.nowIso)
    : new Date()
  const { dateKey: todayKey, minuteOfDay: nowMin } = getSimferopolClock(now)
  const tomorrowKey = addDaysToDateKey(todayKey, 1)

  const restHeaders = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
    'Content-Type': 'application/json',
  }

  try {
    const PAGE_SIZE = 500
    const CONCURRENCY = 10
    const rows: ReminderSetting[] = []
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const queryUrl =
        `${supabaseUrl}/rest/v1/prayer_reminder_settings` +
        `?select=user_id,city_id,suhur_enabled,iftar_enabled,prayers_enabled,lead_minutes,only_during_ramadan,language` +
        `&or=(suhur_enabled.eq.true,iftar_enabled.eq.true,prayers_enabled.eq.true)` +
        `&order=user_id.asc`

      const res = await fetch(queryUrl, {
        headers: {
          ...restHeaders,
          Range: `${offset}-${offset + PAGE_SIZE - 1}`,
        },
      })
      if (!res.ok) {
        console.error('Failed to load prayer_reminder_settings:', res.status)
        return jsonResponse({ error: 'Settings lookup failed' }, 500)
      }

      const page = (await res.json()) as ReminderSetting[]
      if (!Array.isArray(page) || page.length === 0) break
      rows.push(...page)
      if (page.length < PAGE_SIZE) break
    }

    const cityCache = new Map<string, Record<string, string>>()
    const getTimes = (dateKey: string, city: (typeof CRIMEAN_CITIES)[number]) => {
      const ck = `${dateKey}:${city.id}`
      const cached = cityCache.get(ck)
      if (cached) return cached
      const calc = calculateCityPrayerTimes(dateKey, city)
      cityCache.set(ck, calc)
      return calc
    }

    let checked = 0
    let sent = 0
    let skipped = 0

    const processRow = async (row: ReminderSetting) => {
      checked++
      const city = CRIMEAN_CITIES.find((c) => c.id === row.city_id) ?? CRIMEAN_CITIES[0]
      const lead = [5, 10, 15, 30, 45].includes(row.lead_minutes) ? row.lead_minutes : 15
      const todayTimes = getTimes(todayKey, city)
      const tomorrowTimes = nowMin >= 1380 ? getTimes(tomorrowKey, city) : null

      const candidates: Array<{ dateKey: string; eventKey: EventKey; timeStr: string; eventMin: number }> = []

      const pushCandidate = (dateKey: string, eventKey: EventKey, timeStr: string, offsetDays = 0) => {
        if (row.only_during_ramadan && !isRamadanDate(dateKey)) return
        const eventMin = hhmmToMinutes(timeStr) + offsetDays * 1440
        candidates.push({ dateKey, eventKey, timeStr, eventMin })
      }

      if (row.suhur_enabled) pushCandidate(todayKey, 'suhur', todayTimes.fajr)
      if (row.iftar_enabled) pushCandidate(todayKey, 'iftar', todayTimes.maghrib)
      if (row.prayers_enabled) {
        if (!row.suhur_enabled) pushCandidate(todayKey, 'fajr', todayTimes.fajr)
        pushCandidate(todayKey, 'dhuhr', todayTimes.dhuhr)
        pushCandidate(todayKey, 'asr', todayTimes.asr)
        if (!row.iftar_enabled) pushCandidate(todayKey, 'maghrib', todayTimes.maghrib)
        pushCandidate(todayKey, 'isha', todayTimes.isha)
      }

      if (tomorrowTimes && (row.suhur_enabled || row.prayers_enabled)) {
        const targetKey: EventKey = row.suhur_enabled ? 'suhur' : 'fajr'
        pushCandidate(tomorrowKey, targetKey, tomorrowTimes.fajr, 1)
      }

      if (candidates.length === 0) {
        skipped++
        return
      }

      for (const c of candidates) {
        const triggerMin = c.eventMin - lead
        if (!(triggerMin <= nowMin && triggerMin > nowMin - WINDOW_MINUTES)) {
          continue
        }

        // Atomic deduplication insert
        const dedupeRes = await fetch(
          `${supabaseUrl}/rest/v1/prayer_reminder_deliveries?on_conflict=user_id,reminder_date,event_key`,
          {
            method: 'POST',
            headers: {
              ...restHeaders,
              Prefer: 'resolution=ignore-duplicates,return=representation',
            },
            body: JSON.stringify({
              user_id: row.user_id,
              reminder_date: c.dateKey,
              event_key: c.eventKey,
            }),
          }
        )

        if (!dedupeRes.ok) {
          console.error('Delivery dedupe failed:', dedupeRes.status)
          continue
        }

        const inserted = (await dedupeRes.json()) as unknown[]
        if (!Array.isArray(inserted) || inserted.length === 0) {
          skipped++
          continue
        }

        const msg = formatReminderMessage(row.language, c.eventKey, c.timeStr, lead, city)
        try {
          const notifRes = await fetch(`${supabaseUrl}/rest/v1/user_notifications`, {
            method: 'POST',
            headers: {
              ...restHeaders,
              Prefer: 'return=minimal',
            },
            body: JSON.stringify({
              user_id: row.user_id,
              type: 'prayer_reminder',
              title: msg.title,
              body: msg.body,
              link: msg.link,
            }),
          })

          if (notifRes.ok) {
            sent++
          } else {
            console.error('Failed to insert reminder notification:', notifRes.status)
            await releaseReminderClaim(supabaseUrl, restHeaders, row.user_id, c.dateKey, c.eventKey)
          }
        } catch (err) {
          console.error(
            'Error inserting reminder notification:',
            err instanceof Error ? err.message : 'unknown'
          )
          await releaseReminderClaim(supabaseUrl, restHeaders, row.user_id, c.dateKey, c.eventKey)
        }
      }
    }

    for (let i = 0; i < rows.length; i += CONCURRENCY) {
      await Promise.all(rows.slice(i, i + CONCURRENCY).map(processRow))
    }

    return jsonResponse({ ok: true, date: todayKey, checked, sent, skipped }, 200)
  } catch (err) {
    console.error('Error in prayer-reminders handler:', err instanceof Error ? err.message : 'unknown')
    return jsonResponse({ error: 'Internal server error' }, 500)
  }
})
