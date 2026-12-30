import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(__dirname, '..')
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'oraza-test-sec-'))

let urlMod
let ogHandler

before(async () => {
  const urlOut = path.join(TMP_DIR, 'urlValidation.mjs')
  await build({ entryPoints: [path.join(REPO, 'src/lib/urlValidation.ts')], bundle: true, format: 'esm', platform: 'node', outfile: urlOut })
  urlMod = await import(`file://${urlOut}`)
  ogHandler = (await import(`file://${path.join(REPO, 'api/og.js')}`)).default
})

after(() => {
  fs.rmSync(TMP_DIR, { recursive: true, force: true })
})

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

describe('urlValidation security checks', () => {
  it('accepts valid CloudTips HTTPS URLs and rejects unsafe schemes/hosts/credentials', () => {
    assert.equal(urlMod.normalizePaymentUrl('https://pay.cloudtips.ru/p/abc123'), 'https://pay.cloudtips.ru/p/abc123')
    assert.equal(urlMod.normalizePaymentUrl('http://pay.cloudtips.ru/p/abc123'), null)
    assert.equal(urlMod.normalizePaymentUrl('javascript:alert(1)'), null)
    assert.equal(urlMod.normalizePaymentUrl('https://evil.example/p/abc123'), null)
    assert.equal(urlMod.normalizePaymentUrl('https://user:pass@pay.cloudtips.ru/p/abc123'), null)
    assert.equal(urlMod.normalizePaymentUrl('https://pay.cloudtips.ru:8443/p/abc123'), null)
    assert.equal(urlMod.normalizePaymentUrl('https://pay.cloudtips.ru/'), null)
    assert.equal(urlMod.normalizePaymentUrl(`https://pay.cloudtips.ru/p/${'a'.repeat(500)}`), null)
  })

  it('validates support and proof URLs properly', () => {
    assert.ok(urlMod.normalizeSupportUrl('https://t.me/oraza_ru'))
    assert.ok(urlMod.normalizeSupportUrl('https://pay.cloudtips.ru/p/123'))
    assert.equal(urlMod.normalizeSupportUrl('https://unknown-bank.example/pay'), null)
    assert.ok(urlMod.normalizeProofUrl('https://example.org/receipt.pdf'))
    assert.equal(urlMod.normalizeProofUrl('http://example.org/receipt.pdf'), null)
  })
})

describe('OG card API and Edge Function guards', () => {
  it('serves 1200x630 PNG for type=ramadan and sets attachment header when download=1', async () => {
    const res = makeMockRes()
    await ogHandler({ url: '/api/og?type=ramadan&city=bakhchysarai&download=1' }, res)
    assert.equal(res.statusCode, 200)
    assert.equal(res.headers['content-type'], 'image/png')
    assert.match(res.headers['content-disposition'] || '', /attachment;\s*filename="oraza-ramadan-bakhchysarai\.png"/)
    const buf = res.getBody()
    assert.ok(Buffer.isBuffer(buf))
    assert.equal(buf.readUInt32BE(16), 1200)
    assert.equal(buf.readUInt32BE(20), 630)
  })

  it('ensures sensitive Edge Functions use timing-safe secret comparison and HTTP 401', () => {
    for (const rel of [
      'supabase/functions/prayer-reminders/index.ts',
      'supabase/functions/yandex-auth/index.ts',
      'supabase/functions/send-push/index.ts',
      'supabase/functions/telegram-bot/index.ts',
    ]) {
      const src = fs.readFileSync(path.join(REPO, rel), 'utf8')
      assert.match(src, /timingSafeEqualStr/, `${rel} missing timingSafeEqualStr`)
      assert.match(src, /401/, `${rel} missing 401 rejection`)
    }
  })
})
