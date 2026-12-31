import { renderOgCardPng } from './_lib/ogRenderer.js'
import {
  calculateCityPrayerTimes,
  formatRussianDateFromKey,
  getCityById,
  getTodayDateKeySimferopol,
} from './_lib/prayerCalc.js'
import {
  fetchPublicMaster,
  fetchPublicMeeting,
  fetchPublicVillageMembersCount,
  fetchPublicYardym,
  isValidUuid,
} from './_lib/supabasePublic.js'
import { getDistrictMetaById, getVillageMetaById } from './_lib/villagesMeta.js'
import {
  formatShortRuDate,
  MASTER_CATEGORY_LABELS,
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

const RAMADAN_SEASONS = [
  { hijriYear: 1447, gregorianYear: 2026, startDate: '2026-02-19', daysCount: 29 },
  { hijriYear: 1448, gregorianYear: 2027, startDate: '2027-02-08', daysCount: 30 },
  { hijriYear: 1449, gregorianYear: 2028, startDate: '2028-01-28', daysCount: 30 },
  { hijriYear: 1450, gregorianYear: 2029, startDate: '2029-01-16', daysCount: 30 },
]

function dateKeyToUtcMs(dateStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr ?? ''))
  if (!m) return Date.now()
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
}

function getRamadanCardMeta(dateKey) {
  const nowMs = dateKeyToUtcMs(dateKey)
  for (const s of RAMADAN_SEASONS) {
    const startMs = dateKeyToUtcMs(s.startDate)
    const endMs = startMs + (s.daysCount - 1) * 86_400_000
    if (nowMs <= endMs) {
      if (nowMs >= startMs) {
        const dayNumber = Math.round((nowMs - startMs) / 86_400_000) + 1
        return { season: s, phase: 'during', dayNumber, daysLeft: 0 }
      }
      const daysLeft = Math.max(0, Math.round((startMs - nowMs) / 86_400_000))
      return { season: s, phase: 'before', dayNumber: null, daysLeft }
    }
  }
  const fallback = RAMADAN_SEASONS[1]
  return { season: fallback, phase: 'before', dayNumber: null, daysLeft: 0 }
}

export default async function handler(req, res) {
  const type = getQueryParam(req, 'type').trim().toLowerCase() || 'default'
  const isDownload = getQueryParam(req, 'download').trim() === '1'

  try {
    let spec
    let cacheControl = 'public, s-maxage=3600, stale-while-revalidate=86400'
    let filename = 'oraza-card.png'

    if (type === 'ramadan') {
      const cityId = getQueryParam(req, 'city').trim().toLowerCase()
      const city = getCityById(cityId) || getCityById('simferopol')
      const dateKey = getTodayDateKeySimferopol()
      const times = calculateCityPrayerTimes(dateKey, city)
      const meta = getRamadanCardMeta(dateKey)
      cacheControl = 'public, s-maxage=1800, stale-while-revalidate=7200'
      filename = `oraza-ramadan-${city.id}.png`
      spec = {
        type: 'ramadan',
        cityRu: city.nameRu,
        cityCrh: city.nameCrh,
        dateLabel: formatRussianDateFromKey(dateKey),
        suhurTime: times.fajr,
        iftarTime: times.maghrib,
        gregorianYear: meta.season.gregorianYear,
        hijriYear: meta.season.hijriYear,
        phase: meta.phase,
        dayNumber: meta.dayNumber,
        daysCount: meta.season.daysCount,
        daysLeft: meta.daysLeft,
        domainLabel: 'oraza.ru/ramadan',
      }
    } else if (type === 'city') {
      const cityId = getQueryParam(req, 'city').trim().toLowerCase()
      const city = getCityById(cityId) || getCityById('simferopol')
      const dateKey = getTodayDateKeySimferopol()
      const times = calculateCityPrayerTimes(dateKey, city)
      cacheControl = 'public, s-maxage=1800, stale-while-revalidate=7200'
      filename = `oraza-namaz-${city.id}.png`
      spec = {
        type: 'city',
        cityRu: city.nameRu,
        cityCrh: city.nameCrh,
        dateLabel: formatRussianDateFromKey(dateKey),
        times,
        domainLabel: `oraza.ru/prayer-times/${city.id}`,
      }
    } else if (type === 'village') {
      const villageId = getQueryParam(req, 'id').trim().toLowerCase()
      const village = getVillageMetaById(villageId)
      cacheControl = 'public, s-maxage=1800, stale-while-revalidate=7200'
      if (village) {
        const district = getDistrictMetaById(village.districtId)
        const membersCount = await fetchPublicVillageMembersCount(village.id)
        const histRu = village.historicalRu || village.nameRu
        const title = village.historicalCrh && village.historicalCrh !== histRu
          ? `${histRu} · ${village.historicalCrh}`
          : histRu
        const subtitle = village.nameRu && village.nameRu.toLowerCase() !== histRu.toLowerCase()
          ? `Современное название: ${village.nameRu}`
          : ''
        filename = `oraza-village-${village.id.replace(/[^a-z0-9-]/gi, '')}.png`
        spec = {
          type: 'village',
          title,
          subtitle,
          districtName: district?.nameRu || '',
          membersCount,
          domainLabel: 'oraza.ru/village-meetings',
        }
      } else {
        spec = { type: 'default', ...SECTION_OG_META['village-meetings'], domainLabel: 'oraza.ru/village-meetings' }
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
    } else if (type === 'master') {
      const id = getQueryParam(req, 'id').trim()
      const master = isValidUuid(id) ? await fetchPublicMaster(id) : null
      if (master) {
        spec = {
          type: 'master',
          categoryLabel: MASTER_CATEGORY_LABELS[master.category] || 'Мастер сообщества',
          title: master.title || 'Мастер сообщества',
          description: master.description || '',
          city: master.city || '',
          priceHint: master.price_hint || '',
          isVerified: Boolean(master.is_verified),
          halalVerified: Boolean(master.halal_verified),
          isFounder: Boolean(master.is_founder),
          ratingAvg: master.rating_avg != null ? Number(master.rating_avg) : 0,
          reviewsCount: Number(master.reviews_count ?? 0),
          photosCount: Number(master.photos_count ?? 0),
          domainLabel: 'oraza.ru/masters',
        }
      } else {
        spec = { type: 'default', ...SECTION_OG_META.masters, domainLabel: 'oraza.ru/masters' }
      }
    } else {
      const section = getQueryParam(req, 'section').trim().toLowerCase() || 'home'
      const safeSection = Object.prototype.hasOwnProperty.call(SECTION_OG_META, section) ? section : 'home'
      const meta = SECTION_OG_META[safeSection]
      spec = {
        type: 'default',
        ...meta,
        domainLabel: safeSection === 'home' ? 'oraza.ru' : `oraza.ru/${safeSection}`,
      }
    }

    const png = renderOgCardPng(spec)
    res.statusCode = 200
    res.setHeader('Content-Type', 'image/png')
    res.setHeader('Cache-Control', cacheControl)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (isDownload && (type === 'ramadan' || type === 'city' || type === 'village')) {
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
    }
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
