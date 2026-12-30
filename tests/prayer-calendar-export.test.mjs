import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(__dirname, '..')
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'oraza-test-cal-'))

let calMod
let citiesMod
let ramadanMod

before(async () => {
  const calOut = path.join(TMP_DIR, 'prayerCalendarExport.mjs')
  const citiesOut = path.join(TMP_DIR, 'cities.mjs')
  const ramadanOut = path.join(TMP_DIR, 'ramadanEngine.mjs')
  await Promise.all([
    build({ entryPoints: [path.join(REPO, 'src/lib/prayerCalendarExport.ts')], bundle: true, format: 'esm', platform: 'node', outfile: calOut }),
    build({ entryPoints: [path.join(REPO, 'src/data/cities.ts')], bundle: true, format: 'esm', platform: 'node', outfile: citiesOut }),
    build({ entryPoints: [path.join(REPO, 'src/lib/ramadanEngine.ts')], bundle: true, format: 'esm', platform: 'node', outfile: ramadanOut }),
  ])
  calMod = await import(`file://${calOut}`)
  citiesMod = await import(`file://${citiesOut}`)
  ramadanMod = await import(`file://${ramadanOut}`)
})

after(() => {
  fs.rmSync(TMP_DIR, { recursive: true, force: true })
})

describe('Monthly and Ramadan schedule builders', () => {
  it('computes accurate day counts including leap years and valid HH:MM times', () => {
    const city = citiesMod.resolveCity({ type: 'preset', cityId: 'simferopol' })
    const feb2027 = calMod.buildMonthlyPrayerSchedule(2027, 1, city)
    const feb2028 = calMod.buildMonthlyPrayerSchedule(2028, 1, city)
    const dec2026 = calMod.buildMonthlyPrayerSchedule(2026, 11, city)

    assert.equal(feb2027.length, 28)
    assert.equal(feb2028.length, 29)
    assert.equal(dec2026.length, 31)
    assert.ok(dec2026.some((r) => r.isFriday))
    for (const r of feb2027) {
      for (const k of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']) {
        assert.match(r.times[k], /^\d{2}:\d{2}$/)
      }
    }
  })

  it('builds Ramadan 2027 schedule with 30 days and Qadr night 27 flag', () => {
    const city = citiesMod.resolveCity({ type: 'preset', cityId: 'bakhchysarai' })
    const season = ramadanMod.RAMADAN_SEASONS.find((s) => s.gregorianYear === 2027)
    const rows = calMod.buildRamadanSchedule(season, city)
    assert.equal(rows.length, 30)
    assert.equal(rows[0].dateKey, '2027-02-08')
    assert.equal(rows[26].isQadr27, true)
    assert.equal(rows[26].isOddNight, true)
    assert.equal(rows.filter((r) => r.isOddNight).length, 5)
  })
})

describe('RFC 5545 .ics export generator', () => {
  it('escapes special text and folds UTF-8 lines over 75 octets', () => {
    assert.equal(calMod.escapeIcsText('A, B; C\\D\nE'), 'A\\, B\\; C\\\\D\\nE')
    const longLine = `SUMMARY:${'Крымскотатарский календарь намазов и поста '.repeat(4)}`
    const folded = calMod.foldIcsLine(longLine)
    const encoder = new TextEncoder()
    const segments = folded.split('\r\n')
    assert.ok(segments.length > 1)
    for (const seg of segments) {
      assert.ok(encoder.encode(seg).length <= 75, `Line exceeded 75 bytes: ${encoder.encode(seg).length}`)
    }
    assert.ok(segments[1].startsWith(' '))
  })

  it('generates valid monthly .ics for all_prayers (5/day) and suhur_iftar (2/day)', () => {
    const city = citiesMod.resolveCity({ type: 'preset', cityId: 'simferopol' })
    const rows = calMod.buildMonthlyPrayerSchedule(2027, 1, city)
    const labels = { fajr: 'Фаджр', dhuhr: 'Зухр', asr: 'Аср', maghrib: 'Магриб', isha: 'Иша', suhur: 'Сухур', iftar: 'Ифтар' }

    const allIcs = calMod.generateMonthlyPrayerIcs(rows, city, 'Симферополь', {
      mode: 'all_prayers',
      calendarName: 'ORAZA Февраль 2027',
      labels,
      alarmMinutes: 15,
    })
    assert.match(allIcs, /^BEGIN:VCALENDAR\r\n/)
    assert.match(allIcs, /BEGIN:VTIMEZONE\r\nTZID:Europe\/Simferopol\r\n/)
    assert.match(allIcs, /TRIGGER:-PT15M\r\n/)
    assert.match(allIcs, /END:VCALENDAR\r\n$/)
    assert.equal((allIcs.match(/BEGIN:VEVENT\r\n/g) || []).length, 28 * 5)

    const fastIcs = calMod.generateMonthlyPrayerIcs(rows, city, 'Симферополь', {
      mode: 'suhur_iftar',
      calendarName: 'ORAZA Пост Февраль 2027',
      labels,
      alarmMinutes: 10,
    })
    assert.equal((fastIcs.match(/BEGIN:VEVENT\r\n/g) || []).length, 28 * 2)
    assert.match(fastIcs, /TRIGGER:-PT10M\r\n/)
  })

  it('generates Ramadan 2027 .ics with suhur, iftar, Night of Qadr, and Oraza Bayram', () => {
    const city = citiesMod.resolveCity({ type: 'preset', cityId: 'simferopol' })
    const season = ramadanMod.RAMADAN_SEASONS.find((s) => s.gregorianYear === 2027)
    const rows = calMod.buildRamadanSchedule(season, city)
    const ics = calMod.generateRamadanIcs(season, rows, city, 'Симферополь', {
      calendarName: 'Рамазан 2027',
      labels: { suhur: 'Сухур', iftar: 'Ифтар', qadr: 'Ночь Предопределения', eid: 'Ораза Байрам', dayPrefix: 'День' },
      alarmMinutes: 15,
    })
    // 30 suhur + 30 iftar + 1 Qadr + 1 Eid = 62 events
    assert.equal((ics.match(/BEGIN:VEVENT\r\n/g) || []).length, 62)
    assert.match(ics, /DTSTART;VALUE=DATE:20270310\r\n/)
    assert.match(ics, /SUMMARY:Ораза Байрам\r\n/)
    assert.match(ics, /SUMMARY:Ночь Предопределения\r\n/)
  })

  it('uses UTC timestamps without Europe/Simferopol for unsnapped geolocation exports', () => {
    const geoCity = {
      id: 'geo',
      nameRu: 'Моё местоположение',
      nameCrh: 'Menim yerim',
      lat: 52.37,
      lng: 4.89,
      isGeolocation: true,
    }
    const labels = { fajr: 'Фаджр', dhuhr: 'Зухр', asr: 'Аср', maghrib: 'Магриб', isha: 'Иша', suhur: 'Сухур', iftar: 'Ифтар' }
    const monthRows = calMod.buildMonthlyPrayerSchedule(2027, 1, geoCity)
    const monthIcs = calMod.generateMonthlyPrayerIcs(monthRows, geoCity, geoCity.nameRu, {
      mode: 'suhur_iftar',
      calendarName: 'ORAZA Geo',
      labels,
      alarmMinutes: 15,
    })
    assert.equal(monthIcs.includes('Europe/Simferopol'), false)
    assert.equal(monthIcs.includes('+0300'), false)
    const expectedFajrUtc = monthRows[0].times.timestamps.fajr.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
    const expectedFajrEndUtc = new Date(monthRows[0].times.timestamps.fajr.getTime() + 15 * 60_000).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
    assert.match(monthIcs, new RegExp(`DTSTART:${expectedFajrUtc}\\r\\nDTEND:${expectedFajrEndUtc}\\r\\n`))

    const season = ramadanMod.RAMADAN_SEASONS.find((s) => s.gregorianYear === 2027)
    const ramRows = calMod.buildRamadanSchedule(season, geoCity)
    const ramIcs = calMod.generateRamadanIcs(season, ramRows, geoCity, geoCity.nameRu, {
      calendarName: 'Ramadan Geo',
      labels: { suhur: 'Сухур', iftar: 'Ифтар', qadr: 'Ночь Предопределения', eid: 'Ораза Байрам', dayPrefix: 'День' },
      alarmMinutes: 15,
    })
    assert.equal(ramIcs.includes('Europe/Simferopol'), false)
    assert.equal(ramIcs.includes('+0300'), false)
    const expectedRamFajrUtc = ramRows[0].times.timestamps.fajr.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
    assert.match(ramIcs, new RegExp(`DTSTART:${expectedRamFajrUtc}\\r\\n`))
  })

  it('anchors Suhur events at exact Fajr time so -PT15M alarm fires 15 minutes before Fajr', () => {
    const city = citiesMod.resolveCity({ type: 'preset', cityId: 'simferopol' })
    const rows = calMod.buildMonthlyPrayerSchedule(2027, 1, city)
    const first = rows[0]
    const [fh, fm] = first.times.fajr.split(':').map(Number)
    const startExpected = `20270201T${String(fh).padStart(2, '0')}${String(fm).padStart(2, '0')}00`
    const endTotal = fh * 60 + fm + 15
    const endExpected = `20270201T${String(Math.floor(endTotal / 60)).padStart(2, '0')}${String(endTotal % 60).padStart(2, '0')}00`

    const monthIcs = calMod.generateMonthlyPrayerIcs([first], city, 'Симферополь', {
      mode: 'suhur_iftar',
      calendarName: 'ORAZA Suhur Check',
      labels: { suhur: 'Сухур', iftar: 'Ифтар' },
      alarmMinutes: 15,
    })
    assert.match(monthIcs, new RegExp(`DTSTART;TZID=Europe/Simferopol:${startExpected}\\r\\nDTEND;TZID=Europe/Simferopol:${endExpected}\\r\\n`))
    assert.match(monthIcs, /TRIGGER:-PT15M\r\n/)

    const season = ramadanMod.RAMADAN_SEASONS.find((s) => s.gregorianYear === 2027)
    const ramRows = calMod.buildRamadanSchedule(season, city)
    const r0 = ramRows[0]
    const [rfh, rfm] = r0.times.fajr.split(':').map(Number)
    const rStart = `20270208T${String(rfh).padStart(2, '0')}${String(rfm).padStart(2, '0')}00`
    const rEndTotal = rfh * 60 + rfm + 15
    const rEnd = `20270208T${String(Math.floor(rEndTotal / 60)).padStart(2, '0')}${String(rEndTotal % 60).padStart(2, '0')}00`
    const ramIcs = calMod.generateRamadanIcs(season, [r0], city, 'Симферополь', {
      calendarName: 'ORAZA Ramadan Suhur Check',
      labels: { suhur: 'Сухур', iftar: 'Ифтар', qadr: 'Ночь Предопределения', eid: 'Ораза Байрам', dayPrefix: 'День' },
      alarmMinutes: 15,
    })
    assert.match(ramIcs, new RegExp(`DTSTART;TZID=Europe/Simferopol:${rStart}\\r\\nDTEND;TZID=Europe/Simferopol:${rEnd}\\r\\n`))
    assert.match(ramIcs, /TRIGGER:-PT15M\r\n/)
  })
})
