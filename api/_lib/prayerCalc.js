// Pure-JS mirror of src/data/cities.ts and src/lib/prayerEngine.ts
// Calibrated to qmdi.ru (ДУМ Крыма): 16°/16° + temkin offsets.

export const CRIMEAN_CITIES = [
  { id: 'simferopol', nameRu: 'Симферополь', nameCrh: 'Aqmescit', lat: 44.9521, lng: 34.1024, timeZone: 'Europe/Simferopol' },
  { id: 'bakhchysarai', nameRu: 'Бахчисарай', nameCrh: 'Bağçasaray', lat: 44.7528, lng: 33.8608, timeZone: 'Europe/Simferopol' },
  { id: 'sevastopol', nameRu: 'Севастополь', nameCrh: 'Aqyar', lat: 44.6167, lng: 33.5254, timeZone: 'Europe/Simferopol' },
  { id: 'yalta', nameRu: 'Ялта', nameCrh: 'Yalta', lat: 44.4952, lng: 34.1663, timeZone: 'Europe/Simferopol' },
  { id: 'yevpatoria', nameRu: 'Евпатория', nameCrh: 'Kezlev', lat: 45.1904, lng: 33.3669, timeZone: 'Europe/Simferopol' },
  { id: 'feodosia', nameRu: 'Феодосия', nameCrh: 'Kefe', lat: 45.0319, lng: 35.3824, timeZone: 'Europe/Simferopol' },
  { id: 'kerch', nameRu: 'Керчь', nameCrh: 'Keriç', lat: 45.3562, lng: 36.4674, timeZone: 'Europe/Simferopol' },
  { id: 'dzhankoi', nameRu: 'Джанкой', nameCrh: 'Canköy', lat: 45.7086, lng: 34.3933, timeZone: 'Europe/Simferopol' },
  { id: 'alushta', nameRu: 'Алушта', nameCrh: 'Aluşta', lat: 44.6764, lng: 34.4100, timeZone: 'Europe/Simferopol' },
  { id: 'sudak', nameRu: 'Судак', nameCrh: 'Sudaq', lat: 44.8505, lng: 34.9762, timeZone: 'Europe/Simferopol' },
  { id: 'bilohirsk', nameRu: 'Белогорск', nameCrh: 'Qarasuvbazar', lat: 45.0545, lng: 34.6020, timeZone: 'Europe/Simferopol' },
  { id: 'saky', nameRu: 'Саки', nameCrh: 'Saq', lat: 45.1336, lng: 33.6000, timeZone: 'Europe/Simferopol' },
]

export const ALL_PRAYER_KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']

export const PRAYER_LABELS_RU = {
  fajr: 'Фаджр',
  sunrise: 'Восход',
  dhuhr: 'Зухр',
  asr: 'Аср',
  maghrib: 'Магриб',
  isha: 'Иша',
}

const FAJR_ANGLE_DEG = 16
const ISHA_ANGLE_DEG = 16
const SUNRISE_SUNSET_ALTITUDE_DEG = -0.8333
const ASR_SHADOW_FACTOR = 1

const QMDI_TEMKIN_MINUTES = {
  fajr: 0,
  sunrise: -10,
  dhuhr: 5,
  asr: 0,
  maghrib: 10,
  isha: 0,
}

const D2R = Math.PI / 180
const R2D = 180 / Math.PI
const MS_PER_MINUTE = 60_000
const MS_PER_HOUR = 3_600_000

const RU_MONTHS_GEN = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
]

function fixAngle(angle) {
  return angle - 360 * Math.floor(angle / 360)
}

function parseDateKey(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr ?? ''))
  if (match) {
    return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
  }
  const now = new Date()
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, day: now.getUTCDate() }
}

function julianDay(year, month, day) {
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

function solarPosition(jd) {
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

function formatTimeInTimeZone(date, timeZone) {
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
    // Fallback below
  }
  const shifted = new Date(date.getTime() + 3 * MS_PER_HOUR)
  return `${String(shifted.getUTCHours()).padStart(2, '0')}:${String(shifted.getUTCMinutes()).padStart(2, '0')}`
}

export function getCityById(cityId) {
  return CRIMEAN_CITIES.find((c) => c.id === cityId) ?? null
}

export function getTodayDateKeySimferopol(now = new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Simferopol',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
    const formatted = formatter.format(now)
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) return formatted
    const parts = formatter.formatToParts(now)
    const y = parts.find((p) => p.type === 'year')?.value
    const m = parts.find((p) => p.type === 'month')?.value
    const d = parts.find((p) => p.type === 'day')?.value
    if (y && m && d) return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  } catch {
    // Fallback UTC+3
  }
  const shifted = new Date(now.getTime() + 3 * MS_PER_HOUR)
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`
}

export function formatRussianDateFromKey(dateStr) {
  const { year, month, day } = parseDateKey(dateStr)
  const monthLabel = RU_MONTHS_GEN[Math.max(0, Math.min(11, month - 1))]
  return `${day} ${monthLabel} ${year}`
}

export function calculateCityPrayerTimes(dateStr, city) {
  const { year, month, day } = parseDateKey(dateStr)
  const safeLat = Math.max(-89.9, Math.min(89.9, city.lat))
  const lng = city.lng
  const jdBase = julianDay(year, month, day)

  const transitUT = (jd) => 12 - lng / 15 - solarPosition(jd).eqTimeMin / 60

  const hourAngleHours = (altDeg, jd) => {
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

  const solveByAltitude = (altDeg, isMorning, initOffsetHours) => {
    let t = dhuhrUT + (isMorning ? -initOffsetHours : initOffsetHours)
    for (let i = 0; i < 3; i++) {
      const jd = jdBase + t / 24
      const ha = hourAngleHours(altDeg, jd)
      if (ha === null) return null
      t = isMorning ? transitUT(jd) - ha : transitUT(jd) + ha
    }
    return t
  }

  const solveAsr = (shadowFactor) => {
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

  const fajrUT = solveByAltitude(-FAJR_ANGLE_DEG, true, 7.5) ?? sunriseUT - fajrPortion * nightHours
  const ishaUT = solveByAltitude(-ISHA_ANGLE_DEG, false, 7.5) ?? maghribUT + ishaPortion * nightHours
  const asrUT = solveAsr(ASR_SHADOW_FACTOR)

  const baseUtcMs = Date.UTC(year, month - 1, day)
  const rawHours = {
    fajr: fajrUT,
    sunrise: sunriseUT,
    dhuhr: dhuhrUT,
    asr: asrUT,
    maghrib: maghribUT,
    isha: ishaUT,
  }

  const result = { date: dateStr }
  for (const key of ALL_PRAYER_KEYS) {
    const rawMs = baseUtcMs + rawHours[key] * MS_PER_HOUR + QMDI_TEMKIN_MINUTES[key] * MS_PER_MINUTE
    const roundedMs = Math.round(rawMs / MS_PER_MINUTE) * MS_PER_MINUTE
    result[key] = formatTimeInTimeZone(new Date(roundedMs), city.timeZone)
  }
  return result
}
