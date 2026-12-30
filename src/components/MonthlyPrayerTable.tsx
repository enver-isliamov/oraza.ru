import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { CalendarDays, ChevronLeft, ChevronRight, Download, Printer } from 'lucide-react'
import { toast } from 'sonner'
import type { ResolvedCity } from '../data/cities'
import {
  IcsExportMode,
  buildMonthlyPrayerSchedule,
  downloadIcsFile,
  generateMonthlyPrayerIcs,
} from '../lib/prayerCalendarExport'
import { dateKeyToMiddayDate } from '../lib/prayerEngine'
import { getDateFnsLocale } from '../lib/dateLocales'
import { pickLocalizedText } from '../lib/crhTranslit'
import { reachGoal } from '../lib/analytics'
import { Button } from './ui/button'

interface MonthlyPrayerTableProps {
  city: ResolvedCity
  todayDateStr: string
  initialYear: number
  initialMonth0: number
  onSelectDate: (dateKey: string) => void
}

export default function MonthlyPrayerTable({
  city,
  todayDateStr,
  initialYear,
  initialMonth0,
  onSelectDate,
}: MonthlyPrayerTableProps) {
  const { t, i18n } = useTranslation()
  const dateLocale = getDateFnsLocale(i18n.language)

  const [year, setYear] = useState(initialYear)
  const [month0, setMonth0] = useState(initialMonth0)
  const [exportMode, setExportMode] = useState<IcsExportMode>('all_prayers')

  const isCurrentMonth = year === initialYear && month0 === initialMonth0
  const cityDisplayName = pickLocalizedText(city.nameRu, city.nameCrh, i18n.language)

  const monthTitle = useMemo(() => {
    const dt = new Date(year, month0, 15, 12, 0, 0)
    return format(dt, 'LLLL yyyy', { locale: dateLocale })
  }, [year, month0, dateLocale])

  const rows = useMemo(
    () => buildMonthlyPrayerSchedule(year, month0, city),
    [year, month0, city]
  )

  const handlePrevMonth = () => {
    if (month0 === 0) {
      setYear((y) => y - 1)
      setMonth0(11)
    } else {
      setMonth0((m) => m - 1)
    }
  }

  const handleNextMonth = () => {
    if (month0 === 11) {
      setYear((y) => y + 1)
      setMonth0(0)
    } else {
      setMonth0((m) => m + 1)
    }
  }

  const handleGoCurrentMonth = () => {
    setYear(initialYear)
    setMonth0(initialMonth0)
  }

  const handleExportIcs = () => {
    const mm = String(month0 + 1).padStart(2, '0')
    const citySlug = (city.isGeolocation ? 'geo' : city.id).replace(/[^a-z0-9_-]/gi, '')
    const calendarName = `${t('namaz.title')} — ${cityDisplayName} (${monthTitle})`
    const ics = generateMonthlyPrayerIcs(rows, city, cityDisplayName, {
      mode: exportMode,
      calendarName,
      labels: {
        fajr: t('namaz.fajr'),
        dhuhr: t('namaz.dhuhr'),
        asr: t('namaz.asr'),
        maghrib: t('namaz.maghrib'),
        isha: t('namaz.isha'),
        suhur: t('ramadan.suhur_label'),
        iftar: t('ramadan.iftar_label'),
      },
      alarmMinutes: 15,
    })
    const suffix = exportMode === 'suhur_iftar' ? 'suhur-iftar' : 'prayers'
    downloadIcsFile(`oraza-${suffix}-${citySlug}-${year}-${mm}.ics`, ics)
    reachGoal('prayer_ics_exported', { scope: 'month', mode: exportMode, city: city.id })
    toast.success(t('namaz.ics_downloaded'))
  }

  const handlePrint = () => {
    reachGoal('prayer_calendar_printed', { scope: 'month', city: city.id })
    window.print()
  }

  return (
    <div className="space-y-3 oraza-print-sheet">
      {/* Print-only A4 Header */}
      <div className="hidden print:block text-center pb-2 mb-2 border-b-2 border-emerald-700">
        <div className="text-lg font-bold tracking-wide text-emerald-900">
          ORAZA.RU · {cityDisplayName}
        </div>
        <div className="text-sm font-semibold capitalize text-gray-800 mt-0.5">
          {t('namaz.title')} — {monthTitle}
        </div>
        <div className="text-[10px] text-gray-600 mt-0.5">{t('namaz.source_calc')}</div>
      </div>

      {/* Month Switcher */}
      <div className="no-print bg-white border border-gray-100 rounded-2xl p-3 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label={t('common.back')}
            className="p-2 rounded-xl hover:bg-gray-100 text-gray-600 transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div className="text-center min-w-0">
            <h2 className="font-bold text-gray-900 capitalize flex items-center justify-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span className="truncate">{monthTitle}</span>
            </h2>
            {!isCurrentMonth && (
              <button
                type="button"
                onClick={handleGoCurrentMonth}
                className="text-[11px] font-semibold text-emerald-700 hover:underline mt-0.5"
              >
                {t('namaz.current_month_btn')}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label={t('namaz.next_badge')}
            className="p-2 rounded-xl hover:bg-gray-100 text-gray-600 transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Export mode & actions */}
        <div className="pt-2 border-t border-gray-100 space-y-2">
          <div className="grid grid-cols-2 gap-1 p-1 bg-gray-100 rounded-xl">
            <button
              type="button"
              onClick={() => setExportMode('all_prayers')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                exportMode === 'all_prayers'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t('namaz.ics_mode_all')}
            </button>
            <button
              type="button"
              onClick={() => setExportMode('suhur_iftar')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition-colors ${
                exportMode === 'suhur_iftar'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t('namaz.ics_mode_fast')}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              size="sm"
              onClick={handleExportIcs}
              className="bg-emerald-600 hover:bg-emerald-700 text-xs"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" />
              {t('namaz.export_ics_btn')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handlePrint}
              className="text-xs border-gray-300"
            >
              <Printer className="w-3.5 h-3.5 mr-1.5" />
              {t('namaz.print_pdf_btn')}
            </Button>
          </div>
          <p className="text-[11px] text-gray-500 text-center leading-snug">
            {t('namaz.month_click_hint')}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm print:border-0 print:rounded-none print:shadow-none">
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-[11px] sm:text-xs tabular-nums border-collapse">
            <thead>
              <tr className="bg-emerald-50 text-emerald-900 border-b border-emerald-100">
                <th className="py-2 px-2 text-left font-bold whitespace-nowrap">{t('namaz.col_day')}</th>
                <th className="py-2 px-1.5 font-bold whitespace-nowrap">{t('namaz.fajr')}</th>
                <th className="py-2 px-1.5 font-bold whitespace-nowrap">{t('namaz.sunrise')}</th>
                <th className="py-2 px-1.5 font-bold whitespace-nowrap">{t('namaz.dhuhr')}</th>
                <th className="py-2 px-1.5 font-bold whitespace-nowrap">{t('namaz.asr')}</th>
                <th className="py-2 px-1.5 font-bold whitespace-nowrap">{t('namaz.maghrib')}</th>
                <th className="py-2 px-1.5 font-bold whitespace-nowrap">{t('namaz.isha')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isTodayRow = row.dateKey === todayDateStr
                const weekdayShort = format(dateKeyToMiddayDate(row.dateKey), 'EE', {
                  locale: dateLocale,
                })
                return (
                  <tr
                    key={row.dateKey}
                    onClick={() => onSelectDate(row.dateKey)}
                    className={`border-b border-gray-100 last:border-b-0 cursor-pointer transition-colors ${
                      isTodayRow
                        ? 'bg-emerald-100/80 font-bold text-emerald-950'
                        : row.isFriday
                          ? 'bg-amber-50/60 hover:bg-amber-100/60'
                          : 'hover:bg-gray-50'
                    }`}
                  >
                    <td className="py-1.5 px-2 text-left whitespace-nowrap">
                      <span className="font-semibold">{row.dayOfMonth}</span>{' '}
                      <span className="text-[10px] text-gray-500 capitalize">
                        {weekdayShort.slice(0, 2)}
                      </span>
                    </td>
                    <td className="py-1.5 px-1.5 text-center">{row.times.fajr}</td>
                    <td className="py-1.5 px-1.5 text-center text-gray-500">{row.times.sunrise}</td>
                    <td className="py-1.5 px-1.5 text-center">{row.times.dhuhr}</td>
                    <td className="py-1.5 px-1.5 text-center">{row.times.asr}</td>
                    <td className="py-1.5 px-1.5 text-center font-semibold">{row.times.maghrib}</td>
                    <td className="py-1.5 px-1.5 text-center">{row.times.isha}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Print-only footer */}
      <div className="hidden print:block text-[9px] text-gray-500 text-center pt-2">
        https://oraza.ru/prayer-times · {t('namaz.source_calc')}
      </div>
    </div>
  )
}
