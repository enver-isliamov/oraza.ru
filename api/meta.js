import {
  fetchPublicMaster,
  fetchPublicMeeting,
  fetchPublicRitual,
  fetchPublicYardym,
  isValidRitualId,
  isValidUuid,
} from './_lib/supabasePublic.js'
import {
  formatShortRuDate,
  MASTER_CATEGORY_LABELS,
  SECTION_OG_META,
  SITE_ORIGIN,
  STATIC_RITUALS_META,
  YARDYM_CATEGORY_LABELS,
} from './_lib/sectionsMeta.js'

function getQueryParam(req, name) {
  if (req?.query && req.query[name] != null) {
    const val = req.query[name]
    return Array.isArray(val) ? String(val[0] ?? '') : String(val)
  }
  try {
    const url = new URL(req?.url || '/', SITE_ORIGIN)
    return url.searchParams.get(name) ?? ''
  } catch {
    return ''
  }
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function serializeJsonLd(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function truncateText(text, maxLen = 160) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`
}

function buildMetaHtml({ title, description, canonicalUrl, ogImage, ogType = 'website', jsonLd }) {
  const safeTitle = escapeHtml(title)
  const safeDesc = escapeHtml(truncateText(description, 200))
  const safeCanonical = escapeHtml(canonicalUrl)
  const safeImage = escapeHtml(ogImage)
  const safeType = escapeHtml(ogType)
  const jsonLdScript = jsonLd
    ? `\n    <script type="application/ld+json">${serializeJsonLd(jsonLd)}</script>`
    : ''

  return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDesc}" />
    <link rel="canonical" href="${safeCanonical}" />
    <meta property="og:type" content="${safeType}" />
    <meta property="og:site_name" content="ORAZA" />
    <meta property="og:locale" content="ru_RU" />
    <meta property="og:url" content="${safeCanonical}" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    <meta property="og:image" content="${safeImage}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeImage}" />${jsonLdScript}
  </head>
  <body>
    <main>
      <h1>${safeTitle}</h1>
      <p>${safeDesc}</p>
      <p><a href="${safeCanonical}">Открыть в ORAZA</a></p>
    </main>
  </body>
</html>
`
}

export default async function handler(req, res) {
  const type = getQueryParam(req, 'type').trim().toLowerCase()
  const id = getQueryParam(req, 'id').trim()
  const safeId = isValidUuid(id) ? id : ''

  let meta = {
    title: SECTION_OG_META.home.title,
    description: SECTION_OG_META.home.subtitle,
    canonicalUrl: `${SITE_ORIGIN}/`,
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=home`,
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'ORAZA',
      url: `${SITE_ORIGIN}/`,
    },
  }

  try {
    if (type === 'meeting') {
      const meeting = safeId ? await fetchPublicMeeting(safeId) : null
      if (meeting) {
        const villageTitle = meeting.village || 'Встреча села'
        const dateLabel = formatShortRuDate(meeting.meeting_date)
        const timeLabel = meeting.meeting_time ? ` в ${String(meeting.meeting_time).slice(0, 5)}` : ''
        const verifiedNote = meeting.fund_verified
          ? 'Проверенный сбор'
          : meeting.organizer_verified
            ? 'Проверенный организатор'
            : ''
        const descParts = [
          dateLabel ? `Дата: ${dateLabel}${timeLabel}` : '',
          meeting.location ? `Место: ${meeting.location}` : '',
          meeting.description || '',
          verifiedNote,
        ].filter(Boolean)

        const canonicalUrl = `${SITE_ORIGIN}/meetings/${meeting.id}`
        const ogImage = `${SITE_ORIGIN}/api/og?type=meeting&id=${encodeURIComponent(meeting.id)}`
        const startDate = meeting.meeting_date
          ? meeting.meeting_time
            ? `${meeting.meeting_date}T${String(meeting.meeting_time).slice(0, 5)}:00+03:00`
            : meeting.meeting_date
          : undefined

        meta = {
          title: `${villageTitle} — встреча односельчан | Койдешлер · ORAZA`,
          description: descParts.join('. ') || SECTION_OG_META['village-meetings'].subtitle,
          canonicalUrl,
          ogImage,
          ogType: 'article',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'Event',
            name: `Встреча села ${villageTitle}`,
            description: truncateText(meeting.description || descParts.join('. '), 300),
            url: canonicalUrl,
            image: ogImage,
            ...(startDate ? { startDate } : {}),
            ...(meeting.location
              ? { location: { '@type': 'Place', name: meeting.location } }
              : {}),
            organizer: { '@type': 'Organization', name: 'ORAZA — Койдешлер', url: `${SITE_ORIGIN}/village-meetings` },
          },
        }
      } else {
        meta = {
          title: `${SECTION_OG_META['village-meetings'].title} | ORAZA`,
          description: SECTION_OG_META['village-meetings'].subtitle,
          canonicalUrl: `${SITE_ORIGIN}/village-meetings`,
          ogImage: `${SITE_ORIGIN}/api/og?type=default&section=village-meetings`,
          ogType: 'website',
          jsonLd: null,
        }
      }
    } else if (type === 'yardym') {
      const reqRow = safeId ? await fetchPublicYardym(safeId) : null
      if (reqRow) {
        const prefix = reqRow.urgency === 'urgent' ? 'СРОЧНО: ' : ''
        const cat = YARDYM_CATEGORY_LABELS[reqRow.type] || 'Взаимопомощь'
        const verifiedNote = reqRow.fund_verified ? 'Проверенный сбор' : ''
        const canonicalUrl = `${SITE_ORIGIN}/yardym/${reqRow.id}`
        const ogImage = `${SITE_ORIGIN}/api/og?type=yardym&id=${encodeURIComponent(reqRow.id)}`

        meta = {
          title: `${prefix}${reqRow.title} | Микро-Ярдым · ORAZA`,
          description: [cat, reqRow.location, reqRow.description, verifiedNote].filter(Boolean).join(' · '),
          canonicalUrl,
          ogImage,
          ogType: 'article',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: `${prefix}${reqRow.title}`,
            description: truncateText(reqRow.description || cat, 300),
            url: canonicalUrl,
            primaryImageOfPage: ogImage,
          },
        }
      } else {
        meta = {
          title: `${SECTION_OG_META['micro-yardym'].title} | ORAZA`,
          description: SECTION_OG_META['micro-yardym'].subtitle,
          canonicalUrl: `${SITE_ORIGIN}/micro-yardym`,
          ogImage: `${SITE_ORIGIN}/api/og?type=default&section=micro-yardym`,
          ogType: 'website',
          jsonLd: null,
        }
      }
    } else if (type === 'ritual') {
      const ritualId = isValidRitualId(id) ? id : ''
      const dbRitual = ritualId ? await fetchPublicRitual(ritualId) : null
      const staticRitual = ritualId ? STATIC_RITUALS_META[ritualId] ?? null : null
      const ritual = dbRitual || (staticRitual ? {
        id: staticRitual.id,
        title: staticRitual.title,
        title_crh: staticRitual.titleCrh,
        subtitle: staticRitual.subtitle,
        subtitle_crh: staticRitual.subtitleCrh,
      } : null)
      if (ritual) {
        const canonicalUrl = `${SITE_ORIGIN}/rituals/${ritual.id}`
        meta = {
          title: `${ritual.title} — Обрядовый гид | ORAZA`,
          description: ritual.subtitle || SECTION_OG_META.rituals.subtitle,
          canonicalUrl,
          ogImage: `${SITE_ORIGIN}/api/og?type=default&section=rituals`,
          ogType: 'article',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: ritual.title,
            description: truncateText(ritual.subtitle || SECTION_OG_META.rituals.subtitle, 240),
            url: canonicalUrl,
            publisher: { '@type': 'Organization', name: 'ORAZA', url: SITE_ORIGIN },
          },
        }
      } else {
        meta = {
          title: `${SECTION_OG_META.rituals.title} | ORAZA`,
          description: SECTION_OG_META.rituals.subtitle,
          canonicalUrl: `${SITE_ORIGIN}/rituals`,
          ogImage: `${SITE_ORIGIN}/api/og?type=default&section=rituals`,
          ogType: 'website',
          jsonLd: null,
        }
      }
    } else if (type === 'master') {
      const master = safeId ? await fetchPublicMaster(safeId) : null
      if (master) {
        const catLabel = MASTER_CATEGORY_LABELS[master.category] || 'Мастер сообщества'
        const verifiedNote = master.is_verified ? 'Проверенный мастер' : ''
        const halalNote = master.halal_verified ? 'Халяль' : ''
        const priceNote = master.price_hint ? String(master.price_hint).trim() : ''
        const canonicalUrl = `${SITE_ORIGIN}/masters/${master.id}`
        const ogImage = `${SITE_ORIGIN}/api/og?type=master&id=${encodeURIComponent(master.id)}`
        const ratingCount = Number(master.reviews_count ?? 0)
        const ratingValue = Number(master.rating_avg ?? 0)

        meta = {
          title: `${master.title} — ${master.city} | Мастера · ORAZA`,
          description: [catLabel, master.city, master.description, verifiedNote, halalNote, priceNote]
            .filter(Boolean)
            .join(' · '),
          canonicalUrl,
          ogImage,
          ogType: 'article',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'LocalBusiness',
            name: master.title,
            description: truncateText(master.description || catLabel, 300),
            url: canonicalUrl,
            image: ogImage,
            ...(master.city ? { areaServed: { '@type': 'City', name: master.city } } : {}),
            ...(master.price_hint ? { priceRange: master.price_hint } : {}),
            ...(ratingCount > 0 && ratingValue > 0
              ? {
                  aggregateRating: {
                    '@type': 'AggregateRating',
                    ratingValue: Number(ratingValue.toFixed(2)),
                    reviewCount: ratingCount,
                    bestRating: 5,
                    worstRating: 1,
                  },
                }
              : {}),
          },
        }
      } else {
        meta = {
          title: `${SECTION_OG_META.masters.title} | ORAZA`,
          description: SECTION_OG_META.masters.subtitle,
          canonicalUrl: `${SITE_ORIGIN}/masters`,
          ogImage: `${SITE_ORIGIN}/api/og?type=default&section=masters`,
          ogType: 'website',
          jsonLd: null,
        }
      }
    }
  } catch {
    // Graceful fallback already populated in `meta`
  }

  const html = buildMetaHtml(meta)
  res.statusCode = 200
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.end(html)
}
