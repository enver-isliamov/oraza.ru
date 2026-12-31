import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(__dirname, '..')
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'oraza-test-pr-'))

let tsEngine
let tsCities
let tsRamadan
let apiPrayer
let edgeCalc

function hhmmToMin(s) {
  const [h, m] = s.split(':').map(Number)
  return h * 60 + m
}

before(async () => {
  const peOut = path.join(TMP_DIR, 'prayerEngine.mjs')
  const citiesOut = path.join(TMP_DIR, 'cities.mjs')
  const ramadanOut = path.join(TMP_DIR, 'ramadanEngine.mjs')
  const edgeOut = path.join(TMP_DIR, 'edgeCalc.mjs')

  await build({ entryPoints: [path.join(REPO, 'src/lib/prayerEngine.ts')], bundle: true, format: 'esm', platform: 'node', outfile: peOut })
  await build({ entryPoints: [path.join(REPO, 'src/data/cities.ts')], bundle: true, format: 'esm', platform: 'node', outfile: citiesOut })
  await build({ entryPoints: [path.join(REPO, 'src/lib/ramadanEngine.ts')], bundle: true, format: 'esm', platform: 'node', outfile: ramadanOut })

  // Extract pure calculation code from Edge Function (strip Deno.serve block)
  const edgeSrc = fs.readFileSync(path.join(REPO, 'supabase/functions/prayer-reminders/index.ts'), 'utf8')
  const serveIdx = edgeSrc.indexOf('Deno.serve(')
  assert.ok(serveIdx > 0, 'Expected Deno.serve in prayer-reminders/index.ts')
  const edgePurePath = path.join(TMP_DIR, 'edgePure.ts')
  fs.writeFileSync(
    edgePurePath,
    `${edgeSrc.slice(0, serveIdx)}\nexport { CRIMEAN_CITIES, calculateCityPrayerTimes, isRamadanDate };\n`,
    'utf8'
  )
  await build({ entryPoints: [edgePurePath], bundle: true, format: 'esm', platform: 'node', outfile: edgeOut })

  tsEngine = await import(`file://${peOut}`)
  tsCities = await import(`file://${citiesOut}`)
  tsRamadan = await import(`file://${ramadanOut}`)
  apiPrayer = await import(`file://${path.join(REPO, 'api/_lib/prayerCalc.js')}`)
  edgeCalc = await import(`file://${edgeOut}`)
})

after(() => {
  fs.rmSync(TMP_DIR, { recursive: true, force: true })
})

describe('prayer engine parity and ordering', () => {
  const testDates = [
    '2026-12-21', // winter solstice
    '2027-02-08', // Ramadan 2027 day 1
    '2027-03-09', // Ramadan 2027 day 30
    '2027-03-21', // spring equinox
    '2027-06-21', // summer solstice
    '2027-09-23', // autumn equinox
    '2028-02-29', // leap year day
  ]

  it('matches across frontend TS, Vercel API JS, and Edge Function for all 12 Crimean cities', () => {
    assert.equal(tsCities.CRIMEAN_CITIES.length, 12)
    assert.equal(apiPrayer.CRIMEAN_CITIES.length, 12)
    assert.equal(edgeCalc.CRIMEAN_CITIES.length, 12)

    for (const city of tsCities.CRIMEAN_CITIES) {
      const resolved = tsCities.resolveCity({ type: 'preset', cityId: city.id })
      const apiCity = apiPrayer.getCityById(city.id)
      const edgeCity = edgeCalc.CRIMEAN_CITIES.find((c) => c.id === city.id)
      assert.ok(apiCity && edgeCity)

      for (const date of testDates) {
        const a = tsEngine.calculatePrayerTimes(date, resolved)
        const b = apiPrayer.calculateCityPrayerTimes(date, apiCity)
        const c = edgeCalc.calculateCityPrayerTimes(date, edgeCity)
        for (const k of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']) {
          assert.equal(b[k], a[k], `api mismatch ${city.id} ${date} ${k}`)
          assert.equal(c[k], a[k], `edge mismatch ${city.id} ${date} ${k}`)
        }
        const ordered = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((k) => hhmmToMin(a[k]))
        for (let i = 1; i < ordered.length; i++) {
          assert.ok(ordered[i] > ordered[i - 1], `non-monotonic times for ${city.id} ${date}: ${ordered.join(',')}`)
        }
      }
    }
  })

  it('computes sensible Qibla bearing for Crimea (~165°–185°)', () => {
    for (const city of tsCities.CRIMEAN_CITIES) {
      const bearing = tsEngine.getQiblaDirection(city.lat, city.lng)
      assert.ok(bearing >= 160 && bearing <= 190, `Unexpected Qibla for ${city.id}: ${bearing}`)
    }
  })

  it('clamps polar latitude prayer times cleanly without NaN and keeps strict ordering', () => {
    const murmansk = {
      id: 'murmansk',
      nameRu: 'Мурманск',
      nameCrh: 'Murmansk',
      lat: 68.96,
      lng: 33.08,
      timezone: 'Europe/Moscow',
      isGeolocation: true,
    }
    for (const date of ['2026-12-21', '2027-06-21']) {
      const t = tsEngine.calculatePrayerTimes(date, murmansk)
      const keys = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']
      for (const k of keys) {
        assert.match(t[k], /^\d{2}:\d{2}$/, `Invalid HH:MM for Murmansk ${date} ${k}: ${t[k]}`)
        assert.ok(Number.isFinite(t.timestamps[k].getTime()), `Non-finite timestamp for Murmansk ${date} ${k}`)
      }
      const ordered = keys.map((k) => t.timestamps[k].getTime())
      for (let i = 1; i < ordered.length; i++) {
        assert.ok(ordered[i] > ordered[i - 1], `Non-monotonic Murmansk times for ${date}: ${keys.map((k) => t[k]).join(',')}`)
      }
    }
  })

  it('formats Hijri date key deterministically without timezone drift', () => {
    const hijri = tsEngine.getHijriDateForDateKey('2027-02-08')
    assert.ok(hijri && typeof hijri.day === 'number' && typeof hijri.month === 'number' && typeof hijri.year === 'number')
    assert.ok(hijri.year >= 1447 && hijri.year <= 1449, `Unexpected Hijri year: ${hijri.year}`)
  })
})

describe('ramadan engine phases and countdown', () => {
  it('detects before, day 1, Qadr night 27, and last ten nights accurately', () => {
    const before = tsRamadan.getRamadanStatus('2027-01-29')
    assert.equal(before.phase, 'before')
    assert.equal(before.daysUntilStart, 10)

    const day1 = tsRamadan.getRamadanStatus('2027-02-08')
    assert.equal(day1.phase, 'during')
    assert.equal(day1.currentDay, 1)
    assert.equal(day1.isLastTenNights, false)

    const day27 = tsRamadan.getRamadanStatus('2027-03-06')
    assert.equal(day27.phase, 'during')
    assert.equal(day27.currentDay, 27)
    assert.equal(day27.isLastTenNights, true)
    assert.equal(day27.isOddNight, true)
    assert.equal(day27.isQadrNight27, true)

    assert.equal(edgeCalc.isRamadanDate('2027-02-08'), true)
    assert.equal(edgeCalc.isRamadanDate('2027-03-09'), true)
    assert.equal(edgeCalc.isRamadanDate('2027-03-10'), false)
  })

  it('rolls suhur/iftar countdown smoothly across all 3 daily segments', () => {
    const simf = tsCities.resolveCity({ type: 'preset', cityId: 'simferopol' })
    const today = tsEngine.calculatePrayerTimes('2027-02-15', simf)
    const tomorrow = tsEngine.calculatePrayerTimes('2027-02-16', simf)

    const preFajr = new Date(today.timestamps.fajr.getTime() - 30 * 60_000)
    const s1 = tsRamadan.getSuhurIftarCountdown(today, tomorrow, preFajr)
    assert.equal(s1.target, 'suhur')
    assert.equal(s1.isFastingNow, false)

    const midFast = new Date((today.timestamps.fajr.getTime() + today.timestamps.maghrib.getTime()) / 2)
    const s2 = tsRamadan.getSuhurIftarCountdown(today, tomorrow, midFast)
    assert.equal(s2.target, 'iftar')
    assert.equal(s2.isFastingNow, true)
    assert.ok(s2.fastProgressPct > 45 && s2.fastProgressPct < 55)

    const postMaghrib = new Date(today.timestamps.maghrib.getTime() + 60 * 60_000)
    const s3 = tsRamadan.getSuhurIftarCountdown(today, tomorrow, postMaghrib)
    assert.equal(s3.target, 'suhur')
    assert.equal(s3.isFastingNow, false)
    assert.equal(s3.targetTime, tomorrow.fajr)
  })
})
