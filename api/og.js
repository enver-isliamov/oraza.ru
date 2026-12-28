import { renderOgCardPng } from './_lib/ogRenderer.js'
import {
  calculateCityPrayerTimes,
  formatRussianDateFromKey,
  getCityById,
  getTodayDateKeySimferopol,
} from './_lib/prayerCalc.js'
import {
  fetchPublicMeeting,
  fetchPublicYardym,
  isValidUuid,
} from './_lib/supabasePublic.js'
import {
  formatShortRuDate,
  SECTION_OG_META,
  YARDYM_CATEGORY_LABELS,
} from './_lib/sectionsMeta.js'

function getQueryParam(req, name) {
  if (req?.query && req.query[name] != null) {
    const val = req.query[name]
    return Array.isArray(val) ? String(val[0] ?? '') : String(val)
  }
  try {
    const url = new URL(req?.url || '/', 'https://oraza.ru')
    return url.searchParams.get(name) ?? ''
  } catch {
    return ''
  }
}

export default async function handler(req, res) {
  const type = getQueryParam(req, 'type').trim().toLowerCase() || 'default'

  try {
    let spec
    let cacheControl = 'public, s-maxage=3600, stale-while-revalidate=86400'

    if (type === 'city') {
      const cityId = getQueryParam(req, 'city').trim().toLowerCase()
      const city = getCityById(cityId) || getCityById('simferopol')
      const dateKey = getTodayDateKeySimferopol()
      const times = calculateCityPrayerTimes(dateKey, city)
      cacheControl = 'public, s-maxage=1800, stale-while-revalidate=7200'
      spec = {
        type: 'city',
        cityRu: city.nameRu,
        cityCrh: city.nameCrh,
        dateLabel: formatRussianDateFromKey(dateKey),
        times,
        domainLabel: `oraza.ru/prayer-times/${city.id}`,
      }
    } else if (type === 'meeting') {
      const id = getQueryParam(req, 'id').trim()
      const meeting = isValidUuid(id) ? await fetchPublicMeeting(id) : null
      if (meeting) {
        const datePart = formatShortRuDate(meeting.meeting_date)
        const timePart = meeting.meeting_time ? `в ${String(meeting.meeting_time).slice(0, 5)}` : ''
        const subParts = [datePart, timePart, meeting.location].filter(Boolean)
        spec = {
          type: 'meeting',
          title: meeting.village || 'Встреча односельчан',
          subtitle: subParts.join(' · ') || 'Встреча земляков на платформе ORAZA',
          attendeesCount: Number(meeting.attendees_count ?? 0),
          fundPurpose: meeting.fund_purpose || '',
          fundGoal: meeting.fund_goal != null ? Number(meeting.fund_goal) : null,
          fundCurrent: meeting.fund_current != null ? Number(meeting.fund_current) : 0,
          fundVerified: Boolean(meeting.fund_verified),
          organizerVerified: Boolean(meeting.organizer_verified),
          photoReportsCount: Number(meeting.photo_reports_count ?? 0),
          domainLabel: 'oraza.ru/village-meetings',
        }
      } else {
        spec = { type: 'default', ...SECTION_OG_META['village-meetings'], domainLabel: 'oraza.ru/village-meetings' }
      }
    } else if (type === 'yardym') {
      const id = getQueryParam(req, 'id').trim()
      const reqRow = isValidUuid(id) ? await fetchPublicYardym(id) : null
      if (reqRow) {
        spec = {
          type: 'yardym',
          urgent: reqRow.urgency === 'urgent',
          categoryLabel: YARDYM_CATEGORY_LABELS[reqRow.type] || 'Взаимопомощь',
          title: reqRow.title || 'Обращение за помощью',
          description: reqRow.description || '',
          district: reqRow.location || '',
          responsesCount: Number(reqRow.responses_count ?? 0),
          fundVerified: Boolean(reqRow.fund_verified),
          photoReportsCount: Number(reqRow.photo_reports_count ?? 0),
          domainLabel: 'oraza.ru/micro-yardym',
        }
      } else {
        spec = { type: 'default', ...SECTION_OG_META['micro-yardym'], domainLabel: 'oraza.ru/micro-yardym' }
      }
    } else {
      const section = getQueryParam(req, 'section').trim().toLowerCase() || 'home'
      const meta = SECTION_OG_META[section] || SECTION_OG_META.home
      spec = {
        type: 'default',
        ...meta,
        domainLabel: section === 'home' ? 'oraza.ru' : `oraza.ru/${section}`,
      }
    }

    const png = renderOgCardPng(spec)
    res.statusCode = 200
    res.setHeader('Content-Type', 'image/png')
    res.setHeader('Cache-Control', cacheControl)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.end(png)
  } catch {
    // Ultimate safe fallback
    const fallback = renderOgCardPng({ type: 'default', ...SECTION_OG_META.home })
    res.statusCode = 200
    res.setHeader('Content-Type', 'image/png')
    res.setHeader('Cache-Control', 'public, s-maxage=300')
    res.end(fallback)
  }
}
