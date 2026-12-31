import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { getDateFnsLocale, formatLocalizedNumber } from '../lib/dateLocales'
import { pickLocalizedText } from '../lib/crhTranslit'
import {
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  ImageDown,
  MapPin,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Sunrise,
  Sunset,
  Timer,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../hooks/useAuth'
import { useSelectedCity } from '../hooks/useSelectedCity'
import { useSeoMeta } from '../hooks/useSeoMeta'
import { STATIC_SEO_ROUTES } from '../lib/seo'
import { useTodayPrayers } from '../hooks/usePrayerTimes'
import {
  FastingStatus,
  QazaKey,
  useRamadanTracker,
} from '../hooks/useRamadanTracker'
import {
  OBLIGATORY_PRAYER_KEYS,
  calculatePrayerTimes,
  dateKeyToMiddayDate,
  formatDateKeyInTimeZone,
} from '../lib/prayerEngine'
import {
  ODD_QADR_NIGHTS,
  getRamadanDayDate,
  getRamadanStatus,
  getSuhurIftarCountdown,
} from '../lib/ramadanEngine'
import { LAST_TEN_CHECKLIST, RAMADAN_DUAS } from '../data/ramadanContent'
import { reachGoal } from '../lib/analytics'
import CityPickerDialog from '../components/CityPickerDialog'
import RamadanPrintTable from '../components/RamadanPrintTable'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog'

type RamadanTab = 'tracker' | 'qaza' | 'duas' | 'guide'

const STATUS_BADGE_CLASSES: Record<FastingStatus, string> = {
  fasted: 'bg-emerald-500 text-white border-emerald-600',
  missed: 'bg-rose-500 text-white border-rose-600',
  made_up: 'bg-blue-500 text-white border-blue-600',
  exempt: 'bg-amber-400 text-amber-950 border-amber-500',
}

export default function Ramadan() {
  const { t, i18n } = useTranslation()
  const seo = STATIC_SEO_ROUTES['/ramadan']
  useSeoMeta({ title: seo.title, description: seo.description, canonicalPath: seo.path, ogImage: seo.ogImage })
  const navigate = useNavigate()
  const dateLocale = getDateFnsLocale(i18n.language)
  const { user } = useAuth()
  const { city, selectPresetCity, detectGeolocation, detecting } = useSelectedCity()

  const [dayKey, setDayKey] = useState<string | undefined>(undefined)
  const { todayDateStr, todayPrayers, tomorrowPrayers } = useTodayPrayers(city, dayKey)
  const status = useMemo(() => getRamadanStatus(todayDateStr), [todayDateStr])
  const { logs, qaza, setDayStatus, adjustQaza, setQazaValue } = useRamadanTracker(
    user?.id ?? null,
    status.season.hijriYear
  )

  const [activeTab, setActiveTab] = useState<RamadanTab>('tracker')
  const [cityDialogOpen, setCityDialogOpen] = useState(false)
  const [selectedDay, setSelectedDay] = useState<number | null>(null)
  const [previewLiveTimer, setPreviewLiveTimer] = useState(false)
  const [now, setNow] = useState(() => new Date())

  // Fitr sadaqah calculator (local state)
  const [familyCount, setFamilyCount] = useState(1)
  const [fitrPerPerson, setFitrPerPerson] = useState(500)

  useEffect(() => {
    reachGoal('ramadan_opened')
  }, [])

  const showLiveTimer = status.phase === 'during' || previewLiveTimer

  useEffect(() => {
    const syncCityDate = () => {
      const nextKey = formatDateKeyInTimeZone(new Date(), city.timeZone)
      setDayKey((prev) => (prev === nextKey ? prev : nextKey))
    }
    syncCityDate()
    const dayTimer = window.setInterval(syncCityDate, 30_000)
    return () => window.clearInterval(dayTimer)
  }, [city.timeZone])

  useEffect(() => {
    if (!showLiveTimer) return
    const timer = window.setInterval(() => {
      setNow(new Date())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [showLiveTimer])

  const countdown = useMemo(
    () => getSuhurIftarCountdown(todayPrayers, tomorrowPrayers, now),
    [todayPrayers, tomorrowPrayers, now]
  )

  const cityDisplayName = pickLocalizedText(city.nameRu, city.nameCrh, i18n.language)
  const lastDayDateStr = useMemo(
    () => getRamadanDayDate(status.season, status.season.daysCount),
    [status.season]
  )

  const trackerStats = useMemo(() => {
    let fasted = 0
    let missed = 0
    let madeUp = 0
    let exempt = 0
    for (let day = 1; day <= status.season.daysCount; day++) {
      const s = logs[day]
      if (s === 'fasted') fasted++
      else if (s === 'missed') missed++
      else if (s === 'made_up') madeUp++
      else if (s === 'exempt') exempt++
    }
    const logged = fasted + missed + madeUp + exempt
    return {
      fasted,
      missed,
      madeUp,
      exempt,
      remaining: Math.max(0, status.season.daysCount - logged),
    }
  }, [logs, status.season.daysCount])

  const totalPrayerQaza = useMemo(
    () => qaza.fajr + qaza.dhuhr + qaza.asr + qaza.maghrib + qaza.isha,
    [qaza]
  )

  const selectedDayInfo = useMemo(() => {
    if (selectedDay === null) return null
    const dateStr = getRamadanDayDate(status.season, selectedDay)
    const times = calculatePrayerTimes(dateStr, city)
    const midday = dateKeyToMiddayDate(dateStr)
    return {
      day: selectedDay,
      dateStr,
      formattedDate: format(midday, 'd MMMM yyyy', { locale: dateLocale }),
      times,
      isOddNight: (ODD_QADR_NIGHTS as readonly number[]).includes(selectedDay),
      isQadr27: selectedDay === 27,
      currentStatus: logs[selectedDay] ?? null,
    }
  }, [selectedDay, status.season, city, logs, dateLocale])

  const handleCopyDua = async (duaId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      reachGoal('ramadan_dua_copied', { dua: duaId })
      toast.success(t('ramadan.dua_copied'))
    } catch {
      toast.error(t('common.error'))
    }
  }

  const handleShareRamadanCard = async () => {
    const cityKey = city.isGeolocation ? 'simferopol' : city.id
    const shareUrl = `https://oraza.ru/ramadan`
    const statusLine =
      status.phase === 'during' && status.currentDay
        ? t('ramadan.day_badge', { day: status.currentDay, total: status.season.daysCount })
        : t('ramadan.days_left', { count: status.daysUntilStart })
    const text = [
      `${t('ramadan.title')} — ${cityDisplayName} (${statusLine})`,
      `${t('ramadan.suhur_label')}: ${todayPrayers.fajr}`,
      `${t('ramadan.iftar_label')}: ${todayPrayers.maghrib}`,
      shareUrl,
    ].join('\n')

    reachGoal('ramadan_card_shared', { city: cityKey })

    if (navigator.share) {
      try {
        await navigator.share({
          title: `${t('ramadan.title')} — ${cityDisplayName}`,
          text,
          url: shareUrl,
        })
        return
      } catch {
        // User canceled share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t('ramadan.share_copied'))
    } catch {
      toast.error(t('common.error'))
    }
  }

  const tabs: Array<{ id: RamadanTab; label: string; icon: typeof Calendar }> = [
    { id: 'tracker', label: t('ramadan.tab_tracker'), icon: Calendar },
    { id: 'qaza', label: t('ramadan.tab_qaza'), icon: RotateCcw },
    { id: 'duas', label: t('ramadan.tab_duas'), icon: BookOpen },
    { id: 'guide', label: t('ramadan.tab_guide'), icon: Sparkles },
  ]

  const fitrTotal = Math.max(0, familyCount) * Math.max(0, fitrPerPerson)

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50 pb-24">
      {/* Top Bar */}
      <div className="no-print bg-white px-4 pt-3 pb-3 border-b border-gray-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setCityDialogOpen(true)}
            className="inline-flex items-center gap-1.5 bg-gray-50 hover:bg-gray-100 border border-gray-200 rounded-full px-3 py-1.5 min-w-0 max-w-[60%] transition-colors"
          >
            <MapPin className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
            <span className="text-xs font-semibold text-gray-900 truncate">{cityDisplayName}</span>
          </button>
          <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full whitespace-nowrap">
            {t('ramadan.season_badge', {
              greg: status.season.gregorianYear,
              hijri: status.season.hijriYear,
            })}
          </span>
        </div>
        <p className="text-[11px] text-gray-500 leading-snug">
          {t('ramadan.muftiate_note')}{' '}
          <a
            href="https://qmdi.ru"
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-700 hover:underline inline-flex items-center gap-0.5 font-medium"
          >
            qmdi.ru
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </p>
      </div>

      {/* Hero Card */}
      <div className="no-print p-4">
        <div className="bg-gradient-to-br from-slate-900 via-emerald-950 to-teal-900 text-white rounded-3xl p-5 shadow-lg relative overflow-hidden">
          <div className="absolute -top-10 -right-10 w-36 h-36 bg-amber-300/15 rounded-full blur-3xl" />
          <div className="absolute -bottom-12 -left-10 w-32 h-32 bg-emerald-400/15 rounded-full blur-2xl" />

          <div className="relative z-10 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center flex-shrink-0">
                  <Moon className="w-5 h-5 text-amber-200" />
                </div>
                <div>
                  <h1 className="text-lg font-bold leading-tight">{t('ramadan.title')}</h1>
                  <p className="text-xs text-emerald-100/85">
                    {status.phase === 'during'
                      ? t('ramadan.day_badge', {
                          day: status.currentDay,
                          total: status.season.daysCount,
                        })
                      : `${format(dateKeyToMiddayDate(status.season.startDate), 'd MMM', { locale: dateLocale })} — ${format(dateKeyToMiddayDate(lastDayDateStr), 'd MMM', { locale: dateLocale })} · ${t('ramadan.eid_label')}: ${format(dateKeyToMiddayDate(status.season.eidDate), 'd MMM', { locale: dateLocale })}`}
                  </p>
                </div>
              </div>
              {status.isQadrNight27 && (
                <span className="inline-flex items-center gap-1 bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-bold px-2 py-1 rounded-full">
                  <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                  {t('ramadan.qadr_night_27')}
                </span>
              )}
            </div>

            {showLiveTimer ? (
              <div className="space-y-3">
                <div>
                  <p className="text-xs text-emerald-100/85 font-medium">
                    {countdown.target === 'iftar'
                      ? t('ramadan.until_iftar')
                      : t('ramadan.until_suhur')}
                    {status.phase !== 'during' && (
                      <span className="ml-1.5 text-[10px] bg-white/15 px-1.5 py-0.5 rounded">
                        {t('ramadan.preview_badge')}
                      </span>
                    )}
                  </p>
                  <p className="text-4xl font-black tabular-nums tracking-tight mt-0.5">
                    {countdown.formattedCountdown}
                  </p>
                </div>

                <div className="h-2 bg-white/15 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-300 to-amber-300 rounded-full transition-all duration-1000"
                    style={{ width: `${Math.round(countdown.fastProgressPct)}%` }}
                  />
                </div>
              </div>
            ) : (
              <div>
                <p className="text-xs text-emerald-100/85 font-medium">
                  {t('ramadan.until_ramadan_prefix', { year: status.season.gregorianYear })}
                </p>
                <p className="text-3xl sm:text-4xl font-black tracking-tight mt-0.5">
                  {t('ramadan.days_left', { count: status.daysUntilStart })}
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-white/10 border border-white/10 rounded-2xl p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-100/85 mb-1">
                  <Sunrise className="w-3.5 h-3.5 text-emerald-200" />
                  <span>{t('ramadan.suhur_label')}</span>
                </div>
                <div className="text-xl font-bold tabular-nums">{todayPrayers.fajr}</div>
              </div>
              <div className="bg-white/10 border border-white/10 rounded-2xl p-3">
                <div className="flex items-center gap-1.5 text-[11px] text-amber-200 mb-1">
                  <Sunset className="w-3.5 h-3.5 text-amber-200" />
                  <span>{t('ramadan.iftar_label')}</span>
                </div>
                <div className="text-xl font-bold tabular-nums">{todayPrayers.maghrib}</div>
              </div>
            </div>

            {status.phase !== 'during' && (
              <button
                type="button"
                onClick={() => setPreviewLiveTimer((prev) => !prev)}
                className="w-full inline-flex items-center justify-center gap-2 text-xs font-semibold bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl py-2 transition-colors"
              >
                <Timer className="w-3.5 h-3.5" />
                <span>
                  {previewLiveTimer
                    ? t('ramadan.hide_live_timer')
                    : t('ramadan.show_live_timer')}
                </span>
              </button>
            )}

            <div className="grid grid-cols-3 gap-2 pt-0.5">
              <button
                type="button"
                onClick={handleShareRamadanCard}
                className="flex flex-col sm:flex-row items-center justify-center gap-1 text-[11px] font-semibold bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl py-2 px-1 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="leading-tight whitespace-nowrap">{t('ramadan.share_btn')}</span>
              </button>
              <a
                href={`/api/og?type=ramadan&city=${city.isGeolocation ? 'simferopol' : city.id}&download=1`}
                download={`oraza-ramadan-${city.isGeolocation ? 'simferopol' : city.id}.png`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col sm:flex-row items-center justify-center gap-1 text-[11px] font-semibold bg-white/10 hover:bg-white/20 border border-white/15 rounded-xl py-2 px-1 transition-colors"
              >
                <ImageDown className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="leading-tight whitespace-nowrap">{t('ramadan.download_card')}</span>
              </a>
              <button
                type="button"
                onClick={() => navigate('/notifications#reminders')}
                className="flex flex-col sm:flex-row items-center justify-center gap-1 text-[11px] font-semibold bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/35 text-amber-100 rounded-xl py-2 px-1 transition-colors"
              >
                <Bell className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="leading-tight whitespace-nowrap">{t('ramadan.reminders_btn')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="no-print px-4 mb-4">
        <div className="grid grid-cols-4 gap-1 p-1 bg-gray-200/70 rounded-xl">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2 px-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-all ${
                activeTab === id
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Icon className="w-3.5 h-3.5 flex-shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="px-4 space-y-4 print:px-0 print:space-y-0">
        {/* TRACKER TAB */}
        {activeTab === 'tracker' && (
          <>
            {!user && (
              <div className="no-print bg-amber-50 border border-amber-200 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <p className="text-xs text-amber-900 leading-snug">
                  {t('ramadan.guest_banner')}
                </p>
                <Button
                  size="sm"
                  onClick={() => navigate('/login')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white flex-shrink-0"
                >
                  {t('auth.login')}
                </Button>
              </div>
            )}

            <div className="no-print grid grid-cols-4 gap-2">
              <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-2.5 text-center">
                <div className="text-xl font-black text-emerald-700 tabular-nums">
                  {trackerStats.fasted}
                </div>
                <div className="text-[10px] font-medium text-emerald-700/80 mt-0.5 truncate">
                  {t('ramadan.status_fasted')}
                </div>
              </div>
              <div className="bg-rose-50 border border-rose-100 rounded-2xl p-2.5 text-center">
                <div className="text-xl font-black text-rose-600 tabular-nums">
                  {trackerStats.missed}
                </div>
                <div className="text-[10px] font-medium text-rose-600/80 mt-0.5 truncate">
                  {t('ramadan.status_missed')}
                </div>
              </div>
              <div className="bg-blue-50 border border-blue-100 rounded-2xl p-2.5 text-center">
                <div className="text-xl font-black text-blue-600 tabular-nums">
                  {trackerStats.madeUp}
                </div>
                <div className="text-[10px] font-medium text-blue-600/80 mt-0.5 truncate">
                  {t('ramadan.status_made_up')}
                </div>
              </div>
              <div className="bg-white border border-gray-200 rounded-2xl p-2.5 text-center">
                <div className="text-xl font-black text-gray-700 tabular-nums">
                  {trackerStats.remaining}
                </div>
                <div className="text-[10px] font-medium text-gray-500 mt-0.5 truncate">
                  {t('ramadan.stat_remaining')}
                </div>
              </div>
            </div>

            <div className="no-print bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-bold text-gray-900 text-sm">
                  {t('ramadan.tracker_grid_title')}
                </h2>
                <span className="text-[11px] text-gray-500">
                  {t('ramadan.tap_day_hint')}
                </span>
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-6 gap-2">
                {Array.from({ length: status.season.daysCount }, (_, idx) => {
                  const day = idx + 1
                  const dayStatus = logs[day]
                  const dateStr = getRamadanDayDate(status.season, day)
                  const isTodayDay = status.phase === 'during' && status.currentDay === day
                  const isOdd = (ODD_QADR_NIGHTS as readonly number[]).includes(day)
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSelectedDay(day)}
                      className={`relative rounded-xl border p-2 flex flex-col items-center justify-center transition-all touch-feedback min-h-[58px] ${
                        dayStatus
                          ? STATUS_BADGE_CLASSES[dayStatus]
                          : isTodayDay
                            ? 'bg-emerald-50 border-emerald-400 text-emerald-900 ring-2 ring-emerald-200'
                            : 'bg-gray-50 border-gray-200 text-gray-800 hover:border-emerald-300'
                      }`}
                    >
                      {isOdd && (
                        <Star
                          className={`w-2.5 h-2.5 absolute top-1 right-1 ${
                            dayStatus
                              ? 'text-amber-200 fill-amber-200'
                              : 'text-amber-500 fill-amber-400'
                          }`}
                        />
                      )}
                      <span className="text-sm font-black leading-none tabular-nums">{day}</span>
                      <span
                        className={`text-[9px] mt-1 leading-none ${
                          dayStatus ? 'opacity-90' : 'text-gray-500'
                        }`}
                      >
                        {format(dateKeyToMiddayDate(dateStr), 'd MMM', { locale: dateLocale })}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="mt-4 pt-3 border-t border-gray-100 flex flex-wrap gap-3 text-[11px] text-gray-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  {t('ramadan.status_fasted')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                  {t('ramadan.status_missed')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                  {t('ramadan.status_made_up')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  {t('ramadan.status_exempt')}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3 h-3 text-amber-500 fill-amber-400" />
                  {t('ramadan.odd_nights_legend')}
                </span>
              </div>
            </div>

            <RamadanPrintTable season={status.season} city={city} />
          </>
        )}

        {/* QAZA TAB */}
        {activeTab === 'qaza' && (
          <>
            <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white rounded-2xl p-4 shadow-sm flex items-center justify-between gap-4">
              <div>
                <p className="text-xs text-emerald-100">{t('ramadan.qaza_summary_title')}</p>
                <p className="text-lg font-bold mt-0.5">
                  {t('ramadan.qaza_summary_fasts', { count: qaza.fasting_days })} ·{' '}
                  {t('ramadan.qaza_summary_prayers', { count: totalPrayerQaza })}
                </p>
              </div>
              <ShieldCheck className="w-8 h-8 text-emerald-100/80 flex-shrink-0" />
            </div>

            {/* Fasting Qaza */}
            <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-gray-900">{t('ramadan.qaza_fasting_title')}</h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {t('ramadan.qaza_missed_this_season', { count: trackerStats.missed })}
                  </p>
                </div>
                <Moon className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => adjustQaza('fasting_days', -1)}
                  disabled={qaza.fasting_days <= 0}
                  aria-label="-1"
                >
                  <Minus className="w-4 h-4" />
                </Button>
                <Input
                  type="number"
                  min={0}
                  max={36500}
                  value={qaza.fasting_days}
                  onChange={(e) => setQazaValue('fasting_days', Number(e.target.value))}
                  className="text-center font-bold text-lg tabular-nums"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => adjustQaza('fasting_days', 1)}
                  aria-label="+1"
                >
                  <Plus className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {/* Prayer Qaza */}
            <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm space-y-3">
              <h2 className="font-bold text-gray-900">{t('ramadan.qaza_prayers_title')}</h2>
              <div className="space-y-2.5">
                {OBLIGATORY_PRAYER_KEYS.map((prayerKey) => {
                  const key = prayerKey as QazaKey
                  const value = qaza[key]
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 p-2.5 bg-gray-50 border border-gray-100 rounded-xl"
                    >
                      <span className="font-semibold text-sm text-gray-800 min-w-[70px]">
                        {t(`namaz.${prayerKey}`)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => adjustQaza(key, -5)}
                          disabled={value <= 0}
                          className="h-8 px-2 text-xs"
                        >
                          -5
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          onClick={() => adjustQaza(key, -1)}
                          disabled={value <= 0}
                          aria-label="-1"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </Button>
                        <span className="min-w-[44px] text-center font-black text-gray-900 tabular-nums">
                          {value}
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="icon-sm"
                          onClick={() => adjustQaza(key, 1)}
                          aria-label="+1"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => adjustQaza(key, 5)}
                          className="h-8 px-2 text-xs"
                        >
                          +5
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
              <p className="text-[11px] text-gray-500">{t('ramadan.qaza_hint')}</p>
            </div>
          </>
        )}

        {/* DUAS TAB */}
        {activeTab === 'duas' && (
          <div className="space-y-3">
            {RAMADAN_DUAS.map((dua) => {
              const title = pickLocalizedText(dua.titleRu, dua.titleCrh, i18n.language)
              const transcription = pickLocalizedText(dua.transcriptionRu, dua.transcriptionCrh, i18n.language)
              const translation = pickLocalizedText(dua.translationRu, dua.translationCrh, i18n.language)
              const source = pickLocalizedText(dua.sourceRu, dua.sourceCrh, i18n.language)
              const copyPayload = `${title}\n${dua.arabic}\n${transcription}\n${translation}`

              return (
                <div
                  key={dua.id}
                  className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-bold text-gray-900 text-sm leading-snug">{title}</h2>
                    <button
                      type="button"
                      onClick={() => handleCopyDua(dua.id, copyPayload)}
                      className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-emerald-600 transition-colors flex-shrink-0"
                      aria-label={t('ramadan.copy_dua')}
                      title={t('ramadan.copy_dua')}
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>

                  <p
                    dir="rtl"
                    className="text-right text-xl leading-loose text-emerald-950 font-medium bg-emerald-50/60 border border-emerald-100 rounded-xl px-4 py-3"
                  >
                    {dua.arabic}
                  </p>

                  <p className="text-xs italic text-gray-600 leading-relaxed">{transcription}</p>
                  <p className="text-sm text-gray-800 leading-relaxed">{translation}</p>
                  <p className="text-[11px] text-gray-400">{source}</p>
                </div>
              )
            })}
          </div>
        )}

        {/* GUIDE TAB */}
        {activeTab === 'guide' && (
          <div className="space-y-4">
            {/* Last 10 nights */}
            <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm space-y-3">
              <div className="flex items-center gap-2">
                <Star className="w-5 h-5 text-amber-500 fill-amber-400 flex-shrink-0" />
                <h2 className="font-bold text-gray-900">{t('ramadan.last_ten_title')}</h2>
              </div>
              <p className="text-xs text-gray-600 leading-relaxed">
                {t('ramadan.last_ten_desc')}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ODD_QADR_NIGHTS.map((nightDay) => {
                  // Night precedes the fasting day
                  const nightDate = getRamadanDayDate(status.season, nightDay - 1)
                  const is27 = nightDay === 27
                  return (
                    <div
                      key={nightDay}
                      className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2 ${
                        is27
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-gray-50 border-gray-100 text-gray-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold flex items-center gap-1">
                          {is27 && <Star className="w-3 h-3 text-amber-500 fill-amber-400" />}
                          <span>
                            {t('ramadan.night_label', { day: nightDay })}
                            {is27 ? ` · ${t('ramadan.qadr_night_27')}` : ''}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs font-semibold tabular-nums flex-shrink-0">
                        {format(dateKeyToMiddayDate(nightDate), 'd MMM', { locale: dateLocale })}
                      </span>
                    </div>
                  )
                })}
              </div>

              <div className="pt-2 border-t border-gray-100 space-y-2">
                <h3 className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                  {t('ramadan.checklist_title')}
                </h3>
                {LAST_TEN_CHECKLIST.map((item) => (
                  <div key={item.id} className="flex items-start gap-2 text-xs text-gray-700">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{pickLocalizedText(item.ru, item.crh, i18n.language)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Fitr Sadaqah & Fidya */}
            <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm space-y-3">
              <h2 className="font-bold text-gray-900">{t('ramadan.fitr_title')}</h2>
              <p className="text-xs text-gray-600 leading-relaxed">{t('ramadan.fitr_desc')}</p>

              <div className="grid grid-cols-2 gap-3 bg-gray-50 border border-gray-100 rounded-xl p-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-gray-600 block">
                    {t('ramadan.fitr_family_count')}
                  </label>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      onClick={() => setFamilyCount((c) => Math.max(1, c - 1))}
                      disabled={familyCount <= 1}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </Button>
                    <Input
                      type="number"
                      min={1}
                      max={50}
                      value={familyCount}
                      onChange={(e) =>
                        setFamilyCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                      }
                      className="text-center font-bold h-8 tabular-nums"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      onClick={() => setFamilyCount((c) => Math.min(50, c + 1))}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-gray-600 block">
                    {t('ramadan.fitr_amount_per_person')}
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={100000}
                    value={fitrPerPerson}
                    onChange={(e) =>
                      setFitrPerPerson(Math.max(0, Math.min(100000, Number(e.target.value) || 0)))
                    }
                    className="font-bold h-8 tabular-nums"
                  />
                </div>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-medium text-emerald-900">
                  {t('ramadan.fitr_total_label')}
                </span>
                <span className="text-lg font-black text-emerald-700 tabular-nums">
                  {formatLocalizedNumber(fitrTotal, i18n.language)} ₽
                </span>
              </div>

              <p className="text-[11px] text-gray-500 leading-relaxed">
                {t('ramadan.fitr_disclaimer')}{' '}
                <a
                  href="https://qmdi.ru"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-700 hover:underline font-medium inline-flex items-center gap-0.5"
                >
                  qmdi.ru
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </p>

              <div className="pt-2 border-t border-gray-100">
                <h3 className="text-xs font-bold text-gray-800 mb-1">
                  {t('ramadan.fidya_title')}
                </h3>
                <p className="text-xs text-gray-600 leading-relaxed">
                  {t('ramadan.fidya_desc')}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Day Status Dialog */}
      <Dialog
        open={selectedDay !== null}
        onOpenChange={(open) => !open && setSelectedDay(null)}
      >
        <DialogContent className="sm:max-w-sm">
          {selectedDayInfo && (
            <>
              <DialogHeader className="pr-8">
                <DialogTitle className="flex items-center gap-2">
                  <span>
                    {t('ramadan.day_badge', {
                      day: selectedDayInfo.day,
                      total: status.season.daysCount,
                    })}
                  </span>
                  {selectedDayInfo.isOddNight && (
                    <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                  )}
                </DialogTitle>
                <DialogDescription>
                  {selectedDayInfo.formattedDate}
                  {selectedDayInfo.isQadr27 ? ` · ${t('ramadan.qadr_night_27')}` : ''}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="bg-gray-50 border border-gray-100 rounded-xl p-2.5 text-center">
                  <div className="text-[10px] text-gray-500 flex items-center justify-center gap-1">
                    <Sunrise className="w-3 h-3 text-emerald-600" />
                    <span>{t('ramadan.suhur_short')}</span>
                  </div>
                  <div className="font-bold text-gray-900 tabular-nums mt-0.5">
                    {selectedDayInfo.times.fajr}
                  </div>
                </div>
                <div className="bg-gray-50 border border-gray-100 rounded-xl p-2.5 text-center">
                  <div className="text-[10px] text-gray-500 flex items-center justify-center gap-1">
                    <Sunset className="w-3 h-3 text-amber-500" />
                    <span>{t('ramadan.iftar_short')}</span>
                  </div>
                  <div className="font-bold text-gray-900 tabular-nums mt-0.5">
                    {selectedDayInfo.times.maghrib}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['fasted', 'missed', 'made_up', 'exempt'] as const).map((opt) => {
                  const active = selectedDayInfo.currentStatus === opt
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        setDayStatus(selectedDayInfo.day, opt)
                        setSelectedDay(null)
                      }}
                      className={`py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
                        active
                          ? STATUS_BADGE_CLASSES[opt]
                          : 'bg-white border-gray-200 text-gray-700 hover:border-emerald-300'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" />}
                      <span>{t(`ramadan.status_${opt}`)}</span>
                    </button>
                  )
                })}
              </div>

              {selectedDayInfo.currentStatus && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDayStatus(selectedDayInfo.day, null)
                    setSelectedDay(null)
                  }}
                  className="w-full text-gray-500"
                >
                  {t('ramadan.status_clear')}
                </Button>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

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
