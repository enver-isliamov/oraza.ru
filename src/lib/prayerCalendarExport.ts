import type { ResolvedCity } from '../data/cities'
import {
  ComputedPrayerTimes,
  HijriDateInfo,
  OBLIGATORY_PRAYER_KEYS,
  calculatePrayerTimes,
  dateKeyToMiddayDate,
  getHijriDate,
} from './prayerEngine'
import { ODD_QADR_NIGHTS, RamadanSeason, getRamadanDayDate } from './ramadanEngine'

export type IcsExportMode = 'all_prayers' | 'suhur_iftar'

export interface MonthlyPrayerRow {
  dateKey: string
  dayOfMonth: number
  weekdayIndex: number // 0=Sun..6=Sat
  isFriday: boolean
  times: ComputedPrayerTimes
  hijri: HijriDateInfo
}

export interface RamadanScheduleRow {
  dayNumber: number
  dateKey: string
  weekdayIndex: number // 0=Sun..6=Sat
  isFriday: boolean
  isOddNight: boolean
  isQadr27: boolean
  times: ComputedPrayerTimes
}

export function buildMonthlyPrayerSchedule(
  year: number,
  monthIndex0: number,
  city: ResolvedCity
): MonthlyPrayerRow[] {
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate()
  const rows: MonthlyPrayerRow[] = []
  const mm = String(monthIndex0 + 1).padStart(2, '0')

  for (let day = 1; day <= daysInMonth; day++) {
    const dd = String(day).padStart(2, '0')
    const dateKey = `${year}-${mm}-${dd}`
    const weekdayIndex = new Date(Date.UTC(year, monthIndex0, day)).getUTCDay()
    const times = calculatePrayerTimes(dateKey, city)
    const hijri = getHijriDate(dateKeyToMiddayDate(dateKey), city.timeZone)
    rows.push({
      dateKey,
      dayOfMonth: day,
      weekdayIndex,
      isFriday: weekdayIndex === 5,
      times,
      hijri,
    })
  }
  return rows
}

export function buildRamadanSchedule(
  season: RamadanSeason,
  city: ResolvedCity
): RamadanScheduleRow[] {
  const rows: RamadanScheduleRow[] = []
  for (let dayNumber = 1; dayNumber <= season.daysCount; dayNumber++) {
    const dateKey = getRamadanDayDate(season, dayNumber)
    const [y, m, d] = dateKey.split('-').map(Number)
    const weekdayIndex = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
    const times = calculatePrayerTimes(dateKey, city)
    rows.push({
      dayNumber,
      dateKey,
      weekdayIndex,
      isFriday: weekdayIndex === 5,
      isOddNight: (ODD_QADR_NIGHTS as readonly number[]).includes(dayNumber),
      isQadr27: dayNumber === 27,
      times,
    })
  }
  return rows
}

export function escapeIcsText(value: string): string {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder()
  if (encoder.encode(line).length <= 75) {
    return line
  }

  const parts: string[] = []
  let current = ''
  let currentBytes = 0

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length
    const limit = parts.length === 0 ? 75 : 74 // continuation line starts with single space
    if (currentBytes + chBytes > limit && current.length > 0) {
      parts.push(parts.length === 0 ? current : ` ${current}`)
      current = ch
      currentBytes = chBytes
    } else {
      current += ch
      currentBytes += chBytes
    }
  }
  if (current.length > 0) {
    parts.push(parts.length === 0 ? current : ` ${current}`)
  }
  return parts.join('\r\n')
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

function formatLocalDateTime(dateKey: string, totalMinutes: number): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const clamped = ((totalMinutes % 1440) + 1440) % 1440
  const dayOffset = Math.floor(totalMinutes / 1440)
  const dt = new Date(Date.UTC(y, m - 1, d + dayOffset))
  const yyyy = String(dt.getUTCFullYear()).padStart(4, '0')
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(dt.getUTCDate()).padStart(2, '0')
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0')
  const min = String(clamped % 60).padStart(2, '0')
  return `${yyyy}${mm}${dd}T${hh}${min}00`
}

function formatDateCompact(dateKey: string, addDays = 0): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d + addDays))
  const yyyy = String(dt.getUTCFullYear()).padStart(4, '0')
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(dt.getUTCDate()).padStart(2, '0')
  return `${yyyy}${mm}${dd}`
}

function formatUtcStamp(now = new Date()): string {
  const yyyy = String(now.getUTCFullYear()).padStart(4, '0')
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(now.getUTCDate()).padStart(2, '0')
  const hh = String(now.getUTCHours()).padStart(2, '0')
  const min = String(now.getUTCMinutes()).padStart(2, '0')
  const sec = String(now.getUTCSeconds()).padStart(2, '0')
  return `${yyyy}${mm}${dd}T${hh}${min}${sec}Z`
}

function resolveDeviceTimeZone(): string | undefined {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    return typeof tz === 'string' && tz.trim().length > 0 ? tz.trim() : undefined
  } catch {
    return undefined
  }
}

function pushIcsHeader(
  lines: string[],
  calendarName: string,
  tzId: string | undefined,
  includeSimferopolVtimezone: boolean
) {
  lines.push('BEGIN:VCALENDAR')
  lines.push('VERSION:2.0')
  lines.push('PRODID:-//ORAZA.RU//Prayer Schedule//RU')
  lines.push('CALSCALE:GREGORIAN')
  lines.push('METHOD:PUBLISH')
  lines.push(`X-WR-CALNAME:${escapeIcsText(calendarName)}`)
  if (tzId) {
    lines.push(`X-WR-TIMEZONE:${tzId}`)
  }
  if (includeSimferopolVtimezone) {
    lines.push('BEGIN:VTIMEZONE')
    lines.push('TZID:Europe/Simferopol')
    lines.push('BEGIN:STANDARD')
    lines.push('DTSTART:19700101T000000')
    lines.push('TZOFFSETFROM:+0300')
    lines.push('TZOFFSETTO:+0300')
    lines.push('TZNAME:MSK')
    lines.push('END:STANDARD')
    lines.push('END:VTIMEZONE')
  }
}

function pushTimedEvent(
  lines: string[],
  opts: {
    uid: string
    dtStamp: string
    useSimferopolTz: boolean
    dateKey: string
    timeHhmm: string
    startUtc: Date
    durationMinutes: number
    summary: string
    description: string
    location: string
    alarmMinutes?: number
  }
) {
  lines.push('BEGIN:VEVENT')
  lines.push(`UID:${opts.uid}`)
  lines.push(`DTSTAMP:${opts.dtStamp}`)
  if (opts.useSimferopolTz) {
    const startMin = hhmmToMinutes(opts.timeHhmm)
    lines.push(`DTSTART;TZID=Europe/Simferopol:${formatLocalDateTime(opts.dateKey, startMin)}`)
    lines.push(
      `DTEND;TZID=Europe/Simferopol:${formatLocalDateTime(opts.dateKey, startMin + opts.durationMinutes)}`
    )
  } else {
    const endUtc = new Date(opts.startUtc.getTime() + opts.durationMinutes * 60_000)
    lines.push(`DTSTART:${formatUtcStamp(opts.startUtc)}`)
    lines.push(`DTEND:${formatUtcStamp(endUtc)}`)
  }
  lines.push(`SUMMARY:${escapeIcsText(opts.summary)}`)
  lines.push(`DESCRIPTION:${escapeIcsText(opts.description)}`)
  lines.push(`LOCATION:${escapeIcsText(opts.location)}`)
  if (opts.alarmMinutes && opts.alarmMinutes > 0) {
    lines.push('BEGIN:VALARM')
    lines.push('ACTION:DISPLAY')
    lines.push(`DESCRIPTION:${escapeIcsText(opts.summary)}`)
    lines.push(`TRIGGER:-PT${opts.alarmMinutes}M`)
    lines.push('END:VALARM')
  }
  lines.push('END:VEVENT')
}

export function generateMonthlyPrayerIcs(
  rows: MonthlyPrayerRow[],
  city: ResolvedCity,
  cityDisplayName: string,
  options: {
    mode: IcsExportMode
    calendarName: string
    labels: Record<string, string>
    alarmMinutes?: number
  }
): string {
  const useSimferopolTz = city.timeZone === 'Europe/Simferopol'
  const headerTz = useSimferopolTz ? 'Europe/Simferopol' : city.timeZone || resolveDeviceTimeZone()
  const dtStamp = formatUtcStamp()
  const alarmMinutes = options.alarmMinutes ?? 15
  const citySlug = (city.isGeolocation ? 'geo' : city.id).replace(/[^a-z0-9_-]/gi, '')
  const lines: string[] = []

  pushIcsHeader(lines, options.calendarName, headerTz, useSimferopolTz)

  for (const row of rows) {
    if (options.mode === 'suhur_iftar') {
      pushTimedEvent(lines, {
        uid: `oraza-suhur-${citySlug}-${row.dateKey}@oraza.ru`,
        dtStamp,
        useSimferopolTz,
        dateKey: row.dateKey,
        timeHhmm: row.times.fajr,
        startUtc: row.times.timestamps.fajr,
        durationMinutes: 15,
        summary: `${options.labels.suhur || 'Сухур'} (${row.times.fajr})`,
        description: `${cityDisplayName} — oraza.ru/prayer-times`,
        location: cityDisplayName,
        alarmMinutes,
      })

      pushTimedEvent(lines, {
        uid: `oraza-iftar-${citySlug}-${row.dateKey}@oraza.ru`,
        dtStamp,
        useSimferopolTz,
        dateKey: row.dateKey,
        timeHhmm: row.times.maghrib,
        startUtc: row.times.timestamps.maghrib,
        durationMinutes: 20,
        summary: `${options.labels.iftar || 'Ифтар'} (${row.times.maghrib})`,
        description: `${cityDisplayName} — oraza.ru/prayer-times`,
        location: cityDisplayName,
        alarmMinutes,
      })
    } else {
      for (const prayerKey of OBLIGATORY_PRAYER_KEYS) {
        const label = options.labels[prayerKey] || prayerKey
        pushTimedEvent(lines, {
          uid: `oraza-${prayerKey}-${citySlug}-${row.dateKey}@oraza.ru`,
          dtStamp,
          useSimferopolTz,
          dateKey: row.dateKey,
          timeHhmm: row.times[prayerKey],
          startUtc: row.times.timestamps[prayerKey],
          durationMinutes: 15,
          summary: `${label} (${row.times[prayerKey]})`,
          description: `${cityDisplayName} — oraza.ru/prayer-times`,
          location: cityDisplayName,
          alarmMinutes,
        })
      }
    }
  }

  lines.push('END:VCALENDAR')
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`
}

export function generateRamadanIcs(
  season: RamadanSeason,
  rows: RamadanScheduleRow[],
  city: ResolvedCity,
  cityDisplayName: string,
  options: {
    calendarName: string
    labels: {
      suhur: string
      iftar: string
      qadr: string
      eid: string
      dayPrefix: string
    }
    alarmMinutes?: number
  }
): string {
  const useSimferopolTz = city.timeZone === 'Europe/Simferopol'
  const headerTz = useSimferopolTz ? 'Europe/Simferopol' : city.timeZone || resolveDeviceTimeZone()
  const dtStamp = formatUtcStamp()
  const alarmMinutes = options.alarmMinutes ?? 15
  const citySlug = (city.isGeolocation ? 'geo' : city.id).replace(/[^a-z0-9_-]/gi, '')
  const lines: string[] = []

  pushIcsHeader(lines, options.calendarName, headerTz, useSimferopolTz)

  for (const row of rows) {
    const dayTag = `${options.labels.dayPrefix} ${row.dayNumber}`

    pushTimedEvent(lines, {
      uid: `oraza-ramadan-${season.gregorianYear}-suhur-${citySlug}-${row.dayNumber}@oraza.ru`,
      dtStamp,
      useSimferopolTz,
      dateKey: row.dateKey,
      timeHhmm: row.times.fajr,
      startUtc: row.times.timestamps.fajr,
      durationMinutes: 15,
      summary: `${options.labels.suhur} · ${dayTag} (${row.times.fajr})`,
      description: `${cityDisplayName} — oraza.ru/ramadan`,
      location: cityDisplayName,
      alarmMinutes,
    })

    pushTimedEvent(lines, {
      uid: `oraza-ramadan-${season.gregorianYear}-iftar-${citySlug}-${row.dayNumber}@oraza.ru`,
      dtStamp,
      useSimferopolTz,
      dateKey: row.dateKey,
      timeHhmm: row.times.maghrib,
      startUtc: row.times.timestamps.maghrib,
      durationMinutes: 20,
      summary: `${options.labels.iftar} · ${dayTag} (${row.times.maghrib})`,
      description: `${cityDisplayName} — oraza.ru/ramadan`,
      location: cityDisplayName,
      alarmMinutes,
    })

    if (row.isQadr27) {
      lines.push('BEGIN:VEVENT')
      lines.push(`UID:oraza-ramadan-${season.gregorianYear}-qadr27-${citySlug}@oraza.ru`)
      lines.push(`DTSTAMP:${dtStamp}`)
      lines.push(`DTSTART;VALUE=DATE:${formatDateCompact(row.dateKey)}`)
      lines.push(`DTEND;VALUE=DATE:${formatDateCompact(row.dateKey, 1)}`)
      lines.push(`SUMMARY:${escapeIcsText(options.labels.qadr)}`)
      lines.push(`DESCRIPTION:${escapeIcsText(`${dayTag} · ${cityDisplayName} — oraza.ru/ramadan`)}`)
      lines.push('END:VEVENT')
    }
  }

  // Oraza Bayram / Eid al-Fitr
  lines.push('BEGIN:VEVENT')
  lines.push(`UID:oraza-eid-${season.gregorianYear}-${citySlug}@oraza.ru`)
  lines.push(`DTSTAMP:${dtStamp}`)
  lines.push(`DTSTART;VALUE=DATE:${formatDateCompact(season.eidDate)}`)
  lines.push(`DTEND;VALUE=DATE:${formatDateCompact(season.eidDate, 1)}`)
  lines.push(`SUMMARY:${escapeIcsText(options.labels.eid)}`)
  lines.push(`DESCRIPTION:${escapeIcsText(`${cityDisplayName} — oraza.ru/ramadan`)}`)
  lines.push('END:VEVENT')

  lines.push('END:VCALENDAR')
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`
}

export function downloadIcsFile(filename: string, content: string): void {
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '_')
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = safeName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
