import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import { ChevronDown, ChevronUp, Download, Printer, Star } from 'lucide-react'
import { toast } from 'sonner'
import type { ResolvedCity } from '../data/cities'
import {
  buildRamadanSchedule,
  downloadIcsFile,
  generateRamadanIcs,
} from '../lib/prayerCalendarExport'
import { dateKeyToMiddayDate } from '../lib/prayerEngine'
import type { RamadanSeason } from '../lib/ramadanEngine'
import { getDateFnsLocale } from '../lib/dateLocales'
import { pickLocalizedText } from '../lib/crhTranslit'
import { reachGoal } from '../lib/analytics'
import { Button } from './ui/button'

interface RamadanPrintTableProps {
  season: RamadanSeason
  city: ResolvedCity
}

export default function RamadanPrintTable({ season, city }: RamadanPrintTableProps) {
  const { t, i18n } = useTranslation()
  const dateLocale = getDateFnsLocale(i18n.language)
  const [expanded, setExpanded] = useState(false)

  const cityDisplayName = pickLocalizedText(city.nameRu, city.nameCrh, i18n.language)
  const rows = useMemo(() => buildRamadanSchedule(season, city), [season, city])
  const eidLabel = useMemo(
    () => format(dateKeyToMiddayDate(season.eidDate), 'd MMMM yyyy', { locale: dateLocale }),
    [season.eidDate, dateLocale]
  )

  const handleExportIcs = () => {
    const citySlug = (city.isGeolocation ? 'geo' : city.id).replace(/[^a-z0-9_-]/gi, '')
    const calendarName = `${t('ramadan.title')} ${season.gregorianYear} — ${cityDisplayName}`
    const ics = generateRamadanIcs(season, rows, city, cityDisplayName, {
      calendarName,
      labels: {
        suhur: t('ramadan.suhur_label'),
        iftar: t('ramadan.iftar_label'),
        qadr: t('ramadan.ics_qadr_event'),
        eid: t('ramadan.ics_eid_event'),
        dayPrefix: t('ramadan.ics_day_prefix'),
      },
      alarmMinutes: 15,
    })
    downloadIcsFile(`oraza-ramadan-${season.gregorianYear}-${citySlug}.ics`, ics)
    reachGoal('prayer_ics_exported', { scope: 'ramadan', city: city.id })
    toast.success(t('ramadan.ics_downloaded'))
  }

  const handlePrint = () => {
    reachGoal('prayer_calendar_printed', { scope: 'ramadan', city: city.id })
    window.print()
  }

  return (
    <>
      {/* On-screen card */}
      <div className="no-print bg-white border border-gray-100 rounded-2xl p-4 shadow-sm space-y-3">
        <div>
          <h3 className="font-bold text-sm text-gray-900">
            {t('ramadan.calendar_export_title', { year: season.gregorianYear })}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5 leading-snug">
            {t('ramadan.calendar_export_desc')}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            size="sm"
            onClick={handleExportIcs}
            className="bg-emerald-600 hover:bg-emerald-700 text-xs"
          >
            <Download className="w-3.5 h-3.5 mr-1.5" />
            {t('ramadan.export_ics_btn')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handlePrint}
            className="text-xs border-gray-300"
          >
            <Printer className="w-3.5 h-3.5 mr-1.5" />
            {t('ramadan.print_pdf_btn')}
          </Button>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full flex items-center justify-center gap-1.5 py-2 rounded-xl bg-gray-50 hover:bg-gray-100 text-xs font-semibold text-gray-700 border border-gray-200 transition-colors"
        >
          <span>
            {expanded ? t('ramadan.hide_full_table') : t('ramadan.show_full_table')}
          </span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {expanded && (
          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-[11px] tabular-nums border-collapse">
              <thead>
                <tr className="bg-emerald-50 text-emerald-900 border-b border-emerald-100">
                  <th className="py-1.5 px-1.5 font-bold">#</th>
                  <th className="py-1.5 px-1.5 text-left font-bold whitespace-nowrap">{t('namaz.col_day')}</th>
                  <th className="py-1.5 px-1.5 font-bold whitespace-nowrap">{t('ramadan.suhur_label')}</th>
                  <th className="py-1.5 px-1.5 font-bold whitespace-nowrap">{t('namaz.dhuhr')}</th>
                  <th className="py-1.5 px-1.5 font-bold whitespace-nowrap">{t('namaz.asr')}</th>
                  <th className="py-1.5 px-1.5 font-bold whitespace-nowrap">{t('ramadan.iftar_label')}</th>
                  <th className="py-1.5 px-1.5 font-bold whitespace-nowrap">{t('namaz.isha')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.dateKey}
                    className={`border-b border-gray-100 last:border-b-0 ${
                      row.isQadr27
                        ? 'bg-amber-100/80 font-bold text-amber-950'
                        : row.isFriday
                          ? 'bg-emerald-50/50'
                          : ''
                    }`}
                  >
                    <td className="py-1.5 px-1.5 text-center font-semibold">
                      {row.dayNumber}
                      {row.isQadr27 && <Star className="w-2.5 h-2.5 inline ml-0.5 text-amber-600 fill-amber-500" />}
                    </td>
                    <td className="py-1.5 px-1.5 text-left whitespace-nowrap">
                      {format(dateKeyToMiddayDate(row.dateKey), 'd MMM', { locale: dateLocale })}
                    </td>
                    <td className="py-1.5 px-1.5 text-center font-semibold">{row.times.fajr}</td>
                    <td className="py-1.5 px-1.5 text-center text-gray-600">{row.times.dhuhr}</td>
                    <td className="py-1.5 px-1.5 text-center text-gray-600">{row.times.asr}</td>
                    <td className="py-1.5 px-1.5 text-center font-semibold">{row.times.maghrib}</td>
                    <td className="py-1.5 px-1.5 text-center text-gray-600">{row.times.isha}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Dedicated A4 Print Sheet */}
      <div className="hidden print:block oraza-print-sheet">
        <div className="text-center pb-2 mb-2 border-b-2 border-emerald-700">
          <div className="text-lg font-bold text-emerald-900">
            ORAZA.RU · {t('ramadan.title')} {season.gregorianYear} ({pickLocalizedText(`${season.hijriYear} г.х.`, `${season.hijriYear} h.`, i18n.language)})
          </div>
          <div className="text-sm font-semibold text-gray-800 mt-0.5">{cityDisplayName}</div>
          <div className="text-[10px] text-gray-600 mt-0.5">{t('ramadan.muftiate_note')} (qmdi.ru)</div>
        </div>

        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>{t('namaz.col_day')}</th>
              <th>{t('ramadan.suhur_label')} / {t('namaz.fajr')}</th>
              <th>{t('namaz.sunrise')}</th>
              <th>{t('namaz.dhuhr')}</th>
              <th>{t('namaz.asr')}</th>
              <th>{t('ramadan.iftar_label')} / {t('namaz.maghrib')}</th>
              <th>{t('namaz.isha')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.dateKey}
                style={
                  row.isQadr27
                    ? { backgroundColor: '#fef3c7', fontWeight: 700 }
                    : row.isFriday
                      ? { backgroundColor: '#f0fdf4' }
                      : undefined
                }
              >
                <td>{row.dayNumber}{row.isQadr27 ? ' *' : ''}</td>
                <td>{format(dateKeyToMiddayDate(row.dateKey), 'dd.MM (EE)', { locale: dateLocale })}</td>
                <td style={{ fontWeight: 700 }}>{row.times.fajr}</td>
                <td>{row.times.sunrise}</td>
                <td>{row.times.dhuhr}</td>
                <td>{row.times.asr}</td>
                <td style={{ fontWeight: 700 }}>{row.times.maghrib}</td>
                <td>{row.times.isha}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-2 flex justify-between text-[9px] text-gray-700">
          <span>* {t('ramadan.ics_qadr_event')}</span>
          <span>{t('ramadan.ics_eid_event')}: {eidLabel}</span>
          <span>https://oraza.ru/ramadan</span>
        </div>
      </div>
    </>
  )
}
