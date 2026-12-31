import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(__dirname, '..')
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'oraza-test-pub25-28-'))

let urlValidation
let qrCode
let villages
let villagesMeta
let ogHandler

before(async () => {
  const urlOut = path.join(TMP_DIR, 'urlValidation.mjs')
  const qrOut = path.join(TMP_DIR, 'qrCode.mjs')
  const vilOut = path.join(TMP_DIR, 'villages.mjs')
  await build({ entryPoints: [path.join(REPO, 'src/lib/urlValidation.ts')], bundle: true, format: 'esm', platform: 'node', outfile: urlOut })
  await build({ entryPoints: [path.join(REPO, 'src/lib/qrCode.ts')], bundle: true, format: 'esm', platform: 'node', outfile: qrOut })
  await build({ entryPoints: [path.join(REPO, 'src/data/villages.ts')], bundle: true, format: 'esm', platform: 'node', outfile: vilOut })
  urlValidation = await import(`file://${urlOut}`)
  qrCode = await import(`file://${qrOut}`)
  villages = await import(`file://${vilOut}`)
  villagesMeta = await import(`file://${path.join(REPO, 'api/_lib/villagesMeta.js')}`)
  ogHandler = (await import(`file://${path.join(REPO, 'api/og.js')}`)).default
})

after(() => {
  fs.rmSync(TMP_DIR, { recursive: true, force: true })
})

// GF(256) exp table for independent Reed-Solomon syndrome verification (primitive poly 0x11d)
const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
let val = 1
for (let i = 0; i < 255; i += 1) {
  GF_EXP[i] = val
  GF_LOG[val] = i
  val <<= 1
  if (val & 0x100) val ^= 0x11d
}
for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255]

function gfMulLocal(a, b) {
  if (a === 0 || b === 0) return 0
  return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function assertZeroRsSyndromes(dataBlock, ecBlock, label) {
  const codeword = [...dataBlock, ...ecBlock]
  for (let i = 0; i < ecBlock.length; i += 1) {
    const root = GF_EXP[i]
    let syndrome = 0
    for (const byte of codeword) {
      syndrome = gfMulLocal(syndrome, root) ^ byte
    }
    assert.equal(syndrome, 0, `${label}: non-zero RS syndrome at root alpha^${i}: ${syndrome}`)
  }
}

function assertFinderAt(modules, top, left, label) {
  for (let dr = 0; dr < 7; dr += 1) {
    for (let dc = 0; dc < 7; dc += 1) {
      const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6
      const isCore = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4
      const expected = isBorder || isCore
      assert.equal(modules[top + dr][left + dc], expected, `${label}: finder mismatch at (${dr},${dc})`)
    }
  }
}

describe('PUB-25 support URL and donor code helpers', () => {
  it('formats donor codes strictly from valid UUIDs', () => {
    assert.equal(urlValidation.formatDonorCode('123456ab-1234-4234-8234-123456789012'), 'ORAZA-123456')
    assert.equal(urlValidation.formatDonorCode('  abcdef01-2345-4678-9abc-def012345678  '), 'ORAZA-ABCDEF')
    assert.equal(urlValidation.formatDonorCode('not-a-uuid'), null)
    assert.equal(urlValidation.formatDonorCode(''), null)
    assert.equal(urlValidation.formatDonorCode(null), null)
  })

  it('detects CloudTips URLs strictly and safely', () => {
    assert.equal(urlValidation.isCloudTipsUrl('https://pay.cloudtips.ru/p/8a27e9ab'), true)
    assert.equal(urlValidation.isCloudTipsUrl('https://yookassa.ru/checkout/123'), false)
    assert.equal(urlValidation.isCloudTipsUrl('http://pay.cloudtips.ru/p/8a27e9ab'), false)
    assert.equal(urlValidation.isCloudTipsUrl('not-a-url'), false)
  })

  it('builds CloudTips URL with amount and invoiceid without hideamount', () => {
    const built = urlValidation.buildSupportPayUrl('https://pay.cloudtips.ru/p/8a27e9ab', {
      amountRub: 500,
      invoiceId: 'oraza-123456',
    })
    const parsed = new URL(built)
    assert.equal(parsed.searchParams.get('amount'), '500')
    assert.equal(parsed.searchParams.get('invoiceid'), 'ORAZA-123456')
    assert.equal(parsed.searchParams.has('hideamount'), false)

    const outOfRange = urlValidation.buildSupportPayUrl('https://pay.cloudtips.ru/p/8a27e9ab', {
      amountRub: 10,
      invoiceId: 'bad id!',
    })
    const parsedOut = new URL(outOfRange)
    assert.equal(parsedOut.searchParams.has('amount'), false)
    assert.equal(parsedOut.searchParams.has('invoiceid'), false)

    const external = 'https://yookassa.ru/checkout/payments/test'
    assert.equal(urlValidation.buildSupportPayUrl(external, { amountRub: 500, invoiceId: 'ORAZA-123456' }), external)
  })
})

describe('PUB-28 pure-TS QR code generator (ISO/IEC 18004 EC Level M)', () => {
  it('selects correct sizes for versions 1 through 6 and rejects >106 bytes', () => {
    const cases = [
      ['a'.repeat(1), 1, 21],
      ['a'.repeat(14), 1, 21],
      ['a'.repeat(15), 2, 25],
      ['a'.repeat(26), 2, 25],
      ['a'.repeat(27), 3, 29],
      ['a'.repeat(42), 3, 29],
      ['a'.repeat(43), 4, 33],
      ['a'.repeat(62), 4, 33],
      ['a'.repeat(63), 5, 37],
      ['a'.repeat(84), 5, 37],
      ['a'.repeat(85), 6, 41],
      ['a'.repeat(106), 6, 41],
    ]
    for (const [payload, version, size] of cases) {
      const qr = qrCode.generateQrMatrix(payload)
      assert.equal(qr.version, version)
      assert.equal(qr.size, size)
      assert.equal(qr.modules.length, size)
      assert.equal(qr.modules[0].length, size)
    }
    assert.throws(() => qrCode.generateQrMatrix('a'.repeat(107)), /exceeds supported version 6/)
  })

  it('matches official ISO/IEC 18004 Table C.1 format bits for EC Level M', () => {
    const expected = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0]
    for (let mask = 0; mask < 8; mask += 1) {
      assert.equal(qrCode.computeFormatBitsM(mask), expected[mask], `mask ${mask} mismatch`)
    }
  })

  it('encodes master profile URL with valid structure, format copies, and zero RS syndrome on every block', () => {
    const payloads = [
      'https://oraza.ru', // V2
      'https://oraza.ru/masters/12345678-1234-4234-8234-123456789012', // V4 (61 bytes, 2 blocks)
      'a'.repeat(106), // V6 (106 bytes, 4 blocks)
    ]

    for (const payload of payloads) {
      const bytes = new TextEncoder().encode(payload)
      const spec = qrCode.selectQrVersion(bytes.length)
      const { dataBlocks, ecBlocks } = qrCode.buildQrInterleavedStream(bytes, spec)
      assert.equal(dataBlocks.length, spec.blocks.length)
      for (let b = 0; b < dataBlocks.length; b += 1) {
        assertZeroRsSyndromes(dataBlocks[b], ecBlocks[b], `${payload.slice(0, 20)} V${spec.version} block ${b}`)
      }

      const qr = qrCode.generateQrMatrix(payload)
      const size = qr.size
      assertFinderAt(qr.modules, 0, 0, 'top-left')
      assertFinderAt(qr.modules, 0, size - 7, 'top-right')
      assertFinderAt(qr.modules, size - 7, 0, 'bottom-left')

      // Separators (white)
      for (let i = 0; i < 8; i += 1) {
        assert.equal(qr.modules[7][i], false)
        assert.equal(qr.modules[i][7], false)
        assert.equal(qr.modules[7][size - 8 + i], false)
        assert.equal(qr.modules[i][size - 8], false)
        assert.equal(qr.modules[size - 8][i], false)
        assert.equal(qr.modules[size - 8 + i][7], false)
      }

      // Timing patterns
      for (let i = 8; i < size - 8; i += 1) {
        assert.equal(qr.modules[6][i], i % 2 === 0, `horizontal timing at ${i}`)
        assert.equal(qr.modules[i][6], i % 2 === 0, `vertical timing at ${i}`)
      }

      // Dark module
      assert.equal(qr.modules[4 * qr.version + 9][8], true, 'dark module must be true')

      // Format bits copies (both top-left and split bottom-left/top-right)
      const getBit = (idx) => ((qr.formatBits >> idx) & 1) === 1
      for (let i = 0; i <= 5; i += 1) {
        assert.equal(qr.modules[8][i], getBit(14 - i))
        assert.equal(qr.modules[5 - i][8], getBit(5 - i))
      }
      assert.equal(qr.modules[8][7], getBit(8))
      assert.equal(qr.modules[8][8], getBit(7))
      assert.equal(qr.modules[7][8], getBit(6))
      for (let i = 0; i <= 6; i += 1) {
        assert.equal(qr.modules[size - 1 - i][8], getBit(14 - i))
      }
      for (let i = 0; i <= 7; i += 1) {
        assert.equal(qr.modules[8][size - 8 + i], getBit(7 - i))
      }
    }
  })
})

describe('PUB-28 villagesMeta.js parity and village OG postcard', () => {
  it('matches src/data/villages.ts 1:1 (20 districts, 333 villages)', () => {
    assert.equal(villagesMeta.CRIMEA_DISTRICTS_META.length, 20)
    assert.equal(villagesMeta.CRIMEAN_VILLAGES_META.length, 333)
    assert.equal(villagesMeta.CRIMEA_DISTRICTS_META.length, villages.CRIMEA_DISTRICTS.length)
    assert.equal(villagesMeta.CRIMEAN_VILLAGES_META.length, villages.CRIMEAN_VILLAGES.length)

    for (let i = 0; i < villages.CRIMEA_DISTRICTS.length; i += 1) {
      const a = villages.CRIMEA_DISTRICTS[i]
      const b = villagesMeta.CRIMEA_DISTRICTS_META[i]
      assert.deepEqual(b, { id: a.id, nameRu: a.nameRu, nameCrh: a.nameCrh })
    }

    for (let i = 0; i < villages.CRIMEAN_VILLAGES.length; i += 1) {
      const a = villages.CRIMEAN_VILLAGES[i]
      const b = villagesMeta.CRIMEAN_VILLAGES_META[i]
      assert.deepEqual(b, {
        id: a.id,
        districtId: a.districtId,
        historicalRu: a.historicalRu,
        historicalCrh: a.historicalCrh,
        nameRu: a.nameRu,
      })
    }

    assert.equal(villagesMeta.getVillageMetaById('uskut')?.historicalRu, 'Ускут')
    assert.equal(villagesMeta.getDistrictMetaById('alushta')?.nameCrh, 'Aluşta bölgesi')
    assert.equal(villagesMeta.getVillageMetaById('does-not-exist'), null)
  })

  it('renders /api/og?type=village&id=uskut&download=1 as a 1200x630 PNG attachment', async () => {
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

    const res = makeMockRes()
    await ogHandler({ url: '/api/og?type=village&id=uskut&download=1' }, res)
    assert.equal(res.statusCode, 200)
    assert.equal(res.headers['content-type'], 'image/png')
    assert.match(String(res.headers['content-disposition'] || ''), /attachment; filename="oraza-village-uskut\.png"/)
    const buf = res.getBody()
    assert.ok(Buffer.isBuffer(buf))
    assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
    assert.equal(buf.readUInt32BE(16), 1200)
    assert.equal(buf.readUInt32BE(20), 630)

    const resFallback = makeMockRes()
    await ogHandler({ url: '/api/og?type=village&id=nonexistent-village' }, resFallback)
    assert.equal(resFallback.statusCode, 200)
    const fb = resFallback.getBody()
    assert.equal(fb.readUInt32BE(16), 1200)
    assert.equal(fb.readUInt32BE(20), 630)
  })
})
