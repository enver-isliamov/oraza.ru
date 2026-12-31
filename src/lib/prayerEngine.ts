import { ResolvedCity } from '../data/cities'
import { PrayerTimeRow } from './supabase'

export type PrayerKey = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'
export type ObligatoryPrayerKey = Exclude<PrayerKey, 'sunrise'>
export type PrayerSource = 'qmdi_db' | 'calculated_qmdi'
export type CardinalKey = 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW'

export interface ComputedPrayerTimes {
  date: string
  fajr: string
  sunrise: string
  dhuhr: string
  asr: string
  maghrib: string
  isha: string
  timestamps: Record<PrayerKey, Date>
  source: PrayerSource
}

export interface NextPrayerInfo {
  currentKey: PrayerKey
  nextKey: PrayerKey
  nextTime: string
  nextTimestamp: Date
  remainingMs: number
  formattedCountdown: string
  isTomorrow: boolean
}

export interface HijriDateInfo {
  day: number
  month: number
  year: number
  monthNameRu: string
  monthNameCrh: string
  formattedRu: string
  formattedCrh: string
}

export const ALL_PRAYER_KEYS: readonly PrayerKey[] = [
  'fajr',
  'sunrise',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
] as const

export const OBLIGATORY_PRAYER_KEYS: readonly ObligatoryPrayerKey[] = [
  'fajr',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
] as const

export const PRAYER_ARABIC: Record<PrayerKey, string> = {
  fajr: 'الفجر',
  sunrise: 'شروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
}

// Verified calibration parameters matching live qmdi.ru (ДУМ Крыма) within <= 1 min
const FAJR_ANGLE_DEG = 16
const ISHA_ANGLE_DEG = 16
const SUNRISE_SUNSET_ALTITUDE_DEG = -0.8333
const ASR_SHADOW_FACTOR = 1 // Shafi / Diyanet / QMDI standard

const QMDI_TEMKIN_MINUTES: Record<PrayerKey, number> = {
  fajr: 0,
  sunrise: -10,
  dhuhr: 5,
  asr: 0,
  maghrib: 10,
  isha: 0,
}

// Kaaba coordinates (Mecca)
const KAABA_LAT_DEG = 21.4225
const KAABA_LNG_DEG = 39.8262

const D2R = Math.PI / 180
const R2D = 180 / Math.PI
const MS_PER_MINUTE = 60_000
const MS_PER_HOUR = 3_600_000

const HIJRI_MONTHS_RU: readonly string[] = [
  'Мухаррам',
  'Сафар',
  'Раби аль-авваль',
  'Раби ас-сани',
  'Джумада аль-уля',
  'Джумада ас-сани',
  'Раджаб',
  'Шаабан',
  'Рамазан',
  'Шавваль',
  'Зуль-када',
  'Зуль-хиджа',
]

const HIJRI_MONTHS_CRH: readonly string[] = [
  'Muharrem',
  'Safer',
  'Rebiülevvel',
  'Rebiülahir',
  'Cemaziyelevvel',
  'Cemaziyelahir',
  'Recep',
  'Şaban',
  'Ramazan',
  'Şevval',
  'Zilkade',
  'Zilhicce',
]

const CARDINAL_KEYS: readonly CardinalKey[] = [
  'N',
  'NE',
  'E',
  'SE',
  'S',
  'SW',
  'W',
  'NW',
]

function fixAngle(angle: number): number {
  return angle - 360 * Math.floor(angle / 360)
}

function parseDateKey(dateStr: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr)
  if (match) {
    return {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
    }
  }
  const now = new Date()
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  }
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
  return (
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    day +
    b -
    1524.5
  )
}

// Jean Meeus astronomical solar position (declination in degrees, equation of time in minutes)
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
  const eps0 =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60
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

export function formatDateKeyInTimeZone(date: Date, timeZone?: string): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    const formatted = formatter.format(date)
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return formatted
    }
    const parts = formatter.formatToParts(date)
    const year = parts.find((p) => p.type === 'year')?.value
    const month = parts.find((p) => p.type === 'month')?.value
    const day = parts.find((p) => p.type === 'day')?.value
    if (year && month && day) {
      return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
    }
  } catch {
    // Fallback to local calendar date
  }
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatTimeInTimeZone(date: Date, timeZone?: string): string {
  try {
    const formatter = new Intl.DateTimeFormat('ru-RU', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
    const formatted = formatter.format(date).replace(/^24:/, '00:')
    if (/^\d{2}:\d{2}$/.test(formatted)) {
      return formatted
    }
  } catch {
    // Fallback to local time
  }
  const h = String(date.getHours()).padStart(2, '0')
  const m = String(date.getMinutes()).padStart(2, '0')
  return `${h}:${m}`
}

export function addDaysToDateKey(dateStr: string, days: number): string {
  const { year, month, day } = parseDateKey(dateStr)
  const dt = new Date(Date.UTC(year, month - 1, day + days))
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function dateKeyToMiddayDate(dateStr: string): Date {
  const { year, month, day } = parseDateKey(dateStr)
  return new Date(year, month - 1, day, 12, 0, 0)
}

export function calculatePrayerTimes(dateStr: string, city: ResolvedCity): ComputedPrayerTimes {
  const { year, month, day } = parseDateKey(dateStr)
  const safeLat = Math.max(-89.9, Math.min(89.9, city.lat))
  const lng = city.lng
  const jdBase = julianDay(year, month, day)

  const transitUT = (jd: number): number => 12 - lng / 15 - solarPosition(jd).eqTimeMin / 60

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
      const altDeg =
        Math.atan(1 / (shadowFactor + Math.tan(Math.abs(safeLat - decl) * D2R))) * R2D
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

  const fajrPortion = Math.min(FAJR_ANGLE_DEG / 60, 0.5)
  const ishaPortion = Math.min(ISHA_ANGLE_DEG / 60, 0.5)

  const rawFajr = solveByAltitude(-FAJR_ANGLE_DEG, true, 7.5)
  const rawIsha = solveByAltitude(-ISHA_ANGLE_DEG, false, 7.5)
  let fajrUT = rawFajr ?? sunriseUT - fajrPortion * nightHours
  let ishaUT = rawIsha ?? maghribUT + ishaPortion * nightHours
  let asrUT = solveAsr(ASR_SHADOW_FACTOR)

  if (Math.abs(safeLat) >= 48 || rawSunrise === null || rawMaghrib === null) {
    const safeMinNight = Math.max(0.5, nightHours)
    const fallbackFajr = sunriseUT - fajrPortion * safeMinNight
    const fallbackIsha = maghribUT + ishaPortion * safeMinNight
    if (!Number.isFinite(fajrUT) || fajrUT >= sunriseUT - 0.35 || fajrUT < sunriseUT - 8) {
      fajrUT = Math.min(sunriseUT - 0.35, fallbackFajr)
    }
    if (!Number.isFinite(ishaUT) || ishaUT <= maghribUT + 0.35 || ishaUT > maghribUT + 8) {
      ishaUT = Math.max(maghribUT + 0.35, fallbackIsha)
    }
    if (!Number.isFinite(asrUT) || asrUT <= dhuhrUT + 0.25 || asrUT >= maghribUT - 0.1) {
      asrUT = dhuhrUT + (maghribUT - dhuhrUT) * 0.55
    }
    if (fajrUT >= sunriseUT - 0.35) fajrUT = sunriseUT - 0.35
    if (asrUT <= dhuhrUT + 0.25) asrUT = dhuhrUT + 0.25
    if (asrUT >= maghribUT - 0.1) asrUT = maghribUT - 0.1
    if (ishaUT <= maghribUT + 0.35) ishaUT = maghribUT + 0.35
  }

  const baseUtcMs = Date.UTC(year, month - 1, day)
  const rawHours: Record<PrayerKey, number> = {
    fajr: fajrUT,
    sunrise: sunriseUT,
    dhuhr: dhuhrUT,
    asr: asrUT,
    maghrib: maghribUT,
    isha: ishaUT,
  }

  const timestamps = {} as Record<PrayerKey, Date>
  const formatted = {} as Record<PrayerKey, string>

  for (const key of ALL_PRAYER_KEYS) {
    const rawMs = baseUtcMs + rawHours[key] * MS_PER_HOUR + QMDI_TEMKIN_MINUTES[key] * MS_PER_MINUTE
    const roundedMs = Math.round(rawMs / MS_PER_MINUTE) * MS_PER_MINUTE
    const dt = new Date(roundedMs)
    timestamps[key] = dt
    formatted[key] = formatTimeInTimeZone(dt, city.timeZone)
  }

  return {
    date: dateStr,
    ...formatted,
    timestamps,
    source: 'calculated_qmdi',
  }
}

function parseHm(value: string): string {
  const sliced = value.trim().slice(0, 5)
  return /^\d{2}:\d{2}$/.test(sliced) ? sliced : '00:00'
}

export function buildPrayerTimesFromDbRow(row: PrayerTimeRow): ComputedPrayerTimes {
  const formatted: Record<PrayerKey, string> = {
    fajr: parseHm(row.fajr),
    sunrise: parseHm(row.sunrise),
    dhuhr: parseHm(row.dhuhr),
    asr: parseHm(row.asr),
    maghrib: parseHm(row.maghrib),
    isha: parseHm(row.isha),
  }

  // Europe/Simferopol is permanently UTC+03:00 (no DST)
  const timestamps = {} as Record<PrayerKey, Date>
  for (const key of ALL_PRAYER_KEYS) {
    timestamps[key] = new Date(`${row.date}T${formatted[key]}:00+03:00`)
  }

  return {
    date: row.date,
    ...formatted,
    timestamps,
    source: 'qmdi_db',
  }
}

function formatDurationMs(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':')
}

export function getNextPrayerInfo(
  today: ComputedPrayerTimes,
  tomorrow: ComputedPrayerTimes,
  now: Date
): NextPrayerInfo {
  const nowMs = now.getTime()

  for (let i = 0; i < ALL_PRAYER_KEYS.length; i++) {
    const key = ALL_PRAYER_KEYS[i]
    const targetDate = today.timestamps[key]
    if (nowMs < targetDate.getTime()) {
      const currentKey: PrayerKey = i > 0 ? ALL_PRAYER_KEYS[i - 1] : 'isha'
      const remainingMs = targetDate.getTime() - nowMs
      return {
        currentKey,
        nextKey: key,
        nextTime: today[key],
        nextTimestamp: targetDate,
        remainingMs,
        formattedCountdown: formatDurationMs(remainingMs),
        isTomorrow: false,
      }
    }
  }

  const nextTimestamp = tomorrow.timestamps.fajr
  const remainingMs = nextTimestamp.getTime() - nowMs
  return {
    currentKey: 'isha',
    nextKey: 'fajr',
    nextTime: tomorrow.fajr,
    nextTimestamp,
    remainingMs,
    formattedCountdown: formatDurationMs(remainingMs),
    isTomorrow: true,
  }
}

// Compact tabular Islamic (Kuwaiti) calendar fallback for environments lacking Intl Hijri calendars
function gregorianToTabularHijri(year: number, month: number, day: number): {
  year: number
  month: number
  day: number
} {
  const jd = Math.floor(julianDay(year, month, day) + 0.5)
  let l = jd - 1948440 + 10632
  const n = Math.floor((l - 1) / 10631)
  l = l - 10631 * n + 354
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238)
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29
  const hijriMonth = Math.floor((24 * l) / 709)
  const hijriDay = l - Math.floor((709 * hijriMonth) / 24)
  const hijriYear = 30 * n + j - 30
  return {
    year: hijriYear,
    month: Math.min(12, Math.max(1, hijriMonth)),
    day: Math.min(30, Math.max(1, hijriDay)),
  }
}

export function getHijriDate(date: Date, timeZone?: string): HijriDateInfo {
  const locales = [
    'en-u-ca-islamic-umalqura',
    'en-u-ca-islamic-civil',
    'en-u-ca-islamic',
  ]

  let parsed: { day: number; month: number; year: number } | null = null

  for (const locale of locales) {
    try {
      const parts = new Intl.DateTimeFormat(locale, {
        timeZone,
        day: 'numeric',
        month: 'numeric',
        year: 'numeric',
      }).formatToParts(date)

      const dayVal = Number(parts.find((p) => p.type === 'day')?.value)
      const monthVal = Number(parts.find((p) => p.type === 'month')?.value)
      const yearRaw = parts.find((p) => p.type === 'year')?.value ?? ''
      const yearVal = Number(yearRaw.replace(/[^\d]/g, ''))

      if (
        Number.isFinite(dayVal) &&
        dayVal >= 1 &&
        dayVal <= 30 &&
        Number.isFinite(monthVal) &&
        monthVal >= 1 &&
        monthVal <= 12 &&
        Number.isFinite(yearVal) &&
        yearVal >= 1300 &&
        yearVal <= 1700
      ) {
        parsed = { day: dayVal, month: monthVal, year: yearVal }
        break
      }
    } catch {
      // Try next locale
    }
  }

  if (!parsed) {
    const key = formatDateKeyInTimeZone(date, timeZone)
    const { year, month, day } = parseDateKey(key)
    parsed = gregorianToTabularHijri(year, month, day)
  }

  const monthNameRu = HIJRI_MONTHS_RU[parsed.month - 1]
  const monthNameCrh = HIJRI_MONTHS_CRH[parsed.month - 1]

  return {
    day: parsed.day,
    month: parsed.month,
    year: parsed.year,
    monthNameRu,
    monthNameCrh,
    formattedRu: `${parsed.day} ${monthNameRu} ${parsed.year} г. х.`,
    formattedCrh: `${parsed.day} ${monthNameCrh} ${parsed.year} h.`,
  }
}

export function getHijriDateForDateKey(dateStr: string): HijriDateInfo {
  const { year, month, day } = parseDateKey(dateStr)
  return getHijriDate(new Date(Date.UTC(year, month - 1, day, 12, 0, 0)), 'UTC')
}

export function getQiblaDirection(lat: number, lng: number): number {
  const lat1 = lat * D2R
  const lon1 = lng * D2R
  const lat2 = KAABA_LAT_DEG * D2R
  const lon2 = KAABA_LNG_DEG * D2R
  const dLon = lon2 - lon1

  const y = Math.sin(dLon)
  const x = Math.cos(lat1) * Math.tan(lat2) - Math.sin(lat1) * Math.cos(dLon)
  return fixAngle(Math.atan2(y, x) * R2D)
}

export function getCardinalDirectionKey(degrees: number): CardinalKey {
  const normalized = fixAngle(degrees)
  const idx = Math.round(normalized / 45) % 8
  return CARDINAL_KEYS[idx]
}
