import assert from 'node:assert/strict'
import { execFileSync, execSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { checkVillagesMetaParity } from './sync-villages-meta.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(__dirname, '..')
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'oraza-verify-'))

let currentStep = 'init'
let emittedError = false

function emitCiError(step, detail) {
  if (process.env.GITHUB_ACTIONS !== 'true' || emittedError) return
  emittedError = true
  const safe = String(detail || 'Unknown failure')
    .slice(-2000)
    .replace(/%/g, '%25')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A')
  console.error(`::error title=verify-release (${step})::${safe}`)
}

function runStepCommand(cmd) {
  try {
    const out = execSync(cmd, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    if (out) process.stdout.write(out)
  } catch (err) {
    const stdout = err?.stdout ? String(err.stdout) : ''
    const stderr = err?.stderr ? String(err.stderr) : ''
    if (stdout) process.stdout.write(stdout)
    if (stderr) process.stderr.write(stderr)
    const tail = `${stdout}\n${stderr}`.trim().split('\n').slice(-40).join('\n')
    emitCiError(currentStep, tail || (err instanceof Error ? err.message : String(err)))
    throw err
  }
}

try {
  // 1. Typecheck Service Worker + production build + SEO prerender
  currentStep = '1/10'
  console.log('[1/10] Typechecking SW and running npm run build...')
  runStepCommand('npx tsc -p tsconfig.sw.json --noEmit && npm run build')

  // 2. Verify api/_lib/prayerCalc.js parity with src/lib/prayerEngine.ts (12 cities x 5 dates)
  currentStep = '2/10'
  console.log('[2/10] Checking prayerCalc.js parity with prayerEngine.ts...')
  const peBundle = path.join(TMP_DIR, 'prayer_engine.mjs')
  const citiesBundle = path.join(TMP_DIR, 'cities.mjs')
  await build({
    entryPoints: [path.join(REPO, 'src/lib/prayerEngine.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: peBundle,
  })
  await build({
    entryPoints: [path.join(REPO, 'src/data/cities.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: citiesBundle,
  })
  const tsEngine = await import(`file://${peBundle}`)
  const tsCities = await import(`file://${citiesBundle}`)
  const apiPrayer = await import(`file://${path.join(REPO, 'api/_lib/prayerCalc.js')}`)
  assert.equal(apiPrayer.CRIMEAN_CITIES.length, tsCities.CRIMEAN_CITIES.length)
  for (const city of tsCities.CRIMEAN_CITIES) {
    const apiCity = apiPrayer.getCityById(city.id)
    assert.ok(apiCity, `Missing city ${city.id}`)
    const resolved = tsCities.resolveCity({ type: 'preset', cityId: city.id })
    for (const d of ['2026-12-28', '2027-02-08', '2027-03-21', '2027-06-21', '2027-09-23']) {
      const a = tsEngine.calculatePrayerTimes(d, resolved)
      const b = apiPrayer.calculateCityPrayerTimes(d, apiCity)
      for (const k of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']) {
        assert.equal(b[k], a[k], `Mismatch ${city.id} ${d} ${k}: api=${b[k]} ts=${a[k]}`)
      }
    }
  }

  // 3. Verify villagesMeta.js parity and /api/og valid 1200x630 PNG across all modes
  currentStep = '3/10'
  console.log('[3/10] Verifying villagesMeta.js parity and /api/og PNG generation...')
  await checkVillagesMetaParity(REPO)
  const { renderOgCardPng } = await import(`file://${path.join(REPO, 'api/_lib/ogRenderer.js')}`)
  const ogHandler = (await import(`file://${path.join(REPO, 'api/og.js')}`)).default
  const makeMockRes = () => {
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
  const assertPng = (buf, label) => {
    assert.ok(Buffer.isBuffer(buf), `${label}: not a Buffer`)
    assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], `${label}: bad PNG sig`)
    assert.equal(buf.readUInt32BE(16), 1200, `${label}: bad width`)
    assert.equal(buf.readUInt32BE(20), 630, `${label}: bad height`)
  }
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

  // 4. Verify /api/meta UUID guard, XSS escaping, and PII exclusion
  currentStep = '4/10'
  console.log('[4/10] Verifying /api/meta security (UUID, XSS, PII)...')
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

  // 5. Validate vercel.json has no www/apex redirect loop and valid anchored bot regexes
  currentStep = '5/10'
  console.log('[5/10] Validating vercel.json (redirect loop & bot regexes)...')
  const vercel = JSON.parse(fs.readFileSync(path.join(REPO, 'vercel.json'), 'utf8'))
  const destHostRe = /^(https?:\/\/)?(www\.)?oraza\.ru(\/|$|\?|:)/i
  for (const rule of Array.isArray(vercel.redirects) ? vercel.redirects : []) {
    const hasHosts = (Array.isArray(rule?.has) ? rule.has : [])
      .filter((h) => h && h.type === 'host')
      .map((h) => String(h.value || ''))
    const involvesOraza = hasHosts.some((v) => /(?:^|\.|\\\.)(?:www\\?\.)?oraza\\?\.ru$/i.test(v)) || destHostRe.test(String(rule?.source || ''))
    assert.equal(
      involvesOraza && destHostRe.test(String(rule?.destination || '')),
      false,
      `Forbidden www/apex host redirect in vercel.json: ${JSON.stringify(rule)}`
    )
  }
  const bots = ['TelegramBot (like TwitterBot)', 'WhatsApp/2.23', 'vkShare; (http://vk.com)', 'facebookexternalhit/1.1', 'Mozilla/5.0 (compatible; Googlebot/2.1)', 'Mozilla/5.0 (compatible; YandexBot/3.0)', 'Discordbot/2.0', 'Viber/18.0', 'Twitterbot/1.0']
  const humans = ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1', 'Mozilla/5.0 (Linux; Android 14) Chrome/131.0.0.0 Mobile Safari/537.36', 'Mozilla/5.0 Firefox/133.0']
  const botRewrites = vercel.rewrites.filter((rw) => Array.isArray(rw.has) && rw.has.length > 0)
  assert.ok(botRewrites.length >= 5, `Expected >= 5 bot rewrites, got ${botRewrites.length}`)
  for (const rw of botRewrites) {
    const re = new RegExp(`^${rw.has[0].value}$`)
    for (const ua of bots) assert.equal(re.test(ua), true, `Bot UA missed: ${ua}`)
    for (const ua of humans) assert.equal(re.test(ua), false, `Human UA matched: ${ua}`)
  }

  // 6. Validate TWA manifest, assetlinks.json, and updater script
  currentStep = '6/10'
  console.log('[6/10] Validating TWA config and assetlinks updater...')
  const twaManifest = JSON.parse(fs.readFileSync(path.join(REPO, 'twa/twa-manifest.json'), 'utf8'))
  assert.equal(twaManifest.packageId, 'ru.oraza.app')
  const assetlinks = JSON.parse(fs.readFileSync(path.join(REPO, 'public/.well-known/assetlinks.json'), 'utf8'))
  assert.equal(assetlinks[0].target.package_name, 'ru.oraza.app')
  const tmpAsset = path.join(TMP_DIR, 'assetlinks.json')
  const sampleFp = 'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99'
  execFileSync('node', [path.join(REPO, 'twa/scripts/update-assetlinks.mjs'), '--out', tmpAsset, sampleFp])
  assert.deepEqual(JSON.parse(fs.readFileSync(tmpAsset, 'utf8'))[0].target.sha256_cert_fingerprints, [sampleFp])

  // 7. Verify sitemap.xml URLs match prerendered dist/**/index.html files
  currentStep = '7/10'
  console.log('[7/10] Verifying sitemap.xml and prerendered dist HTML pages...')
  const sitemap = fs.readFileSync(path.join(REPO, 'public/sitemap.xml'), 'utf8')
  const locs = [...sitemap.matchAll(/<loc>https:\/\/oraza\.ru([^<]*)<\/loc>/g)].map((m) => m[1] || '/')
  assert.ok(locs.length >= 22, `Expected >= 22 sitemap URLs, got ${locs.length}`)
  for (const loc of locs) {
    const file = loc === '/' ? path.join(REPO, 'dist/index.html') : path.join(REPO, 'dist', loc.replace(/^\/+/, ''), 'index.html')
    assert.ok(fs.existsSync(file), `Missing prerendered file for ${loc}: ${file}`)
  }

  // 8. Check i18n crh-Latn for unexpected Cyrillic + zero native alert() in src/
  currentStep = '8/10'
  console.log('[8/10] Checking i18n crh-Latn and scanning for native alert()...')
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

  const srcFiles = []
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (/\.(ts|tsx)$/.test(entry.name)) srcFiles.push(full)
    }
  }
  walk(path.join(REPO, 'src'))
  const alertHits = []
  for (const f of srcFiles) {
    const content = fs.readFileSync(f, 'utf8')
    if (/(^|[^a-zA-Z0-9_.])alert\s*\(/m.test(content) || /\bwindow\.alert\s*\(/.test(content)) {
      alertHits.push(path.relative(REPO, f))
    }
  }
  assert.deepEqual(alertHits, [], `Found native alert() calls in: ${alertHits.join(', ')}`)

  // 9. Privacy scan over repo files (skip .png, node_modules, dist, .git)
  currentStep = '9/10'
  console.log('[9/10] Running privacy hygiene scan...')
  const privateRe = /PRIV-[0-9]+|orazaru\.vercel\.app/i
  const leakHits = []
  const checkDirs = ['src', 'api', 'docs', 'scripts', 'supabase', 'twa', 'public']
  for (const rel of checkDirs) {
    const abs = path.join(REPO, rel)
    if (!fs.existsSync(abs)) continue
    const walkCheck = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name)
        if (entry.isDirectory()) walkCheck(full)
        else if (!/\.(png|jpg|jpeg|webp|woff2?|ico|svg)$/.test(entry.name)) {
          const text = fs.readFileSync(full, 'utf8')
          if (privateRe.test(text)) leakHits.push(path.relative(REPO, full))
        }
      }
    }
    walkCheck(abs)
  }
  assert.deepEqual(leakHits, [], `Private marker leaked into public repo files: ${leakHits.join(', ')}`)

  // 10. Run unit test suite (node --test)
  currentStep = '10/10'
  console.log('[10/10] Running unit test suite (npm test)...')
  runStepCommand('npm test')

  console.log(`ALL_VERIFY_CHECKS_PASSED (${locs.length} SEO pages)`)
} catch (err) {
  emitCiError(currentStep, err instanceof Error ? err.stack || err.message : String(err))
  throw err
} finally {
  fs.rmSync(TMP_DIR, { recursive: true, force: true })
}
