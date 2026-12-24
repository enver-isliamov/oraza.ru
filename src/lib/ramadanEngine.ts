import {
  ComputedPrayerTimes,
  addDaysToDateKey,
  dateKeyToMiddayDate,
  getHijriDate,
} from './prayerEngine'

export interface RamadanSeason {
  hijriYear: number
  gregorianYear: number
  startDate: string // YYYY-MM-DD (first day of fasting)
  daysCount: 29 | 30
  eidDate: string // YYYY-MM-DD (Uraza Bayram / Eid al-Fitr)
}

export type RamadanPhase = 'before' | 'during'

export interface RamadanStatus {
  season: RamadanSeason
  phase: RamadanPhase
  currentDay: number | null
  daysUntilStart: number
  isLastTenNights: boolean
  isOddNight: boolean
  isQadrNight27: boolean
  todayDateStr: string
}

export interface FastCountdownInfo {
  target: 'suhur' | 'iftar'
  targetTime: string
  targetTimestamp: Date
  remainingMs: number
  formattedCountdown: string
  isFastingNow: boolean
  fastProgressPct: number
}

export const ODD_QADR_NIGHTS = [21, 23, 25, 27, 29] as const

// Reference astronomical/official Ramadan dates (confirmed annually by local muftiate)
export const RAMADAN_SEASONS: readonly RamadanSeason[] = [
  { hijriYear: 1447, gregorianYear: 2026, startDate: '2026-02-19', daysCount: 29, eidDate: '2026-03-20' },
  { hijriYear: 1448, gregorianYear: 2027, startDate: '2027-02-08', daysCount: 30, eidDate: '2027-03-10' },
  { hijriYear: 1449, gregorianYear: 2028, startDate: '2028-01-28', daysCount: 30, eidDate: '2028-02-27' },
  { hijriYear: 1450, gregorianYear: 2029, startDate: '2029-01-16', daysCount: 30, eidDate: '2029-02-15' },
] as const

const MS_PER_DAY = 86_400_000

function dateKeyToUtcMs(dateStr: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr)
  if (!match) {
    const now = new Date()
    return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  }
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

export function diffDateKeysDays(fromDateKey: string, toDateKey: string): number {
  return Math.round((dateKeyToUtcMs(toDateKey) - dateKeyToUtcMs(fromDateKey)) / MS_PER_DAY)
}

export function getRamadanDayDate(season: RamadanSeason, dayNumber: number): string {
  return addDaysToDateKey(season.startDate, dayNumber - 1)
}

function estimateFutureRamadanSeason(todayDateStr: string): RamadanSeason {
  const todayMidday = dateKeyToMiddayDate(todayDateStr)
  const hijri = getHijriDate(todayMidday)

  let targetHijriYear = hijri.year
  let approxDaysUntil = 0

  if (hijri.month < 9) {
    approxDaysUntil = Math.round((9 - hijri.month) * 29.53 - hijri.day + 1)
  } else if (hijri.month === 9) {
    approxDaysUntil = -(hijri.day - 1)
  } else {
    targetHijriYear = hijri.year + 1
    approxDaysUntil = Math.round((12 - hijri.month + 9) * 29.53 - hijri.day + 1)
  }

  const startDate = addDaysToDateKey(todayDateStr, approxDaysUntil)
  const gregorianYear = Number(startDate.slice(0, 4))
  return {
    hijriYear: targetHijriYear,
    gregorianYear,
    startDate,
    daysCount: 30,
    eidDate: addDaysToDateKey(startDate, 30),
  }
}

export function getActiveRamadanSeason(todayDateStr: string): RamadanSeason {
  for (const season of RAMADAN_SEASONS) {
    const lastDayDate = addDaysToDateKey(season.startDate, season.daysCount - 1)
    if (todayDateStr <= lastDayDate) {
      return season
    }
  }
  return estimateFutureRamadanSeason(todayDateStr)
}

export function getRamadanStatus(todayDateStr: string): RamadanStatus {
  const season = getActiveRamadanSeason(todayDateStr)
  const lastDayDate = addDaysToDateKey(season.startDate, season.daysCount - 1)

  if (todayDateStr >= season.startDate && todayDateStr <= lastDayDate) {
    const currentDay = diffDateKeysDays(season.startDate, todayDateStr) + 1
    const isLastTenNights = currentDay >= season.daysCount - 9
    const isOddNight = (ODD_QADR_NIGHTS as readonly number[]).includes(currentDay)
    const isQadrNight27 = currentDay === 27
    return {
      season,
      phase: 'during',
      currentDay,
      daysUntilStart: 0,
      isLastTenNights,
      isOddNight,
      isQadrNight27,
      todayDateStr,
    }
  }

  const daysUntilStart = Math.max(0, diffDateKeysDays(todayDateStr, season.startDate))
  return {
    season,
    phase: 'before',
    currentDay: null,
    daysUntilStart,
    isLastTenNights: false,
    isOddNight: false,
    isQadrNight27: false,
    todayDateStr,
  }
}

function formatDurationMs(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':')
}

export function getSuhurIftarCountdown(
  today: ComputedPrayerTimes,
  tomorrow: ComputedPrayerTimes,
  now: Date
): FastCountdownInfo {
  const nowMs = now.getTime()
  const fajrMs = today.timestamps.fajr.getTime()
  const maghribMs = today.timestamps.maghrib.getTime()

  if (nowMs < fajrMs) {
    const remainingMs = fajrMs - nowMs
    return {
      target: 'suhur',
      targetTime: today.fajr,
      targetTimestamp: today.timestamps.fajr,
      remainingMs,
      formattedCountdown: formatDurationMs(remainingMs),
      isFastingNow: false,
      fastProgressPct: 0,
    }
  }

  if (nowMs < maghribMs) {
    const remainingMs = maghribMs - nowMs
    const totalFastMs = Math.max(1, maghribMs - fajrMs)
    const fastProgressPct = Math.min(100, Math.max(0, ((nowMs - fajrMs) / totalFastMs) * 100))
    return {
      target: 'iftar',
      targetTime: today.maghrib,
      targetTimestamp: today.timestamps.maghrib,
      remainingMs,
      formattedCountdown: formatDurationMs(remainingMs),
      isFastingNow: true,
      fastProgressPct,
    }
  }

  const nextFajrMs = tomorrow.timestamps.fajr.getTime()
  const remainingMs = Math.max(0, nextFajrMs - nowMs)
  return {
    target: 'suhur',
    targetTime: tomorrow.fajr,
    targetTimestamp: tomorrow.timestamps.fajr,
    remainingMs,
    formattedCountdown: formatDurationMs(remainingMs),
    isFastingNow: false,
    fastProgressPct: 100,
  }
}
