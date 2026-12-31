export type AppLanguage = 'ru' | 'crh-Cyrl' | 'crh-Latn'
export type CrhScript = 'latn' | 'cyrl'

export const APP_LANGUAGES: readonly AppLanguage[] = ['ru', 'crh-Cyrl', 'crh-Latn']

export function normalizeAppLanguage(raw?: string | null): AppLanguage {
  if (!raw) return 'ru'
  const lower = raw.trim().toLowerCase()
  if (lower === 'crh-cyrl' || lower === 'crh_cyrl') return 'crh-Cyrl'
  if (lower === 'crh' || lower === 'crh-latn' || lower === 'crh_latn' || lower.startsWith('crh-')) {
    return 'crh-Latn'
  }
  return 'ru'
}

export function isCrhLanguage(lang?: string | null): boolean {
  const normalized = normalizeAppLanguage(lang)
  return normalized === 'crh-Cyrl' || normalized === 'crh-Latn'
}

export function getCrhScript(lang?: string | null): CrhScript | null {
  const normalized = normalizeAppLanguage(lang)
  if (normalized === 'crh-Cyrl') return 'cyrl'
  if (normalized === 'crh-Latn') return 'latn'
  return null
}

// Lowercase Crimean Tatar Latin safely without producing U+0307 combining dot after 'İ'
function crhLower(text: string): string {
  return text.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase()
}

function isWordUpper(word: string): boolean {
  const letters = word.replace(/[^\p{L}]/gu, '')
  if (letters.length < 2) return false
  return letters === letters.toLocaleUpperCase('tr-TR') && letters !== crhLower(letters)
}

function isFirstUpper(word: string): boolean {
  const first = word.charAt(0)
  return Boolean(first) && first === first.toLocaleUpperCase('tr-TR') && first !== crhLower(first)
}

function applyCasePattern(source: string, targetLower: string): string {
  if (isWordUpper(source)) {
    return targetLower.toLocaleUpperCase('ru-RU')
  }
  if (isFirstUpper(source)) {
    return targetLower.charAt(0).toLocaleUpperCase('ru-RU') + targetLower.slice(1)
  }
  return targetLower
}

function applyLatnCasePattern(source: string, targetLower: string): string {
  const letters = source.replace(/[^\p{L}]/gu, '')
  if (letters.length >= 2 && letters === letters.toLocaleUpperCase('ru-RU') && letters !== letters.toLocaleLowerCase('ru-RU')) {
    return targetLower.replace(/i/g, 'İ').toLocaleUpperCase('tr-TR')
  }
  const first = source.charAt(0)
  if (first && first === first.toLocaleUpperCase('ru-RU') && first !== first.toLocaleLowerCase('ru-RU')) {
    const head = targetLower.charAt(0) === 'i' ? 'İ' : targetLower.charAt(0).toLocaleUpperCase('tr-TR')
    return head + targetLower.slice(1)
  }
  return targetLower
}

// Protected spans that must stay intact during transliteration
const PROTECTED_RE = new RegExp(
  [
    '\\{\\{[^}]+\\}\\}', // i18next interpolations
    '<\\/?[A-Za-z0-9_-]+(?:\\s[^>]*)?>', // XML/HTML tags used by <Trans>
    'https?:\\/\\/[^\\s<>"\')]*', // URLs (including bare https:// / http://)
    '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}', // emails
    '@[A-Za-z0-9_]+', // @handles
    '(?:qmdi\\.ru|oraza\\.ru|pay\\.cloudtips\\.ru|t\\.me)', // known domains
    '\\.ics(?![A-Za-z0-9_])', // calendar file extension
    '[\\u0600-\\u06FF\\u0750-\\u077F\\uFB50-\\uFDFF\\uFE70-\\uFEFF]+', // Arabic script
    '(?<![\\p{L}\\p{N}_])(?:152-ФЗ|152-FZ|QMDİ|МБ)(?![\\p{L}\\p{N}_])', // non-ASCII boundary tokens
    '\\b(?:ORAZA|Telegram|Google|CloudTips|Supabase|Vercel|PWA|Web Push|Magic Link|Feature Toggles|iPhone|iOS|Android|Chrome|Safari|JPG|PNG|WebP|PDF|A4|HTTPS|URL|SMS|QR|ID|Email|email|username|Dashboard|Admin|Moderator|RU|CRH|QRM|MB|Diyanet|cookie|localStorage|Row Level Security|RLS|ym-disable-keys|ym-hide-content|endpoint|Bot API|OAuth|API|push|Push)\\b',
  ].join('|'),
  'gu'
)

const LATN_TO_CYRL_DICT: Record<string, string> = {
  // Cities & Crimea
  aqmescit: 'акъмесджит',
  bağçasaray: 'багъчасарай',
  canköy: 'джанкой',
  aqyar: 'акъяр',
  kezlev: 'кезлев',
  kefe: 'кефе',
  keriç: 'керич',
  aluşta: 'алушта',
  sudaq: 'судакъ',
  qarasuvbazar: 'къарасувбазар',
  saq: 'сакъ',
  yalta: 'ялта',
  qırım: 'къырым',
  qırımda: 'къырымда',
  qırımtatar: 'къырымтатар',
  qırımtatarca: 'къырымтатарджа',
  qırımtatarlar: 'къырымтатарлар',
  qırımtatarlarnıñ: 'къырымтатарларнынъ',
  qırımtatarlarnı: 'къырымтатарларны',
  qırımğa: 'къырымгъа',
  qırımdan: 'къырымдан',

  // Gregorian months
  yanvar: 'январь',
  fevral: 'февраль',
  mart: 'март',
  aprel: 'апрель',
  mayıs: 'майыс',
  iyün: 'июнь',
  iyül: 'июль',
  avgust: 'август',
  sentâbr: 'сентябрь',
  oktâbr: 'октябрь',
  noyabr: 'ноябрь',
  dekabr: 'декабрь',

  // Hijri months
  muharrem: 'мухаррем',
  safer: 'сафер',
  'rebiül-evvel': 'ребиуль-эввель',
  rebiülevvel: 'ребиульэввель',
  'rebiül-ahir': 'ребиуль-ахир',
  rebiülahir: 'ребиульахир',
  'cemaziel-evvel': 'джемазиель-эввель',
  cemaziyelevvel: 'джемазиельэввель',
  'cemaziel-ahir': 'джемазиель-ахир',
  cemaziyelahir: 'джемазиельахир',
  recep: 'реджеп',
  şaban: 'шабан',
  ramazan: 'рамазан',
  şevval: 'шевваль',
  zilqade: 'зилькъаде',
  zilkade: 'зилькъаде',
  zilhicce: 'зильхидже',

  // Frequent literary & religious words
  allah: 'аллах',
  allâh: 'аллах',
  allahım: 'аллахым',
  inşallah: 'иншаллах',
  inşallâh: 'иншаллах',
  bugün: 'бугунь',
  bugünki: 'бугуньки',
  kün: 'кунь',
  künü: 'куню',
  künler: 'куньлер',
  künleri: 'куньлери',
  künden: 'куньден',
  künge: 'куньге',
  köy: 'кой',
  köyler: 'койлер',
  köydeşler: 'койдешлер',
  qoydeşler: 'койдешлер',
  til: 'тиль',
  tili: 'тили',
  tilinde: 'тилинде',
  profil: 'профиль',
  profilde: 'профильде',
  profilni: 'профильни',
  profilim: 'профилим',
  qabul: 'къабул',
  usul: 'усул',
  usulınen: 'усулынен',
  dünya: 'дюнья',
  dünyadan: 'дюньядан',
  selâm: 'селям',
  selâmün: 'селямюн',
  aleyküm: 'алейкум',
  lâkin: 'лякин',
  ilân: 'илян',
  teşkilât: 'тешкилят',
  teşkilâtçı: 'тешкилятчы',
  sünnet: 'суннет',
  diniy: 'диний',
  resmiy: 'ресмий',
  ananeviy: 'аньаневий',
  mübarek: 'мубарек',
  musulman: 'мусульман',
  musulmanları: 'мусульманлары',
  şeer: 'шеэр',
  şeeri: 'шеэри',
  şeerler: 'шеэрлер',
  fitre: 'фитр',
  fidye: 'фидие',
  sadaqa: 'садакъа',
  sadaqası: 'садакъасы',
  qadir: 'къадир',
  oraza: 'ораза',
  namaz: 'намаз',
  namazlar: 'намазлар',
  bayram: 'байрам',
  bayramı: 'байрамы',
  gece: 'гедже',
  gecesi: 'геджеси',
  geceler: 'геджелер',
  qıbla: 'къыбла',
  fecr: 'феджр',
  sahur: 'сахур',
  iftar: 'ифтар',
  qaza: 'къаза',
  dua: 'дуа',
  duası: 'дуасы',
  sürgünlik: 'сюргунлик',
  hıdırlez: 'хыдырлез',
  navruz: 'навруз',
  derviza: 'дервиза',
  nikâh: 'никях',
  cenaze: 'дженазе',
  destek: 'дестек',
  destekçi: 'дестекчи',
  destekçiler: 'дестекчилер',
  destekçisi: 'дестекчиси',
  klubı: 'клубы',
  leyha: 'лейха',
  leyhanı: 'лейханы',
  bölük: 'болюк',
  bölükler: 'болюклер',
  saife: 'саифе',
  taqvim: 'такъвим',
  yarım: 'ярым',
  yardım: 'ярдым',
  muftiyat: 'муфтият',
  muftiyatı: 'муфтияты',
  mektüp: 'мектюп',
  teşekkür: 'тешеккюр',
  teşekkürler: 'тешеккюрлер',
  merasim: 'мерасим',
  merasimler: 'мерасимлер',
  adet: 'адет',
  adetler: 'адетлер',
  qullanıcı: 'къулланыджы',
  qullanıcılar: 'къулланыджылар',
  idare: 'идаре',
  idaresi: 'идареси',
  yandex: 'яндекс',
  harita: 'харита',
  haritası: 'харитасы',
  haritaları: 'хариталары',
  fotoesabat: 'фотоэсабат',
  fotoesabatlı: 'фотоэсабатлы',
}

const CYRL_TO_LATN_DICT: Record<string, string> = (() => {
  const map: Record<string, string> = {}
  for (const [latn, cyrl] of Object.entries(LATN_TO_CYRL_DICT)) {
    if (!map[cyrl]) {
      map[cyrl] = latn
    }
  }
  map['фитр'] = 'fitre'
  map['аллах'] = 'Allah'
  return map
})()

const LATN_VOWELS = new Set(['a', 'e', 'ı', 'i', 'o', 'ö', 'u', 'ü', 'â', 'î', 'û'])
const CYRL_VOWELS = new Set(['а', 'е', 'ё', 'и', 'о', 'у', 'ы', 'э', 'ю', 'я'])

const SINGLE_LATN_TO_CYRL: Record<string, string> = {
  a: 'а',
  â: 'я',
  b: 'б',
  c: 'дж',
  ç: 'ч',
  d: 'д',
  f: 'ф',
  g: 'г',
  ğ: 'гъ',
  h: 'х',
  ı: 'ы',
  i: 'и',
  î: 'и',
  j: 'ж',
  k: 'к',
  l: 'л',
  m: 'м',
  n: 'н',
  ñ: 'нъ',
  o: 'о',
  p: 'п',
  q: 'къ',
  r: 'р',
  s: 'с',
  ş: 'ш',
  t: 'т',
  u: 'у',
  û: 'у',
  v: 'в',
  w: 'в',
  x: 'кс',
  y: 'й',
  z: 'з',
}

function translitSingleWordLatnToCyrl(word: string): string {
  const lower = crhLower(word)

  // Handle dictionary match
  if (LATN_TO_CYRL_DICT[lower]) {
    return applyCasePattern(word, LATN_TO_CYRL_DICT[lower])
  }

  // Handle hyphenated words part-by-part so dictionary entries match each component
  if (word.includes('-')) {
    return word
      .split('-')
      .map((part) => (part ? translitSingleWordLatnToCyrl(part) : part))
      .join('-')
  }

  const allUpper = isWordUpper(word)
  const chars = Array.from(lower)
  let out = ''

  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i]
    const next = chars[i + 1]
    const prev = i > 0 ? chars[i - 1] : ''
    const atStartOrAfterVowel = i === 0 || LATN_VOWELS.has(prev)

    if (ch === 'y' && next) {
      if (next === 'a' || next === 'â') {
        out += 'я'
        i += 1
        continue
      }
      if (next === 'e') {
        out += 'е'
        i += 1
        continue
      }
      if (next === 'o' || next === 'ö') {
        out += 'ё'
        i += 1
        continue
      }
      if (next === 'u' || next === 'ü') {
        out += 'ю'
        i += 1
        continue
      }
    }

    if (ch === 'e') {
      out += atStartOrAfterVowel ? 'э' : 'е'
      continue
    }
    if (ch === 'ö') {
      out += atStartOrAfterVowel ? 'о' : 'ё'
      continue
    }
    if (ch === 'ü') {
      out += atStartOrAfterVowel ? 'у' : 'ю'
      continue
    }
    if (ch === 'â') {
      out += atStartOrAfterVowel ? 'а' : 'я'
      continue
    }

    out += SINGLE_LATN_TO_CYRL[ch] ?? ch
  }

  if (allUpper) {
    return out.toLocaleUpperCase('ru-RU')
  }
  if (isFirstUpper(word)) {
    return out.charAt(0).toLocaleUpperCase('ru-RU') + out.slice(1)
  }
  return out
}

function translitSingleWordCyrlToLatn(word: string): string {
  const lower = word.toLocaleLowerCase('ru-RU')

  if (CYRL_TO_LATN_DICT[lower]) {
    return applyLatnCasePattern(word, CYRL_TO_LATN_DICT[lower])
  }

  if (word.includes('-')) {
    return word
      .split('-')
      .map((part) => (part ? translitSingleWordCyrlToLatn(part) : part))
      .join('-')
  }

  let out = ''
  for (let i = 0; i < lower.length; i += 1) {
    const ch = lower[i]
    const next = lower[i + 1]
    const prev = i > 0 ? lower[i - 1] : ''
    const atStartOrAfterVowel = i === 0 || CYRL_VOWELS.has(prev) || prev === 'ь' || prev === 'ъ'

    if (ch === 'г' && next === 'ъ') {
      out += 'ğ'
      i += 1
      continue
    }
    if (ch === 'к' && next === 'ъ') {
      out += 'q'
      i += 1
      continue
    }
    if (ch === 'н' && next === 'ъ') {
      out += 'ñ'
      i += 1
      continue
    }
    if (ch === 'д' && next === 'ж') {
      out += 'c'
      i += 1
      continue
    }

    switch (ch) {
      case 'а': out += 'a'; break
      case 'б': out += 'b'; break
      case 'в': out += 'v'; break
      case 'г': out += 'g'; break
      case 'д': out += 'd'; break
      case 'е': out += atStartOrAfterVowel ? 'ye' : 'e'; break
      case 'ё': out += atStartOrAfterVowel ? 'yo' : 'ö'; break
      case 'ж': out += 'j'; break
      case 'з': out += 'z'; break
      case 'и': out += 'i'; break
      case 'й': out += 'y'; break
      case 'к': out += 'k'; break
      case 'л': out += 'l'; break
      case 'м': out += 'm'; break
      case 'н': out += 'n'; break
      case 'о': out += 'o'; break
      case 'п': out += 'p'; break
      case 'р': out += 'r'; break
      case 'с': out += 's'; break
      case 'т': out += 't'; break
      case 'у': out += 'u'; break
      case 'ф': out += 'f'; break
      case 'х': out += 'h'; break
      case 'ц': out += 'ts'; break
      case 'ч': out += 'ç'; break
      case 'ш': out += 'ş'; break
      case 'щ': out += 'şç'; break
      case 'ы': out += 'ı'; break
      case 'э': out += 'e'; break
      case 'ю': out += atStartOrAfterVowel ? 'yu' : 'ü'; break
      case 'я': out += atStartOrAfterVowel ? 'ya' : 'â'; break
      case 'ь':
      case 'ъ':
        break
      default:
        out += ch
        break
    }
  }

  return applyLatnCasePattern(word, out)
}

function transformWithProtectedSpans(text: string, transformPlain: (segment: string) => string): string {
  if (!text) return text
  let result = ''
  let lastIndex = 0
  PROTECTED_RE.lastIndex = 0

  let match: RegExpExecArray | null
  while ((match = PROTECTED_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      result += transformPlain(text.slice(lastIndex, match.index))
    }
    result += match[0]
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    result += transformPlain(text.slice(lastIndex))
  }
  return result
}

const LATN_WORD_RE = /[A-Za-zÇĞİIıÑÖŞÜçğñöşüâîûÂÎÛ]+(?:-[A-Za-zÇĞİIıÑÖŞÜçğñöşüâîûÂÎÛ]+)*/g
const CYRL_WORD_RE = /[А-Яа-яЁё]+(?:-[А-Яа-яЁё]+)*/g

export function crhLatnToCyrl(text: string): string {
  return transformWithProtectedSpans(text, (segment) =>
    segment.replace(LATN_WORD_RE, (word) => translitSingleWordLatnToCyrl(word))
  )
}

export function crhCyrlToLatn(text: string): string {
  return transformWithProtectedSpans(text, (segment) =>
    segment.replace(CYRL_WORD_RE, (word) => translitSingleWordCyrlToLatn(word))
  )
}

export function toCrhScript(text: string, script: CrhScript): string {
  if (!text) return text
  const stripped = text.replace(PROTECTED_RE, '')
  const latnMatches = stripped.match(/[A-Za-zÇĞİIıÑÖŞÜçğñöşüâîûÂÎÛ]/g)?.length ?? 0
  const cyrlMatches = stripped.match(/[А-Яа-яЁё]/g)?.length ?? 0

  if (script === 'cyrl') {
    if (latnMatches === 0) return text
    if (latnMatches >= cyrlMatches) return crhLatnToCyrl(text)
    return text
  }

  if (cyrlMatches === 0) return text
  if (cyrlMatches >= latnMatches) return crhCyrlToLatn(text)
  return text
}

export function pickLocalizedText(
  ruText: string,
  crhText: string | null | undefined,
  lang: string | null | undefined
): string {
  const script = getCrhScript(lang)
  if (!script) return ruText
  if (!crhText || !crhText.trim()) return ruText
  return toCrhScript(crhText, script)
}

const PRESERVE_EXACT_KEYS = new Set(['thanks_ru'])

export function deepTranslitResource<T>(node: T, parentKey?: string): T {
  if (typeof node === 'string') {
    if (parentKey && PRESERVE_EXACT_KEYS.has(parentKey)) {
      return node
    }
    return crhLatnToCyrl(node) as unknown as T
  }
  if (Array.isArray(node)) {
    return node.map((item) => deepTranslitResource(item, parentKey)) as unknown as T
  }
  if (node && typeof node === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      out[key] = deepTranslitResource(value, key)
    }
    return out as T
  }
  return node
}
