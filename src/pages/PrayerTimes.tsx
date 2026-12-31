import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Check,
  Clock,
  Compass,
  Flag,
  ImageDown,
  MapPin,
  Moon,
  Share2,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react'
import { format, addDays, subDays } from 'date-fns'
import { toast } from 'sonner'
import { getDateFnsLocale } from '../lib/dateLocales'
import { pickLocalizedText } from '../lib/crhTranslit'
import { CRIMEAN_CITIES, getCityById, resolveCity } from '../data/cities'
import { buildCitySeoMeta, SITE_ORIGIN, STATIC_SEO_ROUTES } from '../lib/seo'
import { useSeoMeta } from '../hooks/useSeoMeta'
import {
  usePrayerTimesForDate,
  usePrayerCompletions,
  useTodayPrayers,
} from '../hooks/usePrayerTimes'
import { useSelectedCity } from '../hooks/useSelectedCity'
import { useAuth } from '../hooks/useAuth'
import { useFeatureToggles } from '../hooks/useFeatureToggles'
import { reachGoal } from '../lib/analytics'
import {
  ALL_PRAYER_KEYS,
  PRAYER_ARABIC,
  PrayerKey,
  dateKeyToMiddayDate,
  getHijriDateForDateKey,
  getNextPrayerInfo,
} from '../lib/prayerEngine'
import PrayerCountdown from '../components/PrayerCountdown'
import CityPickerDialog from '../components/CityPickerDialog'
import QiblaCompass from '../components/QiblaCompass'
import MonthlyPrayerTable from '../components/MonthlyPrayerTable'
import ReportIssueDialog from '../components/ReportIssueDialog'
import { Button } from '../components/ui/button'

type ActiveTab = 'schedule' | 'month' | 'qibla'

function PrayerTimes() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { cityId: routeCityId } = useParams<{ cityId?: string }>()
  const currentLocale = getDateFnsLocale(i18n.language)

  const { user } = useAuth()
  const { featureToggles } = useFeatureToggles()
  const { city: storedCity, selectPresetCity, detectGeolocation, detecting } = useSelectedCity()

  const normalizedRouteCityId = routeCityId?.trim().toLowerCase()
  const routeCityOption = normalizedRouteCityId ? getCityById(normalizedRouteCityId) : undefined
  const isInvalidRouteCity = Boolean(normalizedRouteCityId && !routeCityOption)
  const prevRouteCityIdRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    if (!routeCityOption) {
      prevRouteCityIdRef.current = undefined
      return
    }
    if (prevRouteCityIdRef.current === routeCityOption.id) return
    prevRouteCityIdRef.current = routeCityOption.id
    reachGoal('city_seo_page_viewed', { city: routeCityOption.id })
    if (storedCity.id !== routeCityOption.id) {
      selectPresetCity(routeCityOption.id)
    }
  }, [routeCityOption, selectPresetCity, storedCity.id])

  const city = useMemo(
    () =>
      routeCityOption && storedCity.id === routeCityOption.id
        ? resolveCity({ type: 'preset', cityId: routeCityOption.id })
        : routeCityOption && prevRouteCityIdRef.current !== routeCityOption.id
          ? resolveCity({ type: 'preset', cityId: routeCityOption.id })
          : storedCity,
    [routeCityOption, storedCity]
  )

  const seoMeta = useMemo(() => {
    if (routeCityOption) {
      return buildCitySeoMeta(routeCityOption)
    }
    const base = STATIC_SEO_ROUTES['/prayer-times']
    return {
      title: base.title,
      description: base.description,
      canonicalPath: base.path,
      ogImage: base.ogImage,
    }
  }, [routeCityOption])
  useSeoMeta(seoMeta)

  const [dayKey, setDayKey] = useState<string | undefined>(undefined)
  const { todayDateStr, todayPrayers, tomorrowPrayers } = useTodayPrayers(city, dayKey)

  const [selectedDate, setSelectedDate] = useState<Date>(() => dateKeyToMiddayDate(todayDateStr))
  const [activeTab, setActiveTab] = useState<ActiveTab>('schedule')
  const [cityDialogOpen, setCityDialogOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)

  const { prayers } = usePrayerTimesForDate(selectedDate, city)
  const { completed, toggle } = usePrayerCompletions(user?.id ?? null, selectedDate)

  const selectedDateStr = format(selectedDate, 'yyyy-MM-dd')
  const isToday = selectedDateStr === todayDateStr
  const cityDisplayName = pickLocalizedText(city.nameRu, city.nameCrh, i18n.language)

  const hijri = useMemo(
    () => getHijriDateForDateKey(selectedDateStr),
    [selectedDateStr]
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

  const handleDayChange = useCallback(
    (newDayKey: string) => {
      setDayKey(newDayKey)
      setSelectedDate((prev) =>
        format(prev, 'yyyy-MM-dd') === todayDateStr ? dateKeyToMiddayDate(newDayKey) : prev
      )
    },
    [todayDateStr]
  )

  const navigateDate = (dir: 'prev' | 'next') =>
    setSelectedDate((prev) => (dir === 'prev' ? subDays(prev, 1) : addDays(prev, 1)))

  const handleGoToday = () => setSelectedDate(dateKeyToMiddayDate(todayDateStr))

  const handleSelectCity = useCallback(
    (newCityId: string) => {
      selectPresetCity(newCityId)
      if (normalizedRouteCityId) {
        navigate(`/prayer-times/${newCityId}`, { replace: true })
      }
    },
    [navigate, normalizedRouteCityId, selectPresetCity]
  )

  const handleDetectGeolocation = useCallback(async () => {
    const result = await detectGeolocation()
    if (result.ok && normalizedRouteCityId) {
      if (result.snappedCity) {
        navigate(`/prayer-times/${result.snappedCity.id}`, { replace: true })
      } else {
        navigate('/prayer-times', { replace: true })
      }
    }
    return result
  }, [detectGeolocation, navigate, normalizedRouteCityId])

  const handleShareSchedule = async () => {
    const sharePath = city.isGeolocation ? '/prayer-times' : `/prayer-times/${city.id}`
    const shareUrl = `${SITE_ORIGIN}${sharePath}`
    const dateLabel = format(selectedDate, 'd MMMM yyyy', { locale: currentLocale })
    const summary = [
      `${t('namaz.title')} — ${cityDisplayName} (${dateLabel})`,
      `${t('namaz.fajr')}: ${prayers.fajr}`,
      `${t('namaz.sunrise')}: ${prayers.sunrise}`,
      `${t('namaz.dhuhr')}: ${prayers.dhuhr}`,
      `${t('namaz.asr')}: ${prayers.asr}`,
      `${t('namaz.maghrib')}: ${prayers.maghrib}`,
      `${t('namaz.isha')}: ${prayers.isha}`,
      shareUrl,
    ].join('\n')

    reachGoal('prayer_schedule_shared', { city: city.id })

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${t('namaz.title')} — ${cityDisplayName}`,
          text: summary,
          url: shareUrl,
        })
        return
      } catch {
        // User canceled share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(summary)
      toast.success(t('namaz.share_copied'))
    } catch {
      toast.error(t('common.error'))
    }
  }

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab)
    if (tab === 'qibla') {
      reachGoal('qibla_opened', { city: city.id })
    } else if (tab === 'month') {
      reachGoal('prayer_month_opened', { city: city.id })
    }
  }

  const handleSelectMonthDate = useCallback((dateKey: string) => {
    setSelectedDate(dateKeyToMiddayDate(dateKey))
    setActiveTab('schedule')
  }, [])

  if (isInvalidRouteCity) {
    return <Navigate to="/prayer-times" replace />
  }

  const getPrayerIcon = (key: PrayerKey) => {
    switch (key) {
      case 'fajr':
        return <Sunrise className="w-5 h-5" />
      case 'sunrise':
        return <Sun className="w-5 h-5" />
      case 'dhuhr':
        return <Sun className="w-5 h-5" />
      case 'asr':
        return <Sun className="w-5 h-5" />
      case 'maghrib':
        return <Sunset className="w-5 h-5" />
      case 'isha':
        return <Moon className="w-5 h-5" />
      default:
        return <Clock className="w-5 h-5" />
    }
  }

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50 pb-20">
      {/* Top city bar & tabs */}
      <div className="no-print bg-white px-4 pt-3 pb-3 border-b border-gray-200 space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCityDialogOpen(true)}
            className="flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-gray-50 hover:bg-gray-100 border border-gray-200 transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0">
              <MapPin className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span className="text-sm font-semibold text-gray-900 truncate">{cityDisplayName}</span>
            </div>
            <span className="text-xs font-semibold text-emerald-600 flex-shrink-0">
              {t('namaz.change_city')}
            </span>
          </button>
          <button
            type="button"
            onClick={handleShareSchedule}
            title={t('namaz.share')}
            aria-label={t('namaz.share')}
            className="h-[38px] w-[38px] flex-shrink-0 flex items-center justify-center rounded-xl bg-gray-50 hover:bg-emerald-50 border border-gray-200 text-gray-600 hover:text-emerald-700 transition-colors"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <a
            href={`/api/og?type=city&city=${city.isGeolocation ? 'simferopol' : city.id}&download=1`}
            download={`oraza-namaz-${city.isGeolocation ? 'simferopol' : city.id}.png`}
            target="_blank"
            rel="noopener noreferrer"
            title={t('namaz.download_card')}
            aria-label={t('namaz.download_card')}
            className="h-[38px] w-[38px] flex-shrink-0 flex items-center justify-center rounded-xl bg-gray-50 hover:bg-emerald-50 border border-gray-200 text-gray-600 hover:text-emerald-700 transition-colors"
          >
            <ImageDown className="w-4 h-4" />
          </a>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 bg-gray-100 rounded-xl">
          <button
            type="button"
            onClick={() => handleTabChange('schedule')}
            className={`flex items-center justify-center gap-1 py-2 px-1 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
              activeTab === 'schedule'
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="truncate">{t('namaz.tab_schedule')}</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('month')}
            className={`flex items-center justify-center gap-1 py-2 px-1 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
              activeTab === 'month'
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="truncate">{t('namaz.tab_month')}</span>
          </button>
          <button
            type="button"
            onClick={() => handleTabChange('qibla')}
            className={`flex items-center justify-center gap-1 py-2 px-1 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
              activeTab === 'qibla'
                ? 'bg-white text-emerald-700 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Compass className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="truncate">{t('namaz.tab_qibla')}</span>
          </button>
        </div>

        {featureToggles.ramadan && (
          <button
            type="button"
            onClick={() => navigate('/ramadan')}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 text-emerald-800 transition-colors"
          >
            <span className="flex items-center gap-2 text-xs font-semibold truncate">
              <Moon className="w-3.5 h-3.5 text-emerald-700 flex-shrink-0" />
              <span className="truncate">{t('ramadan.prayer_shortcut')}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          </button>
        )}
      </div>

      {activeTab === 'schedule' ? (
        <>
          {/* Date switcher */}
          <div className="bg-white px-4 py-3 border-b border-gray-200">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => navigateDate('prev')}
                className="p-2 hover:bg-gray-100 rounded-lg touch-feedback flex-shrink-0"
                aria-label={t('common.back')}
              >
                <ChevronLeft className="w-5 h-5 text-gray-600" />
              </button>
              <div className="text-center min-w-0">
                <div className="font-semibold text-gray-800">
                  {format(selectedDate, 'd MMMM yyyy', { locale: currentLocale })}
                </div>
                <div className="text-xs text-gray-500 capitalize">
                  {format(selectedDate, 'EEEE', { locale: currentLocale })}
                  {isToday && (
                    <span className="text-emerald-600 ml-1 normal-case">
                      ({t('namaz.today')})
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-emerald-700 font-medium mt-0.5">
                  {pickLocalizedText(hijri.formattedRu, hijri.formattedCrh, i18n.language)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigateDate('next')}
                className="p-2 hover:bg-gray-100 rounded-lg touch-feedback flex-shrink-0"
              >
                <ChevronRight className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            {!isToday && (
              <div className="mt-2.5 flex justify-center">
                <button
                  type="button"
                  onClick={handleGoToday}
                  className="text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1 rounded-full transition-colors"
                >
                  {t('namaz.go_today')}
                </button>
              </div>
            )}
          </div>

          <div className="p-4 space-y-3">
            {isToday && (
              <PrayerCountdown
                today={todayPrayers}
                tomorrow={tomorrowPrayers}
                timeZone={city.timeZone}
                variant="compact"
                onDayChange={handleDayChange}
                onNextPrayerChange={handleNextPrayerChange}
              />
            )}

            {ALL_PRAYER_KEYS.map((prayerKey) => {
              const time = prayers[prayerKey]
              const isCompleted = completed.includes(prayerKey)
              const isSunrise = prayerKey === 'sunrise'
              const isNext =
                isToday && !activeNext.isTomorrow && activeNext.nextKey === prayerKey

              return (
                <div
                  key={prayerKey}
                  className={`bg-white rounded-xl p-4 shadow-sm border transition-colors ${
                    isCompleted
                      ? 'border-emerald-300 bg-emerald-50'
                      : isNext
                        ? 'border-emerald-400 ring-1 ring-emerald-200'
                        : 'border-gray-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${
                          isCompleted
                            ? 'bg-emerald-500 text-white'
                            : isNext
                              ? 'bg-emerald-600 text-white'
                              : 'bg-emerald-100 text-emerald-600'
                        }`}
                      >
                        {getPrayerIcon(prayerKey)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-gray-800 truncate">
                            {t(`namaz.${prayerKey}`)}
                          </h3>
                          {isNext && (
                            <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 flex-shrink-0">
                              {t('namaz.next_badge')}
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-gray-500 truncate">
                          {t(`namaz.${prayerKey}_desc`)}
                        </p>
                        <p className="text-xs text-gray-400">{PRAYER_ARABIC[prayerKey]}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <div className="text-xl sm:text-2xl font-bold text-gray-800 tabular-nums">
                        {time}
                      </div>
                      {user && !isSunrise && isToday && (
                        <button
                          type="button"
                          onClick={() => toggle(prayerKey)}
                          className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                            isCompleted
                              ? 'bg-emerald-500 text-white'
                              : 'bg-gray-100 text-gray-400 hover:bg-gray-200'
                          }`}
                        >
                          <Check className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {!user && (
            <div className="px-4 pb-4">
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <p className="text-sm text-amber-800">{t('namaz.login_prompt')}</p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => navigate('/login')}
                  className="bg-emerald-600 hover:bg-emerald-700 flex-shrink-0"
                >
                  {t('namaz.login_button')}
                </Button>
              </div>
            </div>
          )}

          <div className="px-4 pb-4">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              <h3 className="font-semibold text-emerald-800 mb-1.5">{t('namaz.info_title')}</h3>
              <p className="text-sm text-emerald-700">
                {prayers.source === 'qmdi_db'
                  ? t('namaz.info_desc_db')
                  : t('namaz.info_desc_calc', { city: cityDisplayName })}
              </p>
              <p className="text-xs text-emerald-600 mt-2">
                {prayers.source === 'qmdi_db' ? t('namaz.source_db') : t('namaz.source_calc')}
              </p>
              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 hover:text-emerald-950 underline underline-offset-2"
              >
                <Flag className="w-3.5 h-3.5" />
                {t('namaz.report_inaccuracy_btn')}
              </button>
            </div>
          </div>
          <div className="px-4 pb-4">
            <div className="bg-white border border-gray-100 rounded-xl p-4 shadow-sm">
              <h3 className="text-sm font-semibold text-gray-800 mb-2.5">
                {t('namaz.crimea_cities_links')}
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {CRIMEAN_CITIES.map((c) => {
                  const isActive = !city.isGeolocation && city.id === c.id
                  return (
                    <Link
                      key={c.id}
                      to={`/prayer-times/${c.id}`}
                      onClick={() => selectPresetCity(c.id)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                        isActive
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200'
                      }`}
                    >
                      {pickLocalizedText(c.nameRu, c.nameCrh, i18n.language)}
                    </Link>
                  )
                })}
              </div>
            </div>
          </div>
        </>
      ) : activeTab === 'month' ? (
        <div className="p-4 print:p-0">
          <MonthlyPrayerTable
            city={city}
            todayDateStr={todayDateStr}
            initialYear={selectedDate.getFullYear()}
            initialMonth0={selectedDate.getMonth()}
            onSelectDate={handleSelectMonthDate}
          />
        </div>
      ) : (
        <div className="p-4">
          <QiblaCompass city={city} onOpenCityPicker={() => setCityDialogOpen(true)} />
        </div>
      )}

      <CityPickerDialog
        open={cityDialogOpen}
        onOpenChange={setCityDialogOpen}
        selectedCity={city}
        onSelectCity={handleSelectCity}
        onDetectGeolocation={handleDetectGeolocation}
        detecting={detecting}
      />

      <ReportIssueDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="prayer_time"
        targetId={city.id}
        targetLabel={cityDisplayName}
      />
    </div>
  )
}

export default PrayerTimes
