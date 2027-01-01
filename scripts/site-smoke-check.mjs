import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(__dirname, '..')
const DIST_DIR = path.join(REPO, 'dist')

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
}

const SECTION_TAB_ROUTES = ['/', '/village-meetings', '/micro-yardym', '/rituals', '/ethno-calendar']
const LIVE_HTTP_ROUTES = [
  '/',
  '/village-meetings',
  '/village-meetings?tab=directory',
  '/prayer-times',
  '/ramadan',
  '/rituals',
  '/ethno-calendar',
  '/micro-yardym',
  '/masters',
  '/support',
  '/sw.js',
  '/manifest.webmanifest',
]

function parseArgs(argv) {
  const opts = {
    mode: 'live',
    url: 'https://oraza.ru',
    requireBrowser: false,
  }
  for (const arg of argv) {
    if (arg.startsWith('--mode=')) opts.mode = arg.slice('--mode='.length)
    else if (arg.startsWith('--url=')) opts.url = arg.slice('--url='.length)
    else if (arg === '--require-browser') opts.requireBrowser = true
    else throw new Error(`Unknown argument: ${arg}`)
  }
  if (!['build', 'live', 'self-test'].includes(opts.mode)) {
    throw new Error(`Invalid --mode=${opts.mode}. Expected build, live, or self-test.`)
  }
  return opts
}

function emitCiError(detail) {
  if (process.env.GITHUB_ACTIONS !== 'true') return
  const safe = String(detail || 'Unknown failure')
    .slice(-2000)
    .replace(/%/g, '%25')
    .replace(/\r/g, '%0D')
    .replace(/\n/g, '%0A')
  console.error(`::error title=site-smoke-check::${safe}`)
}

function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean)
  for (const p of candidates) {
    if (fs.existsSync(p)) return p
  }
  return null
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isErrorBoundaryText(text) {
  return text.includes('Что-то пошло не так') || text.includes('Не удалось загрузить приложение')
}

async function fetchFollowManual(url, opts = {}, maxHops = 5) {
  let current = url
  const visited = []
  for (let hop = 0; hop <= maxHops; hop++) {
    if (visited.includes(current)) {
      throw new Error(`Redirect loop detected: ${[...visited, current].join(' -> ')}`)
    }
    visited.push(current)
    const res = await fetch(current, {
      ...opts,
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    })
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location')
      if (!location) {
        throw new Error(`Redirect ${res.status} without Location header at ${current}`)
      }
      current = new URL(location, current).toString()
      continue
    }
    return { res, finalUrl: current, chain: visited }
  }
  throw new Error(`Too many redirects (> ${maxHops}): ${visited.join(' -> ')}`)
}

function assertPngBuffer(buf, label) {
  assert.ok(buf.length >= 24, `${label}: PNG too short (${buf.length} bytes)`)
  assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], `${label}: bad PNG signature`)
  assert.equal(buf.readUInt32BE(16), 1200, `${label}: expected width 1200`)
  assert.equal(buf.readUInt32BE(20), 630, `${label}: expected height 630`)
}

async function runLiveHttpChecks(baseUrl) {
  const startUrl = new URL(baseUrl)
  const apexUrl = `https://oraza.ru/`
  const wwwUrl = `https://www.oraza.ru/`

  console.log('[http 1/4] Checking apex and www redirect chains (no loops)...')
  const apex = await fetchFollowManual(apexUrl)
  assert.equal(apex.res.status, 200, `Expected 200 from ${apexUrl}, got ${apex.res.status}`)
  const www = await fetchFollowManual(wwwUrl)
  assert.equal(www.res.status, 200, `Expected 200 from ${wwwUrl}, got ${www.res.status}`)

  const target = startUrl.hostname === 'oraza.ru' ? apex : startUrl.hostname === 'www.oraza.ru' ? www : await fetchFollowManual(startUrl.toString())
  assert.equal(target.res.status, 200, `Expected 200 from ${baseUrl}, got ${target.res.status}`)
  const canonicalOrigin = new URL(target.finalUrl).origin
  console.log(`          Canonical origin: ${canonicalOrigin}`)

  console.log(`[http 2/4] Checking ${LIVE_HTTP_ROUTES.length} routes and static assets...`)
  for (const route of LIVE_HTTP_ROUTES) {
    const fullUrl = new URL(route, canonicalOrigin).toString()
    const { res } = await fetchFollowManual(fullUrl)
    assert.equal(res.status, 200, `${fullUrl}: expected 200, got ${res.status}`)
    await res.arrayBuffer()
  }

  console.log('[http 3/4] Checking live /api/og PNG generation (4 modes)...')
  const ogQueries = [
    '/api/og?type=default&section=home',
    '/api/og?type=city&city=bakhchysarai',
    '/api/og?type=ramadan&city=bakhchysarai',
    '/api/og?type=village&id=uskut&download=1',
  ]
  for (const q of ogQueries) {
    const fullUrl = new URL(q, canonicalOrigin).toString()
    const { res } = await fetchFollowManual(fullUrl)
    assert.equal(res.status, 200, `${q}: expected 200, got ${res.status}`)
    const ct = String(res.headers.get('content-type') || '').toLowerCase()
    assert.ok(ct.includes('image/png'), `${q}: expected image/png, got ${ct}`)
    const buf = Buffer.from(await res.arrayBuffer())
    assertPngBuffer(buf, q)
  }

  console.log('[http 4/4] Checking live /api/meta bot preview...')
  const metaChecks = ['/rituals/nikah', '/api/meta?type=ritual&id=nikah']
  for (const m of metaChecks) {
    const fullUrl = new URL(m, canonicalOrigin).toString()
    const { res } = await fetchFollowManual(fullUrl, {
      headers: { 'User-Agent': 'TelegramBot (like TwitterBot)' },
    })
    assert.equal(res.status, 200, `${m}: expected 200, got ${res.status}`)
    const html = await res.text()
    assert.ok(html.includes('og:title'), `${m}: missing og:title`)
    assert.ok(html.includes('og:image'), `${m}: missing og:image`)
  }

  return canonicalOrigin
}

function createStaticDistServer(rootDir) {
  assert.ok(fs.existsSync(path.join(rootDir, 'index.html')), `Missing ${rootDir}/index.html — run npm run build first.`)
  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
    const pathname = decodeURIComponent(reqUrl.pathname)

    if (pathname.startsWith('/api/')) {
      res.writeHead(204)
      res.end()
      return
    }

    const safeRel = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '')
    let filePath = path.join(rootDir, safeRel)

    if (!filePath.startsWith(rootDir)) {
      res.writeHead(403)
      res.end('Forbidden')
      return
    }

    if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      const idx = path.join(filePath, 'index.html')
      if (fs.existsSync(idx)) filePath = idx
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      if (pathname.startsWith('/assets/')) {
        res.writeHead(404)
        res.end('Not Found')
        return
      }
      filePath = path.join(rootDir, 'index.html')
    }

    const ext = path.extname(filePath).toLowerCase()
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' })
    fs.createReadStream(filePath).pipe(res)
  })

  return new Promise((resolve, reject) => {
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({ server, origin: `http://127.0.0.1:${addr.port}` })
    })
  })
}

async function launchChromeCdp(chromePath) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'oraza-cdp-'))
  const proc = spawn(
    chromePath,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-extensions',
      '--disable-background-networking',
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  )

  const stderrChunks = []
  const wsBrowserUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for Chrome DevTools URL. stderr=${stderrChunks.join('').slice(-600)}`))
    }, 15000)

    proc.once('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`Chrome exited early with code ${code}. stderr=${stderrChunks.join('').slice(-600)}`))
    })

    proc.stderr.on('data', (chunk) => {
      const text = String(chunk)
      stderrChunks.push(text)
      const m = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderrChunks.join(''))
      if (m) {
        clearTimeout(timer)
        resolve(m[1])
      }
    })
  })

  const debugPort = new URL(wsBrowserUrl).port
  const listRes = await fetch(`http://127.0.0.1:${debugPort}/json/list`, { signal: AbortSignal.timeout(5000) })
  const targets = await listRes.json()
  let pageTarget = Array.isArray(targets) ? targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) : null
  if (!pageTarget) {
    const createRes = await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, {
      method: 'PUT',
      signal: AbortSignal.timeout(5000),
    })
    pageTarget = await createRes.json()
  }
  assert.ok(pageTarget?.webSocketDebuggerUrl, 'Could not find Chrome page WebSocket URL')

  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out opening CDP WebSocket')), 10000)
    ws.addEventListener('open', () => {
      clearTimeout(timer)
      resolve()
    })
    ws.addEventListener('error', (err) => {
      clearTimeout(timer)
      reject(err instanceof Error ? err : new Error('CDP WebSocket error'))
    })
  })

  let nextId = 1
  const pending = new Map()
  const listeners = new Map()

  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(String(event.data))
    if (msg.id) {
      const entry = pending.get(msg.id)
      if (!entry) return
      pending.delete(msg.id)
      clearTimeout(entry.timer)
      if (msg.error) entry.reject(new Error(`CDP error (${entry.method}): ${msg.error.message}`))
      else entry.resolve(msg.result)
    } else if (msg.method) {
      const fns = listeners.get(msg.method)
      if (fns) {
        for (const fn of fns) fn(msg.params)
      }
    }
  })

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(new Error(`CDP timeout on ${method}`))
      }, 15000)
      pending.set(id, { resolve, reject, timer, method })
      ws.send(JSON.stringify({ id, method, params }))
    })

  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, new Set())
    listeners.get(method).add(fn)
  }

  const evaluate = async (expression) => {
    const res = await send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    if (res.exceptionDetails) {
      const desc =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.text ||
        'Unknown JS exception'
      throw new Error(`Runtime.evaluate exception: ${desc}`)
    }
    return res.result?.value
  }

  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  await send('Network.setBypassServiceWorker', { bypass: true })

  const close = async () => {
    for (const entry of pending.values()) {
      clearTimeout(entry.timer)
      entry.reject(new Error('CDP closed'))
    }
    pending.clear()
    try { ws.close() } catch { /* ignore */ }
    if (!proc.killed) {
      try { proc.kill('SIGTERM') } catch { /* ignore */ }
      await Promise.race([
        new Promise((resolve) => proc.once('exit', resolve)),
        delay(2000),
      ])
      if (proc.exitCode === null) {
        try { proc.kill('SIGKILL') } catch { /* ignore */ }
      }
    }
    try { fs.rmSync(userDataDir, { recursive: true, force: true }) } catch { /* ignore */ }
  }

  return { send, on, evaluate, close }
}

async function waitForCondition(cdp, predicateExpr, timeoutMs = 12000, label = 'condition') {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const ok = await cdp.evaluate(`Boolean(${predicateExpr})`)
      if (ok) return
    } catch {
      // Page may still be navigating
    }
    await delay(150)
  }
  const diag = await cdp.evaluate(`({
    url: location.href,
    readyState: document.readyState,
    bootOk: window.__orazaBootOk,
    text: (document.body?.innerText || '').slice(0, 300),
  })`).catch(() => ({}))
  throw new Error(`Timed out waiting for ${label} (${JSON.stringify(diag)})`)
}

async function inspectChromeAlignment(cdp, requireSectionTabs) {
  return cdp.evaluate(`(() => {
    const header = document.querySelector('[data-testid="app-header"]');
    const tabs = document.querySelector('[data-testid="section-tabs"]');
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height };
    };
    return {
      header: rect(header),
      tabs: rect(tabs),
      hasTabs: Boolean(tabs),
      requireSectionTabs: ${JSON.stringify(requireSectionTabs)},
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
      scrollY: window.scrollY,
      bodyText: (document.body?.innerText || '').slice(0, 1200),
    };
  })()`)
}

function assertChromeAlignment(info, route, phase, requireSectionTabs) {
  assert.ok(!isErrorBoundaryText(info.bodyText), `${route} (${phase}): ErrorBoundary or recovery fallback displayed`)
  assert.ok(info.header, `${route} (${phase}): missing [data-testid="app-header"]`)
  assert.ok(
    info.header.height >= 44 && info.header.height <= 96,
    `${route} (${phase}): unexpected header height ${info.header.height}`
  )
  assert.ok(
    info.header.top >= -2 && info.header.top <= 2,
    `${route} (${phase}): header top should stay pinned near 0, got ${info.header.top}`
  )
  assert.ok(
    info.scrollWidth <= info.innerWidth + 2,
    `${route} (${phase}): horizontal overflow detected (${info.scrollWidth} > ${info.innerWidth})`
  )
  if (requireSectionTabs) {
    assert.ok(info.tabs, `${route} (${phase}): missing [data-testid="section-tabs"]`)
    assert.ok(
      info.tabs.height >= 36 && info.tabs.height <= 68,
      `${route} (${phase}): unexpected section-tabs height ${info.tabs.height}`
    )
    assert.ok(
      Math.abs(info.tabs.top - info.header.bottom) <= 4,
      `${route} (${phase}): section-tabs misaligned under header (tabs.top=${info.tabs.top}, header.bottom=${info.header.bottom})`
    )
  } else {
    assert.equal(info.hasTabs, false, `${route} (${phase}): unexpected [data-testid="section-tabs"]`)
  }
}

async function checkKoydeshlerSubtabsAndHitTest(cdp, route) {
  const probe = await cdp.evaluate(`(() => {
    const tabs = document.querySelector('[data-testid="section-tabs"]');
    const subtabs = document.querySelector('[data-testid="koydeshler-subtabs"]');
    const dirBtn = document.querySelector('[data-testid="koydeshler-tab-directory"]');
    if (!tabs || !subtabs || !dirBtn) {
      return { ok: false, reason: 'missing_elements', hasTabs: Boolean(tabs), hasSubtabs: Boolean(subtabs), hasDirBtn: Boolean(dirBtn) };
    }
    const tr = tabs.getBoundingClientRect();
    const sr = subtabs.getBoundingClientRect();
    const dr = dirBtn.getBoundingClientRect();
    const cx = dr.left + dr.width / 2;
    const cy = dr.top + dr.height / 2;
    const hit = document.elementFromPoint(cx, cy);
    const hitInside = Boolean(hit && dirBtn.contains(hit));
    return {
      ok: true,
      tabsBottom: tr.bottom,
      subtabsTop: sr.top,
      hitInside,
      hitTag: hit ? hit.tagName : null,
      hitTestId: hit ? hit.getAttribute('data-testid') : null,
      hitText: hit ? (hit.textContent || '').trim().slice(0, 60) : null,
    };
  })()`)
  assert.equal(probe.ok, true, `${route}: missing subtab elements (${JSON.stringify(probe)})`)
  assert.ok(
    probe.subtabsTop >= probe.tabsBottom - 2,
    `${route}: koydeshler-subtabs overlapped by section-tabs (subtabs.top=${probe.subtabsTop}, tabs.bottom=${probe.tabsBottom})`
  )
  assert.equal(
    probe.hitInside,
    true,
    `${route}: center of koydeshler-tab-directory obscured by ${probe.hitTag}[data-testid=${probe.hitTestId}] ("${probe.hitText}")`
  )
}

async function checkCrimeaMapSvg(cdp, route, minWidth, minHeight) {
  await waitForCondition(
    cdp,
    `Boolean(document.querySelector('[data-testid="crimea-map-svg"]'))`,
    12000,
    `${route} crimea-map-svg`
  )
  const mapInfo = await cdp.evaluate(`(() => {
    const svg = document.querySelector('[data-testid="crimea-map-svg"]');
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    const bb = svg.getBBox();
    return {
      width: r.width,
      height: r.height,
      paths: svg.querySelectorAll('path').length,
      bboxWidth: bb.width,
      bboxHeight: bb.height,
      search: location.search,
    };
  })()`)
  assert.ok(mapInfo, `${route}: missing [data-testid="crimea-map-svg"]`)
  assert.ok(
    mapInfo.width >= minWidth && mapInfo.height >= minHeight,
    `${route}: SVG collapsed (${mapInfo.width}x${mapInfo.height}, expected >= ${minWidth}x${minHeight})`
  )
  assert.ok(mapInfo.paths >= 22, `${route}: expected >= 22 SVG paths, got ${mapInfo.paths}`)
  assert.ok(
    mapInfo.bboxWidth > 200 && mapInfo.bboxHeight > 150,
    `${route}: SVG getBBox too small (${mapInfo.bboxWidth}x${mapInfo.bboxHeight})`
  )
}

async function runBrowserSmokeChecks(origin) {
  const chromePath = findChromeBinary()
  if (!chromePath) {
    throw new Error('Headless Chrome/Chromium binary not found (set CHROME_BIN or install Chrome).')
  }
  console.log(`[browser] Launching ${chromePath}...`)
  const cdp = await launchChromeCdp(chromePath)

  const state = {
    exceptions: [],
    httpErrors: [],
    currentRoute: 'init',
  }

  cdp.on('Runtime.exceptionThrown', (params) => {
    const msg =
      params?.exceptionDetails?.exception?.description ||
      params?.exceptionDetails?.text ||
      'Uncaught exception'
    state.exceptions.push(`[${state.currentRoute}] ${msg}`)
  })

  cdp.on('Network.responseReceived', (params) => {
    const resp = params?.response
    if (!resp || resp.status < 400) return
    if (!resp.url.startsWith(origin)) return
    const p = new URL(resp.url).pathname
    if (p.startsWith('/assets/') || params.type === 'Document') {
      state.httpErrors.push(`[${state.currentRoute}] HTTP ${resp.status} ${resp.url}`)
    }
  })

  const navigateAndWait = async (route, readyExpr) => {
    state.currentRoute = route
    const targetUrl = new URL(route, origin).toString()
    await cdp.send('Page.navigate', { url: targetUrl })
    await waitForCondition(
      cdp,
      `document.readyState === 'complete' && window.__orazaBootOk === true && (${readyExpr})`,
      12000,
      route
    )
    await delay(350)
  }

  const verifyStickyRoute = async (route, readyExpr, requireSectionTabs) => {
    await navigateAndWait(route, readyExpr)
    const atTop = await inspectChromeAlignment(cdp, requireSectionTabs)
    assertChromeAlignment(atTop, route, 'scrollY=0', requireSectionTabs)

    await cdp.evaluate(`(() => {
      const target = Math.min(240, Math.max(0, document.documentElement.scrollHeight - window.innerHeight));
      window.scrollTo(0, target);
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    })()`)
    await delay(150)
    const scrolled = await inspectChromeAlignment(cdp, requireSectionTabs)
    assertChromeAlignment(scrolled, route, 'scrolled', requireSectionTabs)

    await cdp.evaluate(`window.scrollTo(0, 0)`)
    await delay(100)
  }

  try {
    // Mobile viewport (390x844 @ 2x)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    })

    console.log('[browser 1/5] Checking sticky Header + SectionTabs on 5 section routes (390x844)...')
    for (const route of SECTION_TAB_ROUTES) {
      const readyExpr =
        route === '/village-meetings'
          ? `Boolean(document.querySelector('[data-testid="koydeshler-subtabs"]'))`
          : `Boolean(document.querySelector('[data-testid="section-tabs"]')) && (document.querySelector('main')?.innerText || '').trim().length > 20`
      await verifyStickyRoute(route, readyExpr, true)
    }

    console.log('[browser 2/5] Verifying Koydeshler subtab hit-test, map toggle & district click (390x844)...')
    await navigateAndWait(
      '/village-meetings',
      `Boolean(document.querySelector('[data-testid="koydeshler-subtabs"]'))`
    )
    await checkKoydeshlerSubtabsAndHitTest(cdp, '/village-meetings')
    await cdp.evaluate(`document.querySelector('[data-testid="koydeshler-tab-directory"]').click()`)
    await waitForCondition(
      cdp,
      `location.search.includes('tab=directory') && Boolean(document.querySelector('[data-testid="crimea-map-svg"]'))`,
      12000,
      '/village-meetings tab switch to directory'
    )
    await checkCrimeaMapSvg(cdp, '/village-meetings (clicked)', 260, 160)
    await cdp.evaluate(`(() => {
      const p = document.querySelector('[data-testid="crimea-map-svg"] path[role="button"]');
      if (!p) throw new Error('No clickable district path found inside Crimea SVG');
      p.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    })()`)
    await delay(250)

    console.log('[browser 3/5] Checking direct /village-meetings?tab=directory on mobile (390x844)...')
    await navigateAndWait(
      '/village-meetings?tab=directory',
      `Boolean(document.querySelector('[data-testid="crimea-map-svg"]'))`
    )
    await checkKoydeshlerSubtabsAndHitTest(cdp, '/village-meetings?tab=directory')
    await checkCrimeaMapSvg(cdp, '/village-meetings?tab=directory (mobile)', 260, 160)

    console.log('[browser 4/5] Checking /prayer-times, /ramadan, /masters, and /support (390x844)...')
    await verifyStickyRoute(
      '/prayer-times',
      `/\\d{2}:\\d{2}/.test(document.querySelector('main')?.innerText || '')`,
      false
    )
    await verifyStickyRoute(
      '/ramadan',
      `(document.querySelector('main')?.innerText || '').trim().length > 40`,
      false
    )
    await verifyStickyRoute(
      '/masters',
      `(document.querySelector('main')?.innerText || '').trim().length > 40`,
      false
    )
    await verifyStickyRoute(
      '/support',
      `Boolean(document.querySelector('main h1'))`,
      false
    )
    const supportTitle = await cdp.evaluate(`(() => {
      const h = document.querySelector('[data-testid="app-header"]');
      const h1 = document.querySelector('main h1');
      if (!h || !h1) return null;
      return { headerBottom: h.getBoundingClientRect().bottom, h1Top: h1.getBoundingClientRect().top };
    })()`)
    assert.ok(supportTitle, '/support: missing header or main h1')
    assert.ok(
      supportTitle.h1Top >= supportTitle.headerBottom - 2,
      `/support: h1 hidden under header (h1.top=${supportTitle.h1Top}, header.bottom=${supportTitle.headerBottom})`
    )

    // Desktop viewport (1280x800)
    console.log('[browser 5/5] Checking /village-meetings?tab=directory on desktop (1280x800)...')
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 800,
      deviceScaleFactor: 1,
      mobile: false,
    })
    await navigateAndWait(
      '/village-meetings?tab=directory',
      `Boolean(document.querySelector('[data-testid="crimea-map-svg"]'))`
    )
    const desktopAlign = await inspectChromeAlignment(cdp, true)
    assertChromeAlignment(desktopAlign, '/village-meetings?tab=directory (desktop)', 'scrollY=0', true)
    await checkKoydeshlerSubtabsAndHitTest(cdp, '/village-meetings?tab=directory (desktop)')
    await checkCrimeaMapSvg(cdp, '/village-meetings?tab=directory (desktop)', 480, 300)

    assert.deepEqual(state.exceptions, [], `Uncaught JS exceptions: ${state.exceptions.join(' | ')}`)
    assert.deepEqual(state.httpErrors, [], `Same-origin HTTP errors: ${state.httpErrors.join(' | ')}`)
  } finally {
    await cdp.close()
  }
}

async function runSelfTest() {
  const chromePath = findChromeBinary()
  if (!chromePath) {
    throw new Error('Headless Chrome/Chromium binary not found for self-test.')
  }

  const brokenHtml = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>
      body{margin:0;font-family:sans-serif;background:#f9fafb}
      .shell{max-width:448px;margin:0 auto;min-height:100vh;display:flex;flex-direction:column}
      header{position:sticky;top:0;z-index:50;height:61px;background:#fff;border-bottom:1px solid #e5e7eb;box-sizing:border-box}
      main{flex:1;overflow-y:auto}
      .tabs{position:sticky;top:61px;z-index:30;height:48px;background:#fff;border-bottom:1px solid #e5e7eb;box-sizing:border-box}
      .subwrap{padding:12px 16px 0}
      .subtabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;height:44px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:4px;box-sizing:border-box}
      .spacer{height:1500px}
    </style></head><body>
    <div class="shell">
      <header data-testid="app-header">ORAZA</header>
      <main>
        <div data-testid="section-tabs" class="tabs">Койдешлер · Ярдым · Обряды · Календарь</div>
        <div class="subwrap">
          <div data-testid="koydeshler-subtabs" class="subtabs">
            <button data-testid="koydeshler-tab-list">Встречи</button>
            <button data-testid="koydeshler-tab-directory">Справочник и карта</button>
          </div>
        </div>
        <div class="spacer"></div>
      </main>
    </div>
    <script>window.__orazaBootOk = true;</script>
    </body></html>`

  const dummyPaths = Array.from({ length: 24 }, (_, i) =>
    `<path role="button" d="M${10 + i * 8} 10 L${30 + i * 8} 10 L${30 + i * 8} 180 L${10 + i * 8} 180 Z" fill="#a7f3d0" />`
  ).join('')
  const fixedHtml = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <style>
      body{margin:0;font-family:sans-serif;background:#f9fafb}
      .shell{max-width:448px;margin:0 auto;min-height:100vh;display:flex;flex-direction:column}
      .chrome{position:sticky;top:0;z-index:50;background:#fff}
      header{height:61px;border-bottom:1px solid #e5e7eb;box-sizing:border-box}
      .tabs{height:48px;border-bottom:1px solid #e5e7eb;box-sizing:border-box}
      main{flex:1}
      .subwrap{padding:12px 16px 0}
      .subtabs{display:grid;grid-template-columns:1fr 1fr;gap:4px;height:44px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:4px;box-sizing:border-box}
      .map{padding:16px}
      svg{width:100%;height:auto;display:block;aspect-ratio:620/400}
      .spacer{height:1200px}
    </style></head><body>
    <div class="shell">
      <div class="chrome">
        <header data-testid="app-header">ORAZA</header>
        <div data-testid="section-tabs" class="tabs">Койдешлер · Ярдым · Обряды · Календарь</div>
      </div>
      <main>
        <div class="subwrap">
          <div data-testid="koydeshler-subtabs" class="subtabs">
            <button data-testid="koydeshler-tab-list">Встречи</button>
            <button data-testid="koydeshler-tab-directory">Справочник и карта</button>
          </div>
        </div>
        <div class="map">
          <svg data-testid="crimea-map-svg" width="620" height="400" viewBox="0 0 620 400" preserveAspectRatio="xMidYMid meet">
            ${dummyPaths}
          </svg>
        </div>
        <div class="spacer"></div>
      </main>
    </div>
    <script>window.__orazaBootOk = true;</script>
    </body></html>`

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(reqUrl.pathname === '/broken' ? brokenHtml : fixedHtml)
  })
  const origin = await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`))
  })

  const cdp = await launchChromeCdp(chromePath)
  try {
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    })

    // 1. Verify /broken IS caught by our alignment/hit-test detector
    await cdp.send('Page.navigate', { url: `${origin}/broken` })
    await waitForCondition(cdp, 'window.__orazaBootOk === true', 5000, '/broken')
    await delay(100)
    let caughtBroken = false
    try {
      const info = await inspectChromeAlignment(cdp, true)
      assertChromeAlignment(info, '/broken', 'scrollY=0', true)
      await checkKoydeshlerSubtabsAndHitTest(cdp, '/broken')
    } catch (err) {
      caughtBroken = true
      console.log(`[self-test] Correctly caught broken layout: ${err.message}`)
    }
    assert.equal(caughtBroken, true, 'Self-test failed: detector did NOT catch broken sticky overlap!')

    // 2. Verify /fixed PASSES alignment, scroll, hit-test, and SVG map checks
    await cdp.send('Page.navigate', { url: `${origin}/fixed` })
    await waitForCondition(cdp, 'window.__orazaBootOk === true', 5000, '/fixed')
    await delay(100)
    const infoTop = await inspectChromeAlignment(cdp, true)
    assertChromeAlignment(infoTop, '/fixed', 'scrollY=0', true)
    await cdp.evaluate(`window.scrollTo(0, 240)`)
    await delay(150)
    const infoScrolled = await inspectChromeAlignment(cdp, true)
    assertChromeAlignment(infoScrolled, '/fixed', 'scrolled', true)
    await cdp.evaluate(`window.scrollTo(0, 0)`)
    await delay(100)
    await checkKoydeshlerSubtabsAndHitTest(cdp, '/fixed')
    await checkCrimeaMapSvg(cdp, '/fixed', 260, 160)
    console.log('SMOKE_SELF_TEST_PASSED')
  } finally {
    await cdp.close()
    await new Promise((resolve) => server.close(resolve))
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const chromePath = findChromeBinary()
  if (!chromePath && !opts.requireBrowser && opts.mode === 'build') {
    console.log('CHROME_NOT_FOUND — skipping browser smoke checks (use --require-browser to fail).')
    return
  }

  if (opts.mode === 'self-test') {
    await runSelfTest()
    return
  }

  if (opts.mode === 'build') {
    const { server, origin } = await createStaticDistServer(DIST_DIR)
    try {
      await runBrowserSmokeChecks(origin)
      console.log('SITE_SMOKE_BUILD_PASSED')
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
    return
  }

  const canonicalOrigin = await runLiveHttpChecks(opts.url)
  if (!chromePath && !opts.requireBrowser) {
    console.log('CHROME_NOT_FOUND — HTTP checks passed, skipping browser checks.')
    return
  }
  await runBrowserSmokeChecks(canonicalOrigin)
  console.log(`SITE_SMOKE_LIVE_PASSED (${canonicalOrigin})`)
}

main().catch((err) => {
  const message = err instanceof Error ? err.stack || err.message : String(err)
  emitCiError(message)
  console.error(message)
  process.exit(1)
})
