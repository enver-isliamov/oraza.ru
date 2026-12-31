import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { CRIMEAN_CITIES } from '../api/_lib/prayerCalc.js'
import { SECTION_OG_META, SITE_ORIGIN, STATIC_RITUALS_META } from '../api/_lib/sectionsMeta.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DIST = path.join(ROOT, 'dist')
const BASE_HTML_PATH = path.join(DIST, 'index.html')

if (!fs.existsSync(BASE_HTML_PATH)) {
  console.error('dist/index.html not found. Run vite build first.')
  process.exit(1)
}

const baseHtml = fs.readFileSync(BASE_HTML_PATH, 'utf8')

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function serializeJsonLd(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function buildPageHtml(template, route) {
  const safeTitle = escapeHtml(route.title)
  const safeDesc = escapeHtml(route.description)
  const canonicalUrl = route.path === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${route.path}`
  const safeCanonical = escapeHtml(canonicalUrl)
  const safeOgImage = escapeHtml(route.ogImage)

  let html = template
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${safeCanonical}" />`
  )
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  )
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${safeCanonical}" />`
  )
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  )
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  )
  html = html.replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${safeOgImage}" />`
  )
  html = html.replace(
    /<meta\s+name="twitter:card"\s+content="[^"]*"\s*\/?>/i,
    '<meta name="twitter:card" content="summary_large_image" />'
  )
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  )
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  )
  html = html.replace(
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${safeOgImage}" />`
  )

  const extraHeadTags = [
    '<meta property="og:image:type" content="image/png" />',
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    `<script id="oraza-jsonld" type="application/ld+json">${serializeJsonLd(route.jsonLd)}</script>`,
  ].join('\n    ')

  // Remove existing og:image:width/height/type and oraza-jsonld if re-run
  html = html.replace(/\s*<meta\s+property="og:image:(?:type|width|height)"\s+content="[^"]*"\s*\/?>/gi, '')
  html = html.replace(/\s*<script\s+id="oraza-jsonld"[^>]*>[\s\S]*?<\/script>/gi, '')
  html = html.replace('</head>', `    ${extraHeadTags}\n  </head>`)

  // Inject semantic noscript fallback inside <body> for crawlers that skip JS
  const navLinks = CRIMEAN_CITIES.map(
    (c) => `<a href="/prayer-times/${c.id}">${escapeHtml(c.nameRu)}</a>`
  ).join(' · ')
  const noscriptBlock = [
    '<noscript id="oraza-seo-noscript">',
    `  <article style="max-width:720px;margin:0 auto;padding:16px;font-family:system-ui,sans-serif;">`,
    `    <h1>${escapeHtml(route.noscriptTitle)}</h1>`,
    `    <p>${escapeHtml(route.noscriptBody)}</p>`,
    `    <nav aria-label="Намазы в городах Крыма">${navLinks}</nav>`,
    '  </article>',
    '</noscript>',
  ].join('\n')

  html = html.replace(/\s*<noscript\s+id="oraza-seo-noscript">[\s\S]*?<\/noscript>/gi, '')
  html = html.replace('</body>', `    ${noscriptBlock}\n  </body>`)

  return html
}

const routes = [
  {
    path: '/',
    title: SECTION_OG_META.home.title,
    description: SECTION_OG_META.home.subtitle,
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=home`,
    noscriptTitle: 'ORAZA — Крымскотатарское приложение',
    noscriptBody: SECTION_OG_META.home.subtitle,
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'ORAZA',
        url: `${SITE_ORIGIN}/`,
        inLanguage: ['ru', 'crh'],
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'ORAZA',
        url: `${SITE_ORIGIN}/`,
        applicationCategory: 'LifestyleApplication',
        operatingSystem: 'All',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'RUB' },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'ORAZA',
        url: `${SITE_ORIGIN}/`,
        logo: `${SITE_ORIGIN}/icon-512x512.png`,
        email: 'support@oraza.ru',
      },
    ],
  },
  {
    path: '/prayer-times',
    title: 'Время намаза в Крыму — расписание для 12 городов | ORAZA',
    description: SECTION_OG_META['prayer-times'].subtitle,
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=prayer-times`,
    noscriptTitle: 'Время намаза в Крыму',
    noscriptBody: SECTION_OG_META['prayer-times'].subtitle,
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Время намаза в Крыму',
      description: SECTION_OG_META['prayer-times'].subtitle,
      url: `${SITE_ORIGIN}/prayer-times`,
    },
  },
  ...CRIMEAN_CITIES.map((city) => {
    const p = `/prayer-times/${city.id}`
    const title = `Время намаза ${city.nameRu} (${city.nameCrh}) — расписание на сегодня | ORAZA`
    const description = `Точное расписание 5 намазов и восхода солнца для г. ${city.nameRu} (${city.nameCrh}) по методу ДУМ Крыма. Обратный отсчёт, направление Киблы и дата по Хиджре.`
    return {
      path: p,
      title,
      description,
      ogImage: `${SITE_ORIGIN}/api/og?type=city&city=${encodeURIComponent(city.id)}`,
      noscriptTitle: `Время намаза — ${city.nameRu} (${city.nameCrh})`,
      noscriptBody: description,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: title,
          description,
          url: `${SITE_ORIGIN}${p}`,
          about: {
            '@type': 'City',
            name: city.nameRu,
            alternateName: city.nameCrh,
            geo: {
              '@type': 'GeoCoordinates',
              latitude: city.lat,
              longitude: city.lng,
            },
          },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'ORAZA', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Время намаза', item: `${SITE_ORIGIN}/prayer-times` },
            { '@type': 'ListItem', position: 3, name: city.nameRu, item: `${SITE_ORIGIN}${p}` },
          ],
        },
      ],
    }
  }),
  ...['ramadan', 'ethno-calendar', 'rituals', 'masters', 'micro-yardym', 'village-meetings', 'support', 'privacy', 'terms'].map(
    (section) => {
      const m = SECTION_OG_META[section]
      const p = `/${section}`
      return {
        path: p,
        title: `${m.title} | ORAZA`,
        description: m.subtitle,
        ogImage: `${SITE_ORIGIN}/api/og?type=default&section=${section}`,
        noscriptTitle: m.title,
        noscriptBody: m.subtitle,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: m.title,
          description: m.subtitle,
          url: `${SITE_ORIGIN}${p}`,
        },
      }
    }
  ),
  ...Object.values(STATIC_RITUALS_META).map((ritual) => {
    const p = `/rituals/${ritual.id}`
    const title = `${ritual.title} (${ritual.titleCrh}) — Обрядовый гид | ORAZA`
    const description = `${ritual.subtitle}. Пошаговое руководство, чек-лист подготовки и дуа с переводом.`
    return {
      path: p,
      title,
      description,
      ogImage: `${SITE_ORIGIN}/api/og?type=default&section=rituals`,
      noscriptTitle: `${ritual.title} — ${ritual.titleCrh}`,
      noscriptBody: description,
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: ritual.title,
          alternativeHeadline: ritual.titleCrh,
          description,
          url: `${SITE_ORIGIN}${p}`,
          publisher: { '@type': 'Organization', name: 'ORAZA', url: SITE_ORIGIN },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'ORAZA', item: `${SITE_ORIGIN}/` },
            { '@type': 'ListItem', position: 2, name: 'Обрядовый гид', item: `${SITE_ORIGIN}/rituals` },
            { '@type': 'ListItem', position: 3, name: ritual.title, item: `${SITE_ORIGIN}${p}` },
          ],
        },
      ],
    }
  }),
]

for (const route of routes) {
  const html = buildPageHtml(baseHtml, route)
  const outFile =
    route.path === '/'
      ? BASE_HTML_PATH
      : path.join(DIST, route.path.replace(/^\/+/, ''), 'index.html')
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  fs.writeFileSync(outFile, html, 'utf8')
}

// Keep Workbox precache revision for index.html aligned with the prerendered dist/index.html
const swPath = path.join(DIST, 'sw.js')
if (fs.existsSync(swPath) && fs.existsSync(BASE_HTML_PATH)) {
  const indexHash = crypto.createHash('md5').update(fs.readFileSync(BASE_HTML_PATH)).digest('hex')
  const swSrc = fs.readFileSync(swPath, 'utf8')
  const updatedSw = swSrc.replace(
    /(url:\s*["']index\.html["']\s*,\s*revision:\s*["'])[^"']*(["'])/,
    `$1${indexHash}$2`
  )
  if (updatedSw !== swSrc) {
    fs.writeFileSync(swPath, updatedSw, 'utf8')
    console.log(`Updated dist/sw.js index.html precache revision to ${indexHash}`)
  }
}

console.log(`Prerendered ${routes.length} SEO HTML pages into dist/`)
