import { useNavigate } from 'react-router-dom'
import { ChevronDown, ChevronRight, MapPin, Heart, AlertCircle, Share2, Check, Users } from 'lucide-react'
import { useEthnoEvents } from '../hooks/useEthnoEvents'
import { useTodayPrayers, usePrayerCompletions } from '../hooks/usePrayerTimes'
import { useSelectedCity } from '../hooks/useSelectedCity'
import { useHelpRequests } from '../hooks/useHelpRequests'
import { useMeetings, useMeetingAttendeePreview } from '../hooks/useMeetings'
import { useAuth } from '../hooks/useAuth'
import { useFeatureToggles } from '../hooks/useFeatureToggles'
import {
  OBLIGATORY_PRAYER_KEYS,
  PrayerKey,
  getHijriDateForDateKey,
  getNextPrayerInfo,
} from '../lib/prayerEngine'
import { format } from 'date-fns'
import { getDateFnsLocale } from '../lib/dateLocales'
import { pickLocalizedText } from '../lib/crhTranslit'
import PwaInstallPrompt from '../components/PwaInstallPrompt'
import SectionTabs from '../components/SectionTabs'
import PrayerCountdown from '../components/PrayerCountdown'
import CityPickerDialog from '../components/CityPickerDialog'
import RamadanHomeBanner from '../components/RamadanHomeBanner'
import { VerifiedFundBadge, PhotoReportBadge } from '../components/TrustBadges'
import { formatVillageDisplayName, getVillageById } from '../data/villages'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { useSeoMeta } from '../hooks/useSeoMeta'
import { STATIC_SEO_ROUTES } from '../lib/seo'

function parseDateOnly(dateStr: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr)
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0)
  return new Date(dateStr)
}

export default function Home() {
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()
  const homeSeo = STATIC_SEO_ROUTES['/']
  useSeoMeta({
    title: homeSeo.title,
    description: homeSeo.description,
    canonicalPath: homeSeo.path,
    ogImage: homeSeo.ogImage,
  })
  const { user } = useAuth()
  const { featureToggles } = useFeatureToggles()
  const { upcoming } = useEthnoEvents()
  const { city, selectPresetCity, detectGeolocation, detecting } = useSelectedCity()
  const [dayKey, setDayKey] = useState<string | undefined>(undefined)
  const [cityDialogOpen, setCityDialogOpen] = useState(false)
  const { todayDateStr, todayDate, todayPrayers, tomorrowPrayers } = useTodayPrayers(city, dayKey)
  const { completed, toggle } = usePrayerCompletions(user?.id ?? null, todayDateStr)
  const { urgent } = useHelpRequests()
  const { meetings } = useMeetings(user?.id)

  const upcomingEvents = useMemo(() => upcoming(3), [upcoming])
  const urgentHelp = useMemo(() => urgent[0], [urgent])
  const upcomingMeeting = useMemo(() => meetings[0], [meetings])
  const attendeePreview = useMeetingAttendeePreview(upcomingMeeting?.id)
  const hijri = useMemo(
    () => getHijriDateForDateKey(todayDateStr),
    [todayDateStr]
  )
  const [activeNext, setActiveNext] = useState<{ nextKey: PrayerKey; isTomorrow: boolean }>(() => {
    const info = getNextPrayerInfo(todayPrayers, tomorrowPrayers, new Date())
    return { nextKey: info.nextKey, isTomorrow: info.isTomorrow }
  })

  useEffect(() => {
    const info = getNextPrayerInfo(todayPrayers, tomorrowPrayers, new Date())
    setActiveNext((prev) =>
      prev.nextKey === info.nextKey && prev.isTomorrow === info.isTomorrow
        ? prev
        : { nextKey: info.nextKey, isTomorrow: info.isTomorrow }
    )
  }, [todayPrayers, tomorrowPrayers])

  const handleNextPrayerChange = useCallback((nextKey: PrayerKey, isTomorrow: boolean) => {
    setActiveNext((prev) =>
      prev.nextKey === nextKey && prev.isTomorrow === isTomorrow ? prev : { nextKey, isTomorrow }
    )
  }, [])

  const dateLocale = getDateFnsLocale(i18n.language)
  const cityDisplayName = pickLocalizedText(city.nameRu, city.nameCrh, i18n.language)
  const hijriText = pickLocalizedText(hijri.formattedRu, hijri.formattedCrh, i18n.language)

  const handleShare = async () => {
    const shareData = {
      title: t('home.title'),
      text: t('home.subtitle') + t('home.share_text_extra'),
      url: window.location.origin,
    }
    if (navigator.share) {
      try {
        await navigator.share(shareData)
      } catch {
        // User canceled native share sheet
      }
    } else {
      try {
        await navigator.clipboard.writeText(window.location.origin)
        toast.success(t('home.share_alert'))
      } catch {
        toast.error(t('common.error'))
      }
    }
  }

  return (
    <div className="animate-fade-in pb-8">
      
      {/* PWA Install Prompt */}
      <PwaInstallPrompt />

      <SectionTabs />

      {/* Prayer Card */}
      <div className="px-4 mt-6 mb-6">
        <div className="bg-emerald-600 rounded-3xl p-4 sm:p-5 text-white shadow-lg shadow-emerald-100 relative overflow-hidden">
          {/* Background Pattern */}
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-16 -mt-16 blur-2xl" />

          {/* Top row: city selector + Gregorian & Hijri dates */}
          <div className="flex justify-between items-start gap-2 mb-4 relative z-10">
            <button
              type="button"
              onClick={() => setCityDialogOpen(true)}
              className="inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 transition-colors rounded-full px-3 py-1.5 text-left min-w-0 max-w-[55%]"
            >
              <MapPin className="w-3.5 h-3.5 flex-shrink-0 text-emerald-100" />
              <span className="text-xs font-semibold truncate">{cityDisplayName}</span>
              <ChevronDown className="w-3.5 h-3.5 flex-shrink-0 opacity-80" />
            </button>
            <div className="text-right flex-shrink-0">
              <div className="text-xs sm:text-sm font-semibold capitalize leading-tight">
                {format(todayDate, 'd MMMM', { locale: dateLocale })}
              </div>
              <div className="text-[10px] text-emerald-100/90 leading-tight mt-0.5">
                {hijriText}
              </div>
            </div>
          </div>

          {/* Middle row: live countdown */}
          <div className="mb-4 relative z-10">
            <PrayerCountdown
              today={todayPrayers}
              tomorrow={tomorrowPrayers}
              timeZone={city.timeZone}
              variant="hero"
              onDayChange={setDayKey}
              onNextPrayerChange={handleNextPrayerChange}
            />
          </div>

          {/* Bottom row: all 5 obligatory prayers */}
          <div className="grid grid-cols-5 gap-1.5 relative z-10">
            {OBLIGATORY_PRAYER_KEYS.map((prayerKey) => {
              const time = todayPrayers[prayerKey]
              const isCompleted = completed.includes(prayerKey)
              const isNext = !activeNext.isTomorrow && activeNext.nextKey === prayerKey
              return (
                <button
                  key={prayerKey}
                  type="button"
                  onClick={() => (user ? toggle(prayerKey) : navigate('/prayer-times'))}
                  className={`rounded-2xl px-1 py-2.5 text-center border transition-all relative min-w-0 ${
                    isCompleted
                      ? 'bg-emerald-400/30 border-emerald-200/60'
                      : isNext
                        ? 'bg-white/25 border-white/50 shadow-sm'
                        : 'bg-white/10 border-white/10 hover:bg-white/20'
                  }`}
                >
                  {isCompleted && (
                    <div className="absolute -top-1.5 -right-1 w-4 h-4 bg-emerald-300 rounded-full border-2 border-emerald-600 flex items-center justify-center shadow-sm">
                      <Check className="w-2.5 h-2.5 text-emerald-950 stroke-[3]" />
                    </div>
                  )}
                  <div className="text-[9px] sm:text-[10px] opacity-85 uppercase tracking-wide mb-1 font-medium truncate">
                    {t(`namaz.${prayerKey}`)}
                  </div>
                  <div className="text-xs sm:text-sm font-bold tabular-nums leading-none">
                    {time || '--:--'}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Link to full schedule & Qibla */}
          <button
            type="button"
            onClick={() => navigate('/prayer-times')}
            className="mt-3 w-full flex items-center justify-between pt-2.5 border-t border-white/15 text-xs text-emerald-50 hover:text-white transition-colors relative z-10"
          >
            <span className="font-medium">{t('namaz.title')} · {t('namaz.tab_qibla')}</span>
            <ChevronRight className="w-4 h-4 opacity-80" />
          </button>
        </div>
      </div>

      {featureToggles.ramadan && (
        <RamadanHomeBanner
          city={city}
          todayDateStr={todayDateStr}
          todayPrayers={todayPrayers}
          tomorrowPrayers={tomorrowPrayers}
        />
      )}

      {/* Urgent help */}
      {featureToggles.yardym && urgentHelp && (
        <div className="px-4 pt-6">
          <button onClick={() => navigate(`/yardym/${urgentHelp.id}`)} className="w-full bg-rose-50 border border-rose-100 rounded-2xl p-5 text-left touch-feedback shadow-sm hover:border-rose-200 transition-colors">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 bg-rose-100 rounded-full flex items-center justify-center">
                <AlertCircle className="w-5 h-5 text-rose-500" />
              </div>
              <span className="text-xs font-bold text-rose-600 uppercase tracking-widest">{t('home.urgent_help')}</span>
            </div>
            <h3 className="font-bold text-gray-900 text-lg leading-tight">{urgentHelp.title}</h3>
            <p className="text-sm text-gray-500 mt-2 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5" />
              {urgentHelp.location}
            </p>
            <div className="mt-4 bg-rose-500 text-white text-center py-3 rounded-xl text-sm font-bold shadow-md shadow-rose-200 active:scale-[0.98] transition-transform">
              {t('home.i_can_help')} →
            </div>
          </button>
        </div>
      )}

      {/* Upcoming event */}
      {featureToggles.calendar && upcomingEvents.length > 0 && (
        <div className="px-4 pt-6">
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="font-bold text-gray-900 text-lg">{t('home.upcoming_event')}</span>
            <button onClick={() => navigate('/ethno-calendar')} className="text-emerald-600 text-sm font-semibold flex items-center gap-0.5 hover:underline">
              {t('home.all')} <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          {upcomingEvents.map(event => {
            const d = parseDateOnly(event.event_date)
            return (
              <button key={event.id} onClick={() => navigate('/ethno-calendar')}
                className="w-full bg-white rounded-2xl p-4 shadow-sm border border-gray-100 text-left touch-feedback hover:border-emerald-100 transition-colors">
                <div className="flex items-center gap-5">
                  <div className="text-center flex-shrink-0 w-14 py-2 bg-emerald-50 rounded-xl border border-emerald-100">
                    <div className="text-2xl font-black text-emerald-600 leading-none">{d.getDate()}</div>
                    <div className="text-[10px] text-emerald-600 font-bold uppercase tracking-tighter mt-1">{format(d, 'MMMM', { locale: dateLocale })}</div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-gray-900 leading-snug">{pickLocalizedText(event.title, event.title_crh, i18n.language)}</p>
                    <p className="text-xs text-gray-500 mt-1 line-clamp-1">{pickLocalizedText(event.description || '', event.description_crh, i18n.language)}</p>
                  </div>
                  <ChevronRight className="w-5 h-5 text-gray-300 flex-shrink-0" />
                </div>
              </button>
            )
          })}
        </div>
      )}

      {/* Upcoming meeting */}
      {featureToggles.meetings && upcomingMeeting && (
        <div className="px-4 pt-6">
          <div className="flex items-center justify-between mb-3 px-1">
            <span className="font-bold text-gray-900 text-lg">{t('home.village_meetings')}</span>
            <button onClick={() => navigate('/village-meetings')} className="text-emerald-600 text-sm font-semibold flex items-center gap-0.5 hover:underline">
              {t('home.all')} <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <button onClick={() => navigate(`/meetings/${upcomingMeeting.id}`)}
            className="w-full bg-white rounded-2xl p-5 shadow-sm border border-gray-100 text-left touch-feedback hover:border-emerald-100 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div>
                <h3 className="font-bold text-gray-900 text-lg leading-tight">
                  {(() => {
                    const linked = getVillageById(upcomingMeeting.village_id)
                    return linked
                      ? formatVillageDisplayName(linked, i18n.language)
                      : pickLocalizedText(upcomingMeeting.village, upcomingMeeting.village_crh, i18n.language)
                  })()}
                </h3>
                <p className="text-xs text-emerald-600 font-bold mt-1 uppercase tracking-wider">{t('home.organizer')}: {upcomingMeeting.organizer}</p>
                {(upcomingMeeting.fund_verified || (upcomingMeeting.photo_reports_count ?? 0) > 0) && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <VerifiedFundBadge verified={upcomingMeeting.fund_verified} />
                    <PhotoReportBadge count={upcomingMeeting.photo_reports_count} />
                  </div>
                )}
              </div>
              <div className="bg-amber-50 text-amber-700 text-[10px] font-bold px-2.5 py-1 rounded-full border border-amber-100 uppercase tracking-wider whitespace-nowrap ml-2">
                {format(parseDateOnly(upcomingMeeting.meeting_date), 'd MMMM', { locale: dateLocale })}
              </div>
            </div>
            {upcomingMeeting.location && (
              <div className="flex items-center gap-1.5 text-gray-500 text-sm mb-4">
                <MapPin className="w-4 h-4 text-rose-400 flex-shrink-0" />
                <span className="truncate">{upcomingMeeting.location}</span>
              </div>
            )}
            {upcomingMeeting.fund_purpose && (
              <div className="mt-2 bg-gray-50 rounded-xl p-3 border border-gray-100">
                <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">
                  <span>{t('home.fund_collecting')}: {upcomingMeeting.fund_purpose}</span>
                  {upcomingMeeting.fund_progress != null && (
                    <span className="text-emerald-600">{upcomingMeeting.fund_progress}%</span>
                  )}
                </div>
                {upcomingMeeting.fund_progress != null && (
                  <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full shadow-sm" style={{ width: `${upcomingMeeting.fund_progress}%` }} />
                  </div>
                )}
              </div>
            )}
            <div className="mt-4 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs text-gray-500">
                <div className="flex -space-x-2 mr-1">
                  {attendeePreview.length > 0 ? (
                    attendeePreview.map(attendee => (
                      <div
                        key={attendee.id}
                        className="w-6 h-6 rounded-full border-2 border-white bg-emerald-100 flex items-center justify-center text-[10px] font-bold text-emerald-700 overflow-hidden"
                        title={attendee.name}
                      >
                        {attendee.avatar_url ? (
                          <img
                            src={attendee.avatar_url}
                            alt={attendee.name}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <span>{attendee.name[0]?.toUpperCase() || 'U'}</span>
                        )}
                      </div>
                    ))
                  ) : (
                    <div className="w-6 h-6 rounded-full border-2 border-white bg-gray-100 flex items-center justify-center text-gray-400">
                      <Users className="w-3.5 h-3.5" />
                    </div>
                  )}
                </div>
                <span className="font-medium">+{upcomingMeeting.attendees_count ?? 0} {t('home.attendees')}</span>
              </div>
              <span className="text-xs font-bold text-emerald-600">{t('home.details')} →</span>
            </div>
          </button>
        </div>
      )}

      {/* Quick nav cards */}
      <div className="px-4 pt-8">
        <p className="font-bold text-gray-900 text-lg mb-4 px-1">{t('nav.sections')}</p>
        <div className="grid grid-cols-2 gap-4">
          {[
            { path: '/village-meetings', emoji: '🏘️', title: t('sections.meetings'),   sub: t('sections.meetings_sub'), show: featureToggles.meetings, color: 'bg-blue-50' },
            { path: '/micro-yardym',     emoji: '🤝', title: t('sections.yardym'),     sub: t('sections.yardym_sub'), show: featureToggles.yardym, color: 'bg-emerald-50' },
            { path: '/ethno-calendar',   emoji: '📅', title: t('sections.ethno_calendar'), sub: t('sections.calendar_sub'), show: featureToggles.calendar, color: 'bg-amber-50' },
            { path: '/rituals',          emoji: '📖', title: t('sections.rituals'),    sub: t('sections.rituals_sub'), show: featureToggles.rituals, color: 'bg-purple-50' },
          ].filter(item => item.show).map(({ path, emoji, title, sub, color }) => (
            <button key={path} onClick={() => navigate(path)}
              className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 text-left touch-feedback hover:border-emerald-200 transition-all hover:shadow-md group">
              <div className={`w-12 h-12 ${color} rounded-xl flex items-center justify-center text-2xl mb-4 group-hover:scale-110 transition-transform`}>{emoji}</div>
              <p className="font-bold text-gray-900 text-sm">{title}</p>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mt-1">{sub}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Share Block */}
      <div className="px-4 pt-8">
        <button onClick={handleShare} className="w-full bg-indigo-50 border border-indigo-100 rounded-2xl p-5 text-left touch-feedback flex items-center gap-5 hover:bg-indigo-100 transition-all shadow-sm">
          <div className="w-14 h-14 bg-white rounded-2xl flex items-center justify-center flex-shrink-0 shadow-sm">
            <Share2 className="w-7 h-7 text-indigo-600" />
          </div>
          <div>
            <h3 className="font-bold text-indigo-900 text-lg">{t('home.share_title')}</h3>
            <p className="text-xs text-indigo-700 mt-1 leading-relaxed font-medium">{t('home.share_desc')}</p>
          </div>
        </button>
      </div>

      {/* Support Block */}
      <div className="px-4 pt-8">
        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 rounded-3xl p-6 text-white shadow-xl relative overflow-hidden">
          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-white/20 backdrop-blur-md rounded-xl flex items-center justify-center">
                <Heart className="w-6 h-6 text-white" />
              </div>
              <h3 className="font-black text-xl tracking-tight">{t('home.support')}</h3>
            </div>
            <p className="text-sm text-emerald-50 mb-6 leading-relaxed font-medium opacity-90">
              {t('home.support_desc')}
            </p>
            <button onClick={() => navigate('/support')} className="bg-white text-emerald-700 font-black py-3.5 px-6 rounded-2xl text-sm hover:bg-emerald-50 transition-all w-full text-center touch-feedback shadow-lg active:scale-[0.98]">
              {t('home.support_button')}
            </button>
          </div>
          <div className="absolute -bottom-10 -right-10 w-48 h-48 bg-white opacity-10 rounded-full blur-3xl"></div>
          <div className="absolute -top-10 -left-10 w-32 h-32 bg-emerald-400 opacity-20 rounded-full blur-2xl"></div>
        </div>
      </div>

      <CityPickerDialog
        open={cityDialogOpen}
        onOpenChange={setCityDialogOpen}
        selectedCity={city}
        onSelectCity={selectPresetCity}
        onDetectGeolocation={detectGeolocation}
        detecting={detecting}
      />

    </div>
  )
}
