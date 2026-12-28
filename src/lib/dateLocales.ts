import { ru } from 'date-fns/locale'
import type { Locale } from 'date-fns'
import { format } from 'date-fns'
import { getCrhScript } from './crhTranslit'

const MONTHS_LATN = [
  'Yanvar',
  'Fevral',
  'Mart',
  'Aprel',
  'Mayıs',
  'İyün',
  'İyül',
  'Avgust',
  'Sentâbr',
  'Oktâbr',
  'Noyabr',
  'Dekabr',
] as const

const MONTHS_SHORT_LATN = [
  'Yan',
  'Fev',
  'Mar',
  'Apr',
  'May',
  'İyn',
  'İyl',
  'Avg',
  'Sen',
  'Okt',
  'Noy',
  'Dek',
] as const

const DAYS_LATN = [
  'Bazar',
  'Bazarertesi',
  'Salı',
  'Çarşenbe',
  'Cumaaqşamı',
  'Cuma',
  'Cumaertesi',
] as const

const DAYS_SHORT_LATN = ['Baz', 'Bze', 'Sal', 'Çar', 'Caq', 'Cum', 'Cme'] as const
const DAYS_NARROW_LATN = ['B', 'B', 'S', 'Ç', 'C', 'C', 'C'] as const

const MONTHS_CYRL = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Майыс',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
] as const

const MONTHS_SHORT_CYRL = [
  'Янв',
  'Фев',
  'Мар',
  'Апр',
  'Май',
  'Июн',
  'Июл',
  'Авг',
  'Сен',
  'Окт',
  'Ноя',
  'Дек',
] as const

const DAYS_CYRL = [
  'Базар',
  'Базарэртеси',
  'Салы',
  'Чаршенбе',
  'Джумаакъшамы',
  'Джума',
  'Джумаэртеси',
] as const

const DAYS_SHORT_CYRL = ['Баз', 'Бзе', 'Сал', 'Чар', 'Дакъ', 'Джу', 'Дме'] as const
const DAYS_NARROW_CYRL = ['Б', 'Б', 'С', 'Ч', 'Д', 'Д', 'Д'] as const

function buildLocalizeFn<T extends readonly string[]>(values: T) {
  return (index: number) => values[index] ?? values[0]
}

function buildCrhDistanceFormatter(script: 'latn' | 'cyrl') {
  const dict =
    script === 'cyrl'
      ? {
          lessThanXSeconds: 'аз эвель',
          xSeconds: '{{count}} сание',
          halfAMinute: 'ярым дакъикъа',
          lessThanXMinutes: 'бир дакъикъадан аз',
          xMinutes: '{{count}} дакъикъа',
          aboutXHours: '{{count}} саат',
          xHours: '{{count}} саат',
          xDays: '{{count}} кунь',
          aboutXWeeks: '{{count}} афта',
          xWeeks: '{{count}} афта',
          aboutXMonths: '{{count}} ай',
          xMonths: '{{count}} ай',
          aboutXYears: '{{count}} йыл',
          xYears: '{{count}} йыл',
          overXYears: '{{count}} йылдан зияде',
          almostXYears: '{{count}} йылгъа якъын',
          ago: '{{result}} эвель',
          in: '{{result}} сонъ',
        }
      : {
          lessThanXSeconds: 'az evel',
          xSeconds: '{{count}} saniye',
          halfAMinute: 'yarım daqiqa',
          lessThanXMinutes: 'bir daqiqadan az',
          xMinutes: '{{count}} daqiqa',
          aboutXHours: '{{count}} saat',
          xHours: '{{count}} saat',
          xDays: '{{count}} kün',
          aboutXWeeks: '{{count}} afta',
          xWeeks: '{{count}} afta',
          aboutXMonths: '{{count}} ay',
          xMonths: '{{count}} ay',
          aboutXYears: '{{count}} yıl',
          xYears: '{{count}} yıl',
          overXYears: '{{count}} yıldan ziyade',
          almostXYears: '{{count}} yılğa yaqın',
          ago: '{{result}} evel',
          in: '{{result}} soñ',
        }

  return (
    token: string,
    count: number,
    options?: { addSuffix?: boolean; comparison?: number }
  ): string => {
    const template = dict[token as keyof typeof dict] ?? `${count}`
    const result = template.replace('{{count}}', String(count))
    if (options?.addSuffix) {
      if (options.comparison && options.comparison > 0) {
        return dict.in.replace('{{result}}', result)
      }
      return dict.ago.replace('{{result}}', result)
    }
    return result
  }
}

export const crhLatnLocale: Locale = {
  ...ru,
  code: 'crh-Latn',
  formatDistance: buildCrhDistanceFormatter('latn'),
  localize: {
    ...ru.localize,
    month: (index, options) =>
      options?.width === 'abbreviated' || options?.width === 'narrow'
        ? MONTHS_SHORT_LATN[index]
        : MONTHS_LATN[index],
    day: (index, options) => {
      if (options?.width === 'narrow') return DAYS_NARROW_LATN[index]
      if (options?.width === 'short' || options?.width === 'abbreviated') {
        return DAYS_SHORT_LATN[index]
      }
      return DAYS_LATN[index]
    },
    ordinalNumber: (dirtyNumber) => `${Number(dirtyNumber)}-inci`,
    era: buildLocalizeFn(['m.e.', 'm.s.'] as const),
  },
  options: {
    weekStartsOn: 1,
    firstWeekContainsDate: 1,
  },
}

export const crhCyrlLocale: Locale = {
  ...ru,
  code: 'crh-Cyrl',
  formatDistance: buildCrhDistanceFormatter('cyrl'),
  localize: {
    ...ru.localize,
    month: (index, options) =>
      options?.width === 'abbreviated' || options?.width === 'narrow'
        ? MONTHS_SHORT_CYRL[index]
        : MONTHS_CYRL[index],
    day: (index, options) => {
      if (options?.width === 'narrow') return DAYS_NARROW_CYRL[index]
      if (options?.width === 'short' || options?.width === 'abbreviated') {
        return DAYS_SHORT_CYRL[index]
      }
      return DAYS_CYRL[index]
    },
    ordinalNumber: (dirtyNumber) => `${Number(dirtyNumber)}-инджи`,
    era: buildLocalizeFn(['м.э.', 'м.с.'] as const),
  },
  options: {
    weekStartsOn: 1,
    firstWeekContainsDate: 1,
  },
}

export function getDateFnsLocale(lang?: string | null): Locale {
  const script = getCrhScript(lang)
  if (script === 'cyrl') return crhCyrlLocale
  if (script === 'latn') return crhLatnLocale
  return ru
}

export function formatShortDate(date: Date | string, lang?: string | null): string {
  const parsed = typeof date === 'string' ? new Date(date) : date
  if (Number.isNaN(parsed.getTime())) return ''
  return format(parsed, 'dd.MM.yyyy', { locale: getDateFnsLocale(lang) })
}

export function formatLocalizedNumber(value: number, _lang?: string | null): string {
  if (!Number.isFinite(value)) return '0'
  return new Intl.NumberFormat('ru-RU').format(Math.round(value))
}
