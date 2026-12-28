import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight, Moon, Star, Sunrise, Sunset } from 'lucide-react'
import { ResolvedCity } from '../data/cities'
import { ComputedPrayerTimes } from '../lib/prayerEngine'
import { getRamadanStatus, getSuhurIftarCountdown } from '../lib/ramadanEngine'

interface RamadanHomeBannerProps {
  city: ResolvedCity
  todayDateStr: string
  todayPrayers: ComputedPrayerTimes
  tomorrowPrayers: ComputedPrayerTimes
}

export default function RamadanHomeBanner({
  todayDateStr,
  todayPrayers,
  tomorrowPrayers,
}: RamadanHomeBannerProps) {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [now, setNow] = useState(() => new Date())

  const status = useMemo(() => getRamadanStatus(todayDateStr), [todayDateStr])

  useEffect(() => {
    if (status.phase !== 'during') return
    const timer = window.setInterval(() => {
      setNow(new Date())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [status.phase])

  if (status.phase === 'during') {
    const countdown = getSuhurIftarCountdown(todayPrayers, tomorrowPrayers, now)
    const label =
      countdown.target === 'iftar' ? t('ramadan.until_iftar') : t('ramadan.until_suhur')

    return (
      <div className="px-4 mb-6">
        <button
          type="button"
          onClick={() => navigate('/ramadan')}
          className="w-full text-left bg-gradient-to-br from-slate-900 via-emerald-950 to-teal-900 text-white rounded-3xl p-4 sm:p-5 shadow-lg relative overflow-hidden touch-feedback"
        >
          <div className="absolute -top-8 -right-8 w-28 h-28 bg-amber-300/15 rounded-full blur-2xl" />

          <div className="flex items-center justify-between gap-2 mb-3 relative z-10">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center">
                <Moon className="w-4 h-4 text-amber-200" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-amber-200">
                  {t('ramadan.day_badge', {
                    day: status.currentDay,
                    total: status.season.daysCount,
                  })}
                </div>
                {status.isQadrNight27 ? (
                  <div className="text-[10px] text-amber-100 flex items-center gap-1">
                    <Star className="w-3 h-3 fill-amber-300 text-amber-300" />
                    <span>{t('ramadan.qadr_night_27')}</span>
                  </div>
                ) : status.isLastTenNights ? (
                  <div className="text-[10px] text-emerald-100/90">
                    {t('ramadan.last_ten_badge')}
                  </div>
                ) : null}
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-emerald-100/80 flex-shrink-0" />
          </div>

          <div className="flex items-end justify-between gap-3 mb-3 relative z-10">
            <div>
              <div className="text-[11px] text-emerald-100/85 font-medium">{label}</div>
              <div className="text-2xl sm:text-3xl font-black tabular-nums tracking-tight leading-tight">
                {countdown.formattedCountdown}
              </div>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <div className="bg-white/10 rounded-xl px-2.5 py-1.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[10px] text-emerald-100/80">
                  <Sunrise className="w-3 h-3" />
                  <span>{t('ramadan.suhur_short')}</span>
                </div>
                <div className="font-bold tabular-nums">{todayPrayers.fajr}</div>
              </div>
              <div className="bg-white/10 rounded-xl px-2.5 py-1.5 text-center">
                <div className="flex items-center justify-center gap-1 text-[10px] text-amber-200">
                  <Sunset className="w-3 h-3" />
                  <span>{t('ramadan.iftar_short')}</span>
                </div>
                <div className="font-bold tabular-nums">{todayPrayers.maghrib}</div>
              </div>
            </div>
          </div>

          <div className="h-1.5 bg-white/15 rounded-full overflow-hidden relative z-10">
            <div
              className="h-full bg-gradient-to-r from-emerald-300 to-amber-300 rounded-full transition-all duration-1000"
              style={{ width: `${Math.round(countdown.fastProgressPct)}%` }}
            />
          </div>
        </button>
      </div>
    )
  }

  return (
    <div className="px-4 mb-6">
      <button
        type="button"
        onClick={() => navigate('/ramadan')}
        className="w-full bg-white border border-emerald-100 hover:border-emerald-200 rounded-2xl p-4 shadow-sm flex items-center gap-3.5 text-left transition-colors touch-feedback"
      >
        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-amber-200 flex items-center justify-center flex-shrink-0 shadow-sm">
          <Moon className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-gray-900 text-sm leading-snug truncate">
            {t('ramadan.home_countdown_title', {
              year: status.season.gregorianYear,
              days: status.daysUntilStart,
            })}
          </p>
          <p className="text-xs text-gray-500 mt-0.5 truncate">
            {t('ramadan.home_countdown_sub')}
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-emerald-500 flex-shrink-0" />
      </button>
    </div>
  )
}
