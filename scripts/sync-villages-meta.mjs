import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(__dirname, '..')
const VILLAGES_TS = path.join(REPO, 'src/data/villages.ts')
const VILLAGES_META_JS = path.join(REPO, 'api/_lib/villagesMeta.js')

export function extractVillagesMetaFromTs(repoRoot = REPO) {
  const tsPath = path.join(repoRoot, 'src/data/villages.ts')
  const source = fs.readFileSync(tsPath, 'utf8')

  const districtsMatch = source.match(/export const CRIMEA_DISTRICTS:[^=]+=\s*(\[[\s\S]*?\n\])\s*as const/)
  const villagesMatch = source.match(/export const CRIMEAN_VILLAGES:[^=]+=\s*(\[[\s\S]*?\n\])\s*as const/)

  if (!districtsMatch) {
    throw new Error('Could not find CRIMEA_DISTRICTS array in src/data/villages.ts')
  }
  if (!villagesMatch) {
    throw new Error('Could not find CRIMEAN_VILLAGES array in src/data/villages.ts')
  }

  const rawDistricts = JSON.parse(
    JSON.stringify(vm.runInNewContext(`(${districtsMatch[1]})`, Object.create(null), { timeout: 1000 }))
  )
  const rawVillages = JSON.parse(
    JSON.stringify(vm.runInNewContext(`(${villagesMatch[1]})`, Object.create(null), { timeout: 1000 }))
  )

  const districts = rawDistricts.map((d) => ({
    id: d.id,
    nameRu: d.nameRu,
    nameCrh: d.nameCrh,
  }))

  const villages = rawVillages.map((v) => ({
    id: v.id,
    districtId: v.districtId,
    historicalRu: v.historicalRu,
    historicalCrh: v.historicalCrh,
    nameRu: v.nameRu,
  }))

  return { districts, villages }
}

export function renderVillagesMetaModule({ districts, villages }) {
  return `// Generated from src/data/villages.ts for serverless OG postcard rendering.
export const CRIMEA_DISTRICTS_META = ${JSON.stringify(districts, null, 2)}

export const CRIMEAN_VILLAGES_META = ${JSON.stringify(villages, null, 2)}

const DISTRICTS_BY_ID = new Map(CRIMEA_DISTRICTS_META.map((d) => [d.id, d]))
const VILLAGES_BY_ID = new Map(CRIMEAN_VILLAGES_META.map((v) => [v.id, v]))

export function getDistrictMetaById(id) {
  return DISTRICTS_BY_ID.get(String(id ?? "").trim().toLowerCase()) || null
}

export function getVillageMetaById(id) {
  return VILLAGES_BY_ID.get(String(id ?? "").trim().toLowerCase()) || null
}
`
}

export async function checkVillagesMetaParity(repoRoot = REPO) {
  const expected = extractVillagesMetaFromTs(repoRoot)
  const metaPath = path.join(repoRoot, 'api/_lib/villagesMeta.js')
  if (!fs.existsSync(metaPath)) {
    throw new Error(`Missing ${metaPath}. Run: node scripts/sync-villages-meta.mjs --write`)
  }
  const actual = await import(`file://${metaPath}?t=${Date.now()}`)
  assert.deepStrictEqual(
    actual.CRIMEA_DISTRICTS_META,
    expected.districts,
    'CRIMEA_DISTRICTS_META is out of sync with src/data/villages.ts. Run: node scripts/sync-villages-meta.mjs --write'
  )
  assert.deepStrictEqual(
    actual.CRIMEAN_VILLAGES_META,
    expected.villages,
    'CRIMEAN_VILLAGES_META is out of sync with src/data/villages.ts. Run: node scripts/sync-villages-meta.mjs --write'
  )
  return {
    districtsCount: expected.districts.length,
    villagesCount: expected.villages.length,
  }
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isCli) {
  const modeWrite = process.argv.includes('--write')
  const modeCheck = process.argv.includes('--check') || !modeWrite

  if (modeWrite) {
    const meta = extractVillagesMetaFromTs(REPO)
    const content = renderVillagesMetaModule(meta)
    fs.writeFileSync(VILLAGES_META_JS, content, 'utf8')
    console.log(
      `Synced ${path.relative(REPO, VILLAGES_META_JS)} from ${path.relative(REPO, VILLAGES_TS)} (${meta.districts.length} districts, ${meta.villages.length} villages)`
    )
  } else if (modeCheck) {
    const { districtsCount, villagesCount } = await checkVillagesMetaParity(REPO)
    console.log(`villagesMeta parity OK (${districtsCount} districts, ${villagesCount} villages)`)
  }
}
