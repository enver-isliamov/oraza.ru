import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import { checkVillagesMetaParity } from './sync-villages-meta.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(__dirname, '..')

function makeMockRes() {
  const headers = {}
  let statusCode = 200
  let body = null
  return {
    get statusCode() { return statusCode },
    set statusCode(v) { statusCode = v },
    headers,
    setHeader(k, v) { headers[k.toLowerCase()] = v },
    end(chunk) { body = chunk },
    getBody() { return body },
  }
}

function assertPng(buf, label) {
  assert.ok(Buffer.isBuffer(buf), `${label}: not a Buffer`)
  assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], `${label}: bad PNG signature`)
  assert.equal(buf.readUInt32BE(16), 1200, `${label}: expected width 1200`)
  assert.equal(buf.readUInt32BE(20), 630, `${label}: expected height 630`)
}

function flattenKeys(obj, prefix = '', out = new Set()) {
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) flattenKeys(v, next, out)
    else out.add(next)
  }
  return out
}

function hasI18nKey(keySet, key) {
  return keySet.has(key) || keySet.has(`${key}_one`) || keySet.has(`${key}_other`)
}

function walkFiles(dir, predicate, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkFiles(full, predicate, out)
    else if (predicate(full, entry.name)) out.push(full)
  }
  return out
}

export function assertNoHostRedirectLoop(vercel) {
  const redirects = Array.isArray(vercel.redirects) ? vercel.redirects : []
  const hostRe = /^(https?:\/\/)?(www\.)?oraza\.ru(\/|$|\?|:)/i
  for (const rule of redirects) {
    const dest = String(rule?.destination || '')
    const src = String(rule?.source || '')
    const hasHosts = (Array.isArray(rule?.has) ? rule.has : [])
      .filter((h) => h && h.type === 'host')
      .map((h) => String(h.value || ''))
    const involvesOrazaHost =
      hasHosts.some((v) => /(?:^|\.|\\\.)(?:www\\?\.)?oraza\\?\.ru$/i.test(v)) ||
      hostRe.test(src)
    if (involvesOrazaHost && hostRe.test(dest)) {
      throw new Error(
        `Forbidden host redirect between www.oraza.ru and oraza.ru in vercel.json (${src} -> ${dest}). Manage canonical domain redirects exclusively in Vercel Project Domains.`
      )
    }
  }
}

// 1. vercel.json validation
console.log('[1/10] Validating vercel.json (redirect loop, bot rewrites, SPA catch-all)...')
const vercel = JSON.parse(fs.readFileSync(path.join(REPO, 'vercel.json'), 'utf8'))
assertNoHostRedirectLoop(vercel)
const bots = [
  'TelegramBot (like TwitterBot)',
  'WhatsApp/2.23',
  'vkShare; (http://vk.com)',
  'facebookexternalhit/1.1',
  'Mozilla/5.0 (compatible; Googlebot/2.1)',
  'Mozilla/5.0 (compatible; YandexBot/3.0)',
  'Discordbot/2.0',
  'Viber/18.0',
  'Twitterbot/1.0',
]
const humans = [
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1',
  'Mozilla/5.0 (Linux; Android 14) Chrome/131.0.0.0 Mobile Safari/537.36',
  'Mozilla/5.0 Firefox/133.0',
]
const botRewrites = (vercel.rewrites || []).filter((rw) => Array.isArray(rw.has) && rw.has.length > 0)
assert.ok(botRewrites.length >= 5, `Expected >= 5 bot rewrites, got ${botRewrites.length}`)
for (const rw of botRewrites) {
  const re = new RegExp(`^${rw.has[0].value}$`)
  for (const ua of bots) assert.equal(re.test(ua), true, `Bot UA missed: ${ua}`)
  for (const ua of humans) assert.equal(re.test(ua), false, `Human UA matched: ${ua}`)
}
const spaFallback = (vercel.rewrites || []).find((rw) => rw.destination === '/index.html')
assert.ok(spaFallback, 'Missing SPA fallback rewrite to /index.html')
assert.match(spaFallback.source, /api\//, 'SPA fallback must exclude /api/')
assert.match(spaFallback.source, /assets\//, 'SPA fallback must exclude /assets/')

// 2. /api/og PNG generation (all 7 modes)
console.log('[2/10] Verifying /api/og PNG generation (7 modes)...')
const { renderOgCardPng } = await import(`file://${path.join(REPO, 'api/_lib/ogRenderer.js')}`)
const ogHandler = (await import(`file://${path.join(REPO, 'api/og.js')}`)).default
const rDefault = makeMockRes()
await ogHandler({ url: '/api/og?type=default&section=home' }, rDefault)
assert.equal(rDefault.statusCode, 200)
assertPng(rDefault.getBody(), 'og-default')
const rCity = makeMockRes()
await ogHandler({ url: '/api/og?type=city&city=bakhchysarai' }, rCity)
assert.equal(rCity.statusCode, 200)
assertPng(rCity.getBody(), 'og-city')
const rRamadan = makeMockRes()
await ogHandler({ url: '/api/og?type=ramadan&city=bakhchysarai' }, rRamadan)
assert.equal(rRamadan.statusCode, 200)
assertPng(rRamadan.getBody(), 'og-ramadan')
const rVillage = makeMockRes()
await ogHandler({ url: '/api/og?type=village&id=uskut&download=1' }, rVillage)
assert.equal(rVillage.statusCode, 200)
assertPng(rVillage.getBody(), 'og-village')
assert.match(String(rVillage.headers['content-disposition'] || ''), /attachment; filename="oraza-village-uskut\.png"/)
assertPng(renderOgCardPng({ type: 'meeting', title: 'Ускут — Üsküt', subtitle: '14 января 2027', fundGoal: 100000, fundCurrent: 50000, fundVerified: true }), 'og-meeting')
assertPng(renderOgCardPng({ type: 'yardym', urgent: true, categoryLabel: 'Донорство', title: 'Срочно нужна кровь', description: 'Тест', district: 'Симферополь', responsesCount: 3 }), 'og-yardym')
assertPng(renderOgCardPng({ type: 'master', categoryLabel: 'Кейтеринг', title: 'Халяль-кейтеринг Берекет', description: 'Плов и самса на свадьбу', city: 'Симферополь', priceHint: 'от 5 000 ₽', isVerified: true, halalVerified: true, isFounder: true, ratingAvg: 4.9, reviewsCount: 12, photosCount: 4 }), 'og-master')

// 3. /api/meta security (UUID, XSS, PII)
console.log('[3/10] Verifying /api/meta security (UUID, XSS, PII)...')
const metaHandler = (await import(`file://${path.join(REPO, 'api/meta.js')}`)).default
const rBad = makeMockRes()
await metaHandler({ url: '/api/meta?type=meeting&id=not-a-uuid' }, rBad)
assert.equal(rBad.statusCode, 200)
assert.match(String(rBad.getBody()), /section=village-meetings/)
const rBadMaster = makeMockRes()
await metaHandler({ url: '/api/meta?type=master&id=not-a-uuid' }, rBadMaster)
assert.equal(rBadMaster.statusCode, 200)
assert.match(String(rBadMaster.getBody()), /section=masters/)

const origFetch = globalThis.fetch
const origUrl = process.env.VITE_SUPABASE_URL
const origKey = process.env.VITE_SUPABASE_ANON_KEY
process.env.VITE_SUPABASE_URL = 'https://example.supabase.co'
process.env.VITE_SUPABASE_ANON_KEY = 'dummy-key'
globalThis.fetch = async (url) => ({
  ok: true,
  json: async () => String(url).includes('community_masters')
    ? ([{
        id: '22222222-2222-4222-8222-222222222222',
        title: 'Мастер <script>alert(1)</script>',
        category: 'catering',
        city: 'Бахчисарай',
        description: 'Описание </script><img src=x onerror=alert(1)>',
        is_verified: true,
        halal_verified: true,
        rating_avg: 4.8,
        reviews_count: 5,
        photos_count: 3,
        contact_phone: '+79781112233',
        telegram_handle: '@secret_master',
      }])
    : ([{
        id: '11111111-1111-4111-8111-111111111111',
        village: 'Ускут <script>alert(1)</script>',
        meeting_date: '2027-01-14',
        description: 'Тест </script><img src=x onerror=alert(1)>',
        organizer_phone: '+79780000000',
        organizer_email: 'secret@example.com',
      }]),
})
try {
  const rXss = makeMockRes()
  await metaHandler({ url: '/api/meta?type=meeting&id=11111111-1111-4111-8111-111111111111' }, rXss)
  const html = String(rXss.getBody())
  assert.equal(html.includes('<script>alert(1)'), false)
  assert.equal(html.includes('</script><img'), false)
  assert.equal(html.includes('+79780000000'), false)
  assert.equal(html.includes('secret@example.com'), false)

  const rMaster = makeMockRes()
  await metaHandler({ url: '/api/meta?type=master&id=22222222-2222-4222-8222-222222222222' }, rMaster)
  const mHtml = String(rMaster.getBody())
  assert.equal(mHtml.includes('<script>alert(1)'), false)
  assert.equal(mHtml.includes('</script><img'), false)
  assert.equal(mHtml.includes('+79781112233'), false)
  assert.equal(mHtml.includes('@secret_master'), false)
  assert.match(mHtml, /LocalBusiness/)
} finally {
  globalThis.fetch = origFetch
  if (origUrl === undefined) delete process.env.VITE_SUPABASE_URL
  else process.env.VITE_SUPABASE_URL = origUrl
  if (origKey === undefined) delete process.env.VITE_SUPABASE_ANON_KEY
  else process.env.VITE_SUPABASE_ANON_KEY = origKey
}

// 4. villagesMeta.js parity
console.log('[4/10] Checking api/_lib/villagesMeta.js parity with src/data/villages.ts...')
const { districtsCount, villagesCount } = await checkVillagesMetaParity(REPO)
console.log(`       OK (${districtsCount} districts, ${villagesCount} villages)`)

// 5. src/i18n.ts Cyrillic leak + used static key parity
console.log('[5/10] Checking src/i18n.ts (crh-Latn Cyrillic leak & used key parity)...')
const i18nSrc = fs.readFileSync(path.join(REPO, 'src/i18n.ts'), 'utf8')
const crhDeclIdx = i18nSrc.indexOf('const crhLatnTranslation')
const crhStart = crhDeclIdx !== -1 ? crhDeclIdx : i18nSrc.indexOf("'crh-Latn'")
const crhPart = i18nSrc.slice(crhStart)
const allowedKeys = new Set(['lang_ru', 'lang_crh_cyrl', 'thanks_ru'])
const badCyr = []
for (const line of crhPart.split('\n')) {
  const m = /^\s*"([^"]+)":\s*"([^"]*[А-Яа-яЁё][^"]*)"/.exec(line)
  if (m && !allowedKeys.has(m[1])) badCyr.push(`${m[1]}: ${m[2]}`)
}
assert.deepEqual(badCyr, [], `Unexpected Cyrillic in crh-Latn: ${badCyr.join('; ')}`)

const ruMatch = i18nSrc.match(/const ruTranslation = (\{[\s\S]*?\n\});/)
const crhMatch = i18nSrc.match(/const crhLatnTranslation = (\{[\s\S]*?\n\});/)
assert.ok(ruMatch && crhMatch, 'Could not parse ruTranslation or crhLatnTranslation in src/i18n.ts')
const ruKeys = flattenKeys(vm.runInNewContext(`(${ruMatch[1]})`, Object.create(null), { timeout: 1000 }))
const crhKeys = flattenKeys(vm.runInNewContext(`(${crhMatch[1]})`, Object.create(null), { timeout: 1000 }))
const srcFiles = walkFiles(path.join(REPO, 'src'), (_full, name) => /\.(ts|tsx)$/.test(name))
const usedKeys = new Set()
for (const f of srcFiles) {
  if (path.basename(f) === 'i18n.ts') continue
  const text = fs.readFileSync(f, 'utf8')
  for (const m of text.matchAll(/\bt\(\s*['"]([a-z0-9_]+\.[a-z0-9_.-]+)['"]/g)) usedKeys.add(m[1])
  for (const m of text.matchAll(/i18nKey=['"]([a-z0-9_]+\.[a-z0-9_.-]+)['"]/g)) usedKeys.add(m[1])
}
const missingRu = [...usedKeys].filter((k) => !hasI18nKey(ruKeys, k))
const missingCrh = [...usedKeys].filter((k) => !hasI18nKey(crhKeys, k))
assert.deepEqual(missingRu, [], `Missing i18n keys in ruTranslation: ${missingRu.join(', ')}`)
assert.deepEqual(missingCrh, [], `Missing i18n keys in crhLatnTranslation: ${missingCrh.join(', ')}`)

// 6. src/ hygiene: native alert() + bad toCrhScript() args
console.log('[6/10] Checking src/ hygiene (no alert(), valid toCrhScript script args)...')
const alertHits = []
const badCrhScriptHits = []
for (const f of srcFiles) {
  const content = fs.readFileSync(f, 'utf8')
  if (/(^|[^a-zA-Z0-9_.])alert\s*\(/m.test(content) || /\bwindow\.alert\s*\(/.test(content)) {
    alertHits.push(path.relative(REPO, f))
  }
  if (/toCrhScript\([^)]*['"]crh-(?:Latn|Cyrl)['"]/.test(content)) {
    badCrhScriptHits.push(path.relative(REPO, f))
  }
}
assert.deepEqual(alertHits, [], `Found native alert() calls in: ${alertHits.join(', ')}`)
assert.deepEqual(badCrhScriptHits, [], `Found invalid toCrhScript(..., 'crh-Latn'|'crh-Cyrl') in: ${badCrhScriptHits.join(', ')}`)

// 7. SQL migrations sanity (even $$ count + strict REVOKE on new migrations)
console.log('[7/10] Checking supabase/migrations/*.sql ($$ balance & REVOKE anon)...')
const migDir = path.join(REPO, 'supabase/migrations')
const sqlFiles = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort()
const oddDollar = []
const weakRevoke = []
for (const f of sqlFiles) {
  const txt = fs.readFileSync(path.join(migDir, f), 'utf8')
  const noComments = txt.replace(/--[^\n]*/g, '')
  const ddCount = (noComments.match(/\$\$/g) || []).length
  if (ddCount % 2 !== 0) oddDollar.push(`${f} ($$=${ddCount})`)
  if (f > '20261231_bugfix_rituals_and_audit.sql') {
    for (const m of noComments.matchAll(/REVOKE\s+ALL\s+ON\s+[^;]+?\s+FROM\s+PUBLIC\s*;/gi)) {
      weakRevoke.push(`${f}: ${m[0].trim()}`)
    }
  }
}
assert.deepEqual(oddDollar, [], `Unbalanced $$ delimiters in SQL migrations: ${oddDollar.join(', ')}`)
assert.deepEqual(weakRevoke, [], `REVOKE ... FROM PUBLIC without explicit anon in new migrations: ${weakRevoke.join('; ')}`)

// 8. Privacy hygiene scan (build patterns dynamically to avoid self-matching)
console.log('[8/10] Running privacy hygiene scan...')
const privateRe = new RegExp('PRI' + 'V-[0-9]+|' + 'orazaru' + '\\.vercel\\.app', 'i')
const supaUrlRe = new RegExp('https://[a-z0-9]{20}' + '\\.supabase\\.co', 'i')
const legacySupaUrlAllowlist = new Set(['supabase/migrations/20260330_push_trigger.sql'])
const leakHits = []
const supaHits = []
const checkDirs = ['src', 'api', 'docs', 'scripts', 'supabase', 'twa', 'public', 'tests']
for (const rel of checkDirs) {
  const files = walkFiles(
    path.join(REPO, rel),
    (_full, name) => !/\.(png|jpg|jpeg|webp|woff2?|ico|svg)$/.test(name)
  )
  for (const f of files) {
    const relPath = path.relative(REPO, f).replace(/\\/g, '/')
    const text = fs.readFileSync(f, 'utf8')
    if (privateRe.test(text)) leakHits.push(relPath)
    if (supaUrlRe.test(text) && !legacySupaUrlAllowlist.has(relPath)) supaHits.push(relPath)
  }
}
assert.deepEqual(leakHits, [], `Private marker leaked into public repo files: ${leakHits.join(', ')}`)
assert.deepEqual(supaHits, [], `Hardcoded Supabase project URL found in: ${supaHits.join(', ')}`)

// 9. TWA config check
console.log('[9/10] Validating TWA manifest and assetlinks.json...')
const twaManifest = JSON.parse(fs.readFileSync(path.join(REPO, 'twa/twa-manifest.json'), 'utf8'))
assert.equal(twaManifest.packageId, 'ru.oraza.app')
assert.equal(twaManifest.host, 'oraza.ru')
const assetlinks = JSON.parse(fs.readFileSync(path.join(REPO, 'public/.well-known/assetlinks.json'), 'utf8'))
assert.equal(assetlinks[0].target.package_name, 'ru.oraza.app')

// 10. Unit tests (all tests if esbuild is installed, pure-Node subset otherwise)
const hasEsbuild = fs.existsSync(path.join(REPO, 'node_modules/esbuild'))
const allTests = fs.readdirSync(path.join(REPO, 'tests'))
  .filter((f) => f.endsWith('.test.mjs'))
  .sort()
  .map((f) => path.join(REPO, 'tests', f))

if (hasEsbuild) {
  console.log(`[10/10] Running full unit test suite (${allTests.length} files)...`)
  execFileSync('node', ['--test', ...allTests], { cwd: REPO, stdio: 'inherit' })
} else {
  const pureNodeTests = allTests.filter((f) => !/\besbuild\b/.test(fs.readFileSync(f, 'utf8')))
  console.log(`[10/10] esbuild not installed — running pure-Node tests (${pureNodeTests.length}/${allTests.length} files; esbuild tests run in CI)...`)
  if (pureNodeTests.length > 0) {
    execFileSync('node', ['--test', ...pureNodeTests], { cwd: REPO, stdio: 'inherit' })
  }
}

console.log('ORAZA_FAST_CHECK_PASSED')
