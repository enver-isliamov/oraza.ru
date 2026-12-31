import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(__dirname, '..')

describe('vercel.json routing and security config', () => {
  const vercel = JSON.parse(fs.readFileSync(path.join(REPO, 'vercel.json'), 'utf8'))

  it('has no host redirect loop between www.oraza.ru and oraza.ru', () => {
    const redirects = Array.isArray(vercel.redirects) ? vercel.redirects : []
    const destHostRe = /^(https?:\/\/)?(www\.)?oraza\.ru(\/|$|\?|:)/i
    for (const rule of redirects) {
      const hasHosts = (Array.isArray(rule?.has) ? rule.has : [])
        .filter((h) => h && h.type === 'host')
        .map((h) => String(h.value || ''))
      const matchesOraza = hasHosts.some((v) => /(?:^|\.|\\\.)(?:www\\?\.)?oraza\\?\.ru$/i.test(v))
      assert.equal(
        matchesOraza && destHostRe.test(String(rule?.destination || '')),
        false,
        `Found conflicting host redirect: ${JSON.stringify(rule)}`
      )
    }
  })

  it('keeps SPA fallback excluding /api/ and /assets/', () => {
    const fallback = (vercel.rewrites || []).find((rw) => rw.destination === '/index.html')
    assert.ok(fallback, 'Missing SPA catch-all rewrite')
    assert.match(fallback.source, /api\//)
    assert.match(fallback.source, /assets\//)
  })

  it('defines >= 5 anchored bot rewrites that match crawlers and skip browsers', () => {
    const botRewrites = (vercel.rewrites || []).filter((rw) => Array.isArray(rw.has) && rw.has.length > 0)
    assert.ok(botRewrites.length >= 5)
    const bots = ['TelegramBot (like TwitterBot)', 'WhatsApp/2.23', 'Googlebot/2.1', 'YandexBot/3.0', 'facebookexternalhit/1.1']
    const humans = ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1', 'Mozilla/5.0 Chrome/131.0.0.0 Mobile Safari/537.36']
    for (const rw of botRewrites) {
      const re = new RegExp(`^${rw.has[0].value}$`)
      for (const ua of bots) assert.equal(re.test(ua), true, `Missed bot: ${ua}`)
      for (const ua of humans) assert.equal(re.test(ua), false, `Matched human: ${ua}`)
    }
  })

  it('allows Supabase HTTPS and WSS in CSP connect-src', () => {
    const globalHeaders = (vercel.headers || []).find((h) => h.source === '/(.*)')
    assert.ok(globalHeaders, 'Missing global headers block')
    const csp = (globalHeaders.headers || []).find((h) => h.key.toLowerCase() === 'content-security-policy')
    assert.ok(csp, 'Missing CSP header')
    const connectSrc = csp.value.split(';').map((s) => s.trim()).find((s) => s.startsWith('connect-src '))
    assert.ok(connectSrc, 'Missing connect-src directive')
    assert.match(connectSrc, /https:\/\/\*\.supabase\.co/)
    assert.match(connectSrc, /wss:\/\/\*\.supabase\.co/)
  })

  it('allows Yandex geo-redirect domains and CloudTips in CSP frame-src', () => {
    const globalHeaders = (vercel.headers || []).find((h) => h.source === '/(.*)')
    assert.ok(globalHeaders, 'Missing global headers block')
    const csp = (globalHeaders.headers || []).find((h) => h.key.toLowerCase() === 'content-security-policy')
    assert.ok(csp, 'Missing CSP header')
    const frameSrc = csp.value.split(';').map((s) => s.trim()).find((s) => s.startsWith('frame-src '))
    assert.ok(frameSrc, 'Missing frame-src directive')
    for (const origin of [
      'https://yandex.ru',
      'https://*.yandex.ru',
      'https://yandex.com',
      'https://*.yandex.com',
      'https://pay.cloudtips.ru',
    ]) {
      assert.ok(frameSrc.includes(origin), `Missing ${origin} in frame-src: ${frameSrc}`)
    }
  })
})

describe('PNG postcard download links', () => {
  const files = [
    'src/components/CrimeaVillagesMap.tsx',
    'src/pages/Profile.tsx',
    'src/pages/PrayerTimes.tsx',
    'src/pages/Ramadan.tsx',
  ]

  for (const rel of files) {
    it(`${rel} opens /api/og download links in a new tab with rel="noopener noreferrer"`, () => {
      const content = fs.readFileSync(path.join(REPO, rel), 'utf8')
      const matches = [...content.matchAll(/<a\b[^>]*href=\{`\/api\/og\?[^`]*download=1`\}[^>]*>/gs)]
      assert.ok(matches.length >= 1, `Expected at least one /api/og download link in ${rel}`)
      for (const m of matches) {
        assert.match(m[0], /target="_blank"/, `${rel}: missing target="_blank" on ${m[0]}`)
        assert.match(m[0], /rel="noopener noreferrer"/, `${rel}: missing rel="noopener noreferrer" on ${m[0]}`)
      }
    })
  }
})

describe('Koydeshler maps rendering safeguards', () => {
  it('sets explicit SVG dimensions and avoids CSS drop-shadow filter on the coastline path', () => {
    const content = fs.readFileSync(path.join(REPO, 'src/components/CrimeaVillagesMap.tsx'), 'utf8')
    const svgMatch = content.match(/<svg\b[\s\S]*?>/)
    assert.ok(svgMatch, 'Missing <svg> element in CrimeaVillagesMap.tsx')
    assert.ok(svgMatch[0].includes('width={CRIMEA_SVG_WIDTH}'), 'Missing width={CRIMEA_SVG_WIDTH}')
    assert.ok(svgMatch[0].includes('height={CRIMEA_SVG_HEIGHT}'), 'Missing height={CRIMEA_SVG_HEIGHT}')
    assert.ok(svgMatch[0].includes('preserveAspectRatio="xMidYMid meet"'), 'Missing preserveAspectRatio')
    assert.ok(svgMatch[0].includes('aspectRatio'), 'Missing aspectRatio style')
    const coastlinePathMatch = content.match(/<path\b[^>]*d=\{coastlinePath\}[^>]*\/>/)
    assert.ok(coastlinePathMatch, 'Missing coastline <path> element')
    assert.equal(
      coastlinePathMatch[0].includes('drop-shadow-sm'),
      false,
      'Coastline <path> must not apply CSS drop-shadow-sm filter (WebKit GPU clipping risk)'
    )
  })

  it('pins village coordinates and sets accessible attributes on MeetingDetail Yandex map iframe', () => {
    const content = fs.readFileSync(path.join(REPO, 'src/pages/MeetingDetail.tsx'), 'utf8')
    assert.ok(content.includes('yandex.ru/map-widget/v1/?ll='), 'Missing coordinate-pinned map-widget URL')
    assert.ok(content.includes('referrerPolicy="no-referrer-when-downgrade"'), 'Missing referrerPolicy on iframe')
    const iframeMatch = content.match(/<iframe\b[\s\S]*?\/>/)
    assert.ok(iframeMatch, 'Missing <iframe> element in MeetingDetail.tsx')
    assert.ok(iframeMatch[0].includes('title='), 'Missing title attribute on <iframe>')
  })
})
