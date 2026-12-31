import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(__dirname, '..')
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'oraza-test-crh-'))

let translit
let villages

before(async () => {
  const trOut = path.join(TMP_DIR, 'crhTranslit.mjs')
  const vilOut = path.join(TMP_DIR, 'villages.mjs')
  await build({ entryPoints: [path.join(REPO, 'src/lib/crhTranslit.ts')], bundle: true, format: 'esm', platform: 'node', outfile: trOut })
  await build({ entryPoints: [path.join(REPO, 'src/data/villages.ts')], bundle: true, format: 'esm', platform: 'node', outfile: vilOut })
  translit = await import(`file://${trOut}`)
  villages = await import(`file://${vilOut}`)
})

after(() => {
  fs.rmSync(TMP_DIR, { recursive: true, force: true })
})

describe('Crimean Tatar transliteration', () => {
  it('preserves interpolations, tags, URLs, emails, handles, and Arabic text', () => {
    const sample = 'Köyler: {{count}} <terms>Qullanuv</terms> https://oraza.ru support@oraza.ru @oraza_ru بسم الله'
    const cyrl = translit.toCrhScript(sample, 'cyrl')
    assert.ok(cyrl.includes('{{count}}'))
    assert.ok(cyrl.includes('<terms>'))
    assert.ok(cyrl.includes('</terms>'))
    assert.ok(cyrl.includes('https://oraza.ru'))
    assert.ok(cyrl.includes('support@oraza.ru'))
    assert.ok(cyrl.includes('@oraza_ru'))
    assert.ok(cyrl.includes('بسم الله'))
    assert.ok(!cyrl.includes('\u0307'), 'Unexpected combining dot above U+0307')
  })

  it('preserves protected technical tokens in transliteration', () => {
    const sample = 'Скачайте https://oraza.ru/path и файл.ics (PDF, A4, QMDİ, 152-ФЗ, 2 МБ)'
    const latn = translit.toCrhScript(sample, 'latn')
    assert.ok(latn.includes('https://oraza.ru/path'), `URL corrupted: ${latn}`)
    assert.ok(latn.includes('.ics'), `.ics corrupted: ${latn}`)
    assert.ok(latn.includes('PDF'), `PDF corrupted: ${latn}`)
    assert.ok(latn.includes('A4'), `A4 corrupted: ${latn}`)
    assert.ok(latn.includes('QMDİ'), `QMDİ corrupted: ${latn}`)
    assert.ok(latn.includes('152-ФЗ'), `152-ФЗ corrupted: ${latn}`)
    assert.ok(latn.includes('МБ'), `МБ corrupted: ${latn}`)
  })

  it('normalizes language codes cleanly', () => {
    assert.equal(translit.normalizeAppLanguage('crh'), 'crh-Latn')
    assert.equal(translit.normalizeAppLanguage('crh-Cyrl'), 'crh-Cyrl')
    assert.equal(translit.normalizeAppLanguage('ru-RU'), 'ru')
  })
})

describe('Crimean villages dataset integrity', () => {
  it('contains 20+ districts and 300+ unique valid villages with zero Cyrillic in Latin fields', () => {
    assert.ok(villages.CRIMEA_DISTRICTS.length >= 20, `Expected >=20 districts, got ${villages.CRIMEA_DISTRICTS.length}`)
    assert.ok(villages.CRIMEAN_VILLAGES.length >= 300, `Expected >=300 villages, got ${villages.CRIMEAN_VILLAGES.length}`)

    const districtIds = new Set()
    for (const d of villages.CRIMEA_DISTRICTS) {
      assert.equal(districtIds.has(d.id), false, `Duplicate district id: ${d.id}`)
      districtIds.add(d.id)
      assert.equal(/[А-Яа-яЁё]/.test(d.nameCrh), false, `Cyrillic in district nameCrh ${d.id}: ${d.nameCrh}`)
    }

    const villageIds = new Set()
    const districtNamePairs = new Set()
    for (const v of villages.CRIMEAN_VILLAGES) {
      assert.match(v.id, /^[a-z0-9-]+$/, `Invalid village id: ${v.id}`)
      assert.equal(villageIds.has(v.id), false, `Duplicate village id: ${v.id}`)
      villageIds.add(v.id)
      assert.ok(districtIds.has(v.districtId), `Unknown districtId ${v.districtId} on ${v.id}`)
      const pairKey = `${v.districtId}::${villages.normalizeSearchText(v.nameRu)}`
      assert.equal(districtNamePairs.has(pairKey), false, `Duplicate village nameRu in district: ${pairKey} (${v.id})`)
      districtNamePairs.add(pairKey)
      assert.ok(v.lat >= 44.35 && v.lat <= 46.20, `Invalid lat for ${v.id}: ${v.lat}`)
      assert.ok(v.lng >= 32.45 && v.lng <= 36.68, `Invalid lng for ${v.id}: ${v.lng}`)
      assert.equal(/[А-Яа-яЁё]/.test(v.historicalCrh), false, `Cyrillic in historicalCrh ${v.id}: ${v.historicalCrh}`)
    }

    // Ensure key historical village IDs from PUB-14 remain intact
    for (const requiredId of ['aziz', 'kokkoz', 'mamut-sultan', 'karasubazar', 'uskut', 'kezlev', 'saky-village', 'ak-sheyh', 'ak-mecet', 'dzhurci', 'perekop', 'kerch']) {
      assert.ok(villageIds.has(requiredId), `Missing preserved village id: ${requiredId}`)
    }
  })

  it('matches hyphenated and prefixed village text cleanly', () => {
    const sample = villages.matchVillageByText('посёлок Соколиное')
    assert.ok(sample && sample.id === 'kokkoz', `Expected kokkoz, got ${sample?.id}`)
    const uskut = villages.matchVillageByText('Ускут (Приветное)')
    assert.ok(uskut && uskut.id === 'uskut', `Expected uskut, got ${uskut?.id}`)
    const koyAran = villages.matchVillageByText('Кой-Аран')
    const koyAsan = villages.matchVillageByText('Кой-Асан')
    assert.ok(koyAran && koyAsan && koyAran.id !== koyAsan.id, 'Expected distinct matches for Кой-Аран and Кой-Асан')
  })

  it('ships valid Crimea district polygons and peninsula outline', async () => {
    const geomOut = path.join(TMP_DIR, 'crimeaMapGeometry.mjs')
    await build({
      entryPoints: [path.join(REPO, 'src/data/crimeaMapGeometry.ts')],
      bundle: true,
      format: 'esm',
      platform: 'node',
      outfile: geomOut,
    })
    const geom = await import(`file://${geomOut}`)
    assert.equal(geom.CRIMEA_PENINSULA_RINGS.length, 1, 'Expected 1 peninsula ring')
    assert.ok(geom.CRIMEA_PENINSULA_RINGS[0].length >= 100, 'Expected detailed peninsula ring')
    for (const d of villages.CRIMEA_DISTRICTS) {
      const poly = geom.CRIMEA_DISTRICT_POLYGONS[d.id]
      assert.ok(poly && Array.isArray(poly.rings) && poly.rings.length > 0, `Missing polygon for district ${d.id}`)
      for (const ring of poly.rings) {
        assert.ok(Array.isArray(ring) && ring.length >= 4, `Degenerate ring for ${d.id}`)
      }
      assert.ok(poly.bbox.minLat < poly.bbox.maxLat && poly.bbox.minLng < poly.bbox.maxLng, `Invalid bbox for ${d.id}`)
    }
  })
})
