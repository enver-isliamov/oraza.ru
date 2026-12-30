import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(__dirname, '..')
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'oraza-test-masters-v2-'))

let imgMod

before(async () => {
  const out = path.join(TMP_DIR, 'imageCompress.mjs')
  await build({
    entryPoints: [path.join(REPO, 'src/lib/imageCompress.ts')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: out,
  })
  imgMod = await import(`file://${out}`)
})

after(() => {
  fs.rmSync(TMP_DIR, { recursive: true, force: true })
})

describe('Masters 2.0 image & portfolio validators', () => {
  it('scales landscape, portrait, and already-small dimensions properly', () => {
    assert.deepEqual(imgMod.computeScaledDimensions(2560, 1280, 1280), { width: 1280, height: 640 })
    assert.deepEqual(imgMod.computeScaledDimensions(1000, 2000, 1280), { width: 640, height: 1280 })
    assert.deepEqual(imgMod.computeScaledDimensions(800, 600, 1280), { width: 800, height: 600 })
  })

  it('validates allowed image MIME types and file size bounds', () => {
    assert.deepEqual(imgMod.validatePortfolioFileMeta('image/jpeg', 1024), { ok: true })
    assert.deepEqual(imgMod.validatePortfolioFileMeta('image/png', 5 * 1024 * 1024), { ok: true })
    assert.deepEqual(imgMod.validatePortfolioFileMeta('image/webp', 10 * 1024 * 1024), { ok: true })
    assert.deepEqual(imgMod.validatePortfolioFileMeta('image/svg+xml', 1024), { ok: false, code: 'INVALID_MIME' })
    assert.deepEqual(imgMod.validatePortfolioFileMeta('application/pdf', 1024), { ok: false, code: 'INVALID_MIME' })
    assert.deepEqual(imgMod.validatePortfolioFileMeta('image/jpeg', 0), { ok: false, code: 'FILE_TOO_LARGE' })
    assert.deepEqual(imgMod.validatePortfolioFileMeta('image/jpeg', 11 * 1024 * 1024), { ok: false, code: 'FILE_TOO_LARGE' })
  })

  it('accepts only https image URLs', () => {
    assert.equal(imgMod.isSafePortfolioImageUrl('https://cdn.example.org/photo.webp'), true)
    assert.equal(imgMod.isSafePortfolioImageUrl('http://cdn.example.org/photo.webp'), false)
    assert.equal(imgMod.isSafePortfolioImageUrl('javascript:alert(1)'), false)
    assert.equal(imgMod.isSafePortfolioImageUrl('data:image/png;base64,AAAA'), false)
    assert.equal(imgMod.isSafePortfolioImageUrl(''), false)
  })
})

describe('Masters 2.0 review anti-fraud validation & Wave 5 regression checks', () => {
  it('enforces self-review ban, rating range 1..5, and comment length 5..800', () => {
    assert.deepEqual(
      imgMod.validateMasterReviewInput(5, '  Отличный мастер!  ', 'u1', 'u2'),
      { ok: true, rating: 5, comment: 'Отличный мастер!' }
    )
    assert.deepEqual(
      imgMod.validateMasterReviewInput(5, 'Самоотзыв', 'u1', 'u1'),
      { ok: false, code: 'SELF_REVIEW' }
    )
    assert.deepEqual(
      imgMod.validateMasterReviewInput(0, 'Нормальный текст', 'u1', 'u2'),
      { ok: false, code: 'INVALID_RATING' }
    )
    assert.deepEqual(
      imgMod.validateMasterReviewInput(6, 'Нормальный текст', 'u1', 'u2'),
      { ok: false, code: 'INVALID_RATING' }
    )
    assert.deepEqual(
      imgMod.validateMasterReviewInput(4, 'ок', 'u1', 'u2'),
      { ok: false, code: 'COMMENT_TOO_SHORT' }
    )
    assert.deepEqual(
      imgMod.validateMasterReviewInput(4, 'а'.repeat(801), 'u1', 'u2'),
      { ok: false, code: 'COMMENT_TOO_LONG' }
    )
  })

  it('releases claimed reminder delivery rows when user_notifications insert fails', () => {
    const fnSrc = fs.readFileSync(path.join(REPO, 'supabase/functions/prayer-reminders/index.ts'), 'utf8')
    assert.match(fnSrc, /async function releaseReminderClaim/)
    assert.match(fnSrc, /method:\s*'DELETE'/)
    assert.match(fnSrc, /prayer_reminder_deliveries/)
    assert.match(fnSrc, /await releaseReminderClaim\(supabaseUrl,\s*restHeaders,\s*row\.user_id,\s*c\.dateKey,\s*c\.eventKey\)/)
  })

  it('attaches fundraiser alert trigger to public.meetings and protects master reviews in SQL', () => {
    const sqlSrc = fs.readFileSync(
      path.join(REPO, 'supabase/migrations/20261230_wave5_masters_v2_and_fixes.sql'),
      'utf8'
    )
    assert.match(sqlSrc, /CREATE TRIGGER on_meeting_fund_staff_alert[\s\S]*ON public\.meetings/)
    assert.doesNotMatch(sqlSrc, /CREATE TRIGGER on_meeting_fund_staff_alert[\s\S]*ON public\.village_meetings/)
    assert.match(sqlSrc, /UNIQUE\s*\(master_id,\s*author_id\)/)
    assert.match(sqlSrc, /master owner cannot review own listing/)
    assert.match(sqlSrc, /oraza\.sync_master_aggregates/)
  })

  it('removes portfolio Storage object before deleting DB row and surfaces storage errors', () => {
    const hookSrc = fs.readFileSync(path.join(REPO, 'src/hooks/useMasterExtras.ts'), 'utf8')
    const fnStart = hookSrc.indexOf('export async function deleteMasterPortfolioPhoto')
    assert.ok(fnStart >= 0, 'deleteMasterPortfolioPhoto not found')
    const fnEnd = hookSrc.indexOf('\nexport ', fnStart + 1)
    const fnBody = hookSrc.slice(fnStart, fnEnd > fnStart ? fnEnd : hookSrc.length)
    const storageIdx = fnBody.indexOf('.storage')
    const dbDeleteIdx = fnBody.indexOf(".from('master_portfolio_photos')")
    assert.ok(storageIdx > 0 && dbDeleteIdx > storageIdx, 'Storage remove must happen before DB delete')
    assert.match(fnBody, /storageError/)
    assert.doesNotMatch(fnBody, /\.catch\(\(\) => undefined\)/)
  })

  it('aborts master deletion on cleanup failure and drains cleanup queue globally after delete and in admin', () => {
    const hookSrc = fs.readFileSync(path.join(REPO, 'src/hooks/useMasterExtras.ts'), 'utf8')
    const cleanupStart = hookSrc.indexOf('export async function cleanupMasterPortfolioFiles')
    assert.ok(cleanupStart >= 0, 'cleanupMasterPortfolioFiles not found')
    const cleanupEnd = hookSrc.indexOf('\nexport ', cleanupStart + 1)
    const cleanupBody = hookSrc.slice(cleanupStart, cleanupEnd > cleanupStart ? cleanupEnd : hookSrc.length)
    assert.match(cleanupBody, /Promise<\{\s*error:\s*Error \| null\s*\}>/)
    assert.match(cleanupBody, /return\s*\{\s*error:\s*new Error\(removeError\.message\)\s*\}/)
    assert.doesNotMatch(cleanupBody, /\bcatch\s*\{/)

    const drainStart = hookSrc.indexOf('export async function drainMasterPortfolioCleanupQueue')
    assert.ok(drainStart >= 0, 'drainMasterPortfolioCleanupQueue not found')
    const drainEnd = hookSrc.indexOf('\nexport ', drainStart + 1)
    const drainBody = hookSrc.slice(drainStart, drainEnd > drainStart ? drainEnd : hookSrc.length)
    assert.match(drainBody, /master_portfolio_storage_cleanup_queue/)
    assert.match(drainBody, /\.limit\(100\)/)
    assert.doesNotMatch(drainBody, /\.eq\('master_id'/)

    const mastersSrc = fs.readFileSync(path.join(REPO, 'src/hooks/useMasters.ts'), 'utf8')
    const delStart = mastersSrc.indexOf('export async function deleteMaster')
    assert.ok(delStart >= 0, 'deleteMaster not found')
    const delBody = mastersSrc.slice(delStart)
    assert.match(delBody, /const\s*\{\s*error:\s*cleanupError\s*\}\s*=\s*await cleanupMasterPortfolioFiles\(id\)/)
    assert.match(delBody, /if\s*\(cleanupError\)\s*\{\s*return\s*\{\s*error:\s*cleanupError\s*\}/)
    assert.match(delBody, /drainMasterPortfolioCleanupQueue\(\)/)

    const adminSrc = fs.readFileSync(path.join(REPO, 'src/components/AdminMastersTab.tsx'), 'utf8')
    assert.match(adminSrc, /drainMasterPortfolioCleanupQueue\(\)/)
  })

  it('keeps URL-change guard synchronized across both Wave 5 SQL migrations', () => {
    for (const rel of [
      'supabase/migrations/20261230_wave5_reminders_and_admin_alerts.sql',
      'supabase/migrations/20261230_wave5_masters_v2_and_fixes.sql',
    ]) {
      const sql = fs.readFileSync(path.join(REPO, rel), 'utf8')
      assert.match(sql, /NEW\.fund_cloudtips_url IS DISTINCT FROM OLD\.fund_cloudtips_url/, rel)
      assert.match(sql, /CREATE TRIGGER on_meeting_fund_staff_alert[\s\S]*ON public\.meetings/, rel)
    }
  })
})
