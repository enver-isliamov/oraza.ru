import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Clock } from 'lucide-react'
import {
  ComputedPrayerTimes,
  PrayerKey,
  formatDateKeyInTimeZone,
  getNextPrayerInfo,
} from '../lib/prayerEngine'

interface PrayerCountdownProps {
  today: ComputedPrayerTimes
  tomorrow: ComputedPrayerTimes
  timeZone?: string
  variant?: 'hero' | 'compact'
  onDayChange?: (newDateKey: string) => void
  onNextPrayerChange?: (nextKey: PrayerKey, isTomorrow: boolean) => void
}

export default function PrayerCountdown({
  today,
  tomorrow,
  timeZone,
  variant = 'hero',
  onDayChange,
  onNextPrayerChange,
}: PrayerCountdownProps) {
  const { t } = useTranslation()
  const [now, setNow] = useState<Date>(() => new Date())
  const lastReportedDayRef = useRef<string>(today.date)
  const lastReportedNextRef = useRef<string>('')

  useEffect(() => {
    lastReportedDayRef.current = today.date
  }, [today.date])

  useEffect(() => {
    const timer = window.setInterval(() => {
      const current = new Date()
      setNow(current)

      if (onDayChange) {
        const currentKey = formatDateKeyInTimeZone(current, timeZone)
        if (currentKey !== lastReportedDayRef.current) {
          lastReportedDayRef.current = currentKey
          onDayChange(currentKey)
        }
      }
    }, 1000)

    return () => window.clearInterval(timer)
  }, [onDayChange, timeZone])

  const info = getNextPrayerInfo(today, tomorrow, now)

  useEffect(() => {
    if (!onNextPrayerChange) return
    const signature = `${info.nextKey}:${info.isTomorrow}`
    if (signature !== lastReportedNextRef.current) {
      lastReportedNextRef.current = signature
      onNextPrayerChange(info.nextKey, info.isTomorrow)
    }
  }, [info.nextKey, info.isTomorrow, onNextPrayerChange])

  const prefix =
    info.nextKey === 'sunrise'
      ? t('namaz.next_sunrise_prefix')
      : `${t('namaz.next_prayer_prefix')} ${t(`namaz.${info.nextKey}`)}`

  if (variant === 'compact') {
    return (
      <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
            <Clock className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-emerald-700 truncate">
              {prefix}
              {info.isTomorrow ? ` (${t('namaz.tomorrow')})` : ''}
            </div>
            <div className="text-xs text-emerald-600 tabular-nums">
              {info.nextTime}
            </div>
          </div>
        </div>
        <div className="text-lg font-bold text-emerald-800 tabular-nums flex-shrink-0">
          {info.formattedCountdown}
        </div>
      </div>
    )
  }

  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <div className="text-xs text-white/80 font-medium truncate">
          {prefix}
          {info.isTomorrow ? ` · ${t('namaz.tomorrow')}` : ''}
        </div>
        <div className="text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-tight mt-0.5">
          {info.formattedCountdown}
        </div>
      </div>
      <div className="text-right flex-shrink-0 pb-0.5">
        <div className="text-[10px] uppercase tracking-wider text-white/70">
          {t(`namaz.${info.nextKey}`)}
        </div>
        <div className="text-lg font-bold tabular-nums leading-none mt-0.5">
          {info.nextTime}
        </div>
      </div>
    </div>
  )
}
