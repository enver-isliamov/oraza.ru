import { CityOption, CRIMEAN_CITIES } from '../data/cities'

export const SITE_ORIGIN = 'https://oraza.ru'
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-default.png`

export interface SeoMetaOptions {
  title: string
  description: string
  canonicalPath?: string
  ogImage?: string
  ogType?: 'website' | 'article' | 'profile'
  noIndex?: boolean
  jsonLd?: Record<string, unknown> | Array<Record<string, unknown>> | null
}

export interface StaticSeoRoute {
  path: string
  section: string
  title: string
  description: string
  changefreq: 'daily' | 'weekly' | 'monthly' | 'yearly'
  priority: string
  ogImage: string
  noscriptTitle: string
  noscriptBody: string
}

export function buildAbsoluteUrl(canonicalPath = '/'): string {
  const clean = canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`
  if (clean === '/') return `${SITE_ORIGIN}/`
  return `${SITE_ORIGIN}${clean.replace(/\/+$/, '')}`
}

export function buildCitySeoMeta(city: CityOption): SeoMetaOptions {
  const canonicalPath = `/prayer-times/${city.id}`
  const title = `Время намаза ${city.nameRu} (${city.nameCrh}) — расписание на сегодня | ORAZA`
  const description = `Точное расписание 5 намазов и восхода солнца для г. ${city.nameRu} (${city.nameCrh}) по методу ДУМ Крыма. Обратный отсчёт, направление Киблы и дата по Хиджре.`
  return {
    title,
    description,
    canonicalPath,
    ogImage: `${SITE_ORIGIN}/api/og?type=city&city=${encodeURIComponent(city.id)}`,
    ogType: 'website',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: title,
        description,
        url: buildAbsoluteUrl(canonicalPath),
        about: {
          '@type': 'City',
          name: city.nameRu,
          alternateName: city.nameCrh,
          geo: {
            '@type': 'GeoCoordinates',
            latitude: city.lat,
            longitude: city.lng,
          },
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'ORAZA', item: `${SITE_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: 'Время намаза', item: `${SITE_ORIGIN}/prayer-times` },
          { '@type': 'ListItem', position: 3, name: city.nameRu, item: buildAbsoluteUrl(canonicalPath) },
        ],
      },
    ],
  }
}

export const STATIC_SEO_ROUTES: Record<string, StaticSeoRoute> = {
  '/': {
    path: '/',
    section: 'home',
    title: 'ORAZA — Крымскотатарское приложение',
    description:
      'ORAZA — приложение для крымских татар: расписание намазов по Крыму, этно-календарь, обрядовый гид, взаимопомощь Микро-Ярдым и встречи сёл Койдешлер.',
    changefreq: 'daily',
    priority: '1.0',
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=home`,
    noscriptTitle: 'ORAZA — Крымскотатарское приложение',
    noscriptBody:
      'Расписание намазов для 12 городов Крыма, направление Киблы, дата по Хиджре, режим Рамазан, этно-календарь, обрядовый гид, взаимопомощь Микро-Ярдым и встречи сёл Койдешлер 2.0.',
  },
  '/prayer-times': {
    path: '/prayer-times',
    section: 'prayer-times',
    title: 'Время намаза в Крыму — расписание для 12 городов | ORAZA',
    description:
      'Круглогодичное расписание 5 намазов и восхода солнца по методу ДУМ Крыма для Симферополя, Бахчисарая, Севастополя, Ялты, Евпатории и других городов Крыма.',
    changefreq: 'daily',
    priority: '0.9',
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=prayer-times`,
    noscriptTitle: 'Время намаза в Крыму',
    noscriptBody: `Выберите город Крыма: ${CRIMEAN_CITIES.map((c) => `${c.nameRu} (${c.nameCrh})`).join(', ')}.`,
  },
  '/ramadan': {
    path: '/ramadan',
    section: 'ramadan',
    title: 'Рамазан — сухур, ифтар, трекер поста и каза | ORAZA',
    description:
      'Обратный отсчёт до сухура и ифтара, календарь поста, счётчик каза-намазов, дуа на ифтар, фитр-садака и Къадир геджеси.',
    changefreq: 'weekly',
    priority: '0.9',
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=ramadan`,
    noscriptTitle: 'Режим Рамазан — сухур и ифтар',
    noscriptBody:
      'Ежедневный таймер до сухура и ифтара, удобный трекер соблюдения поста и восполнения каза-намазов, дуа и информация о фитр-садака.',
  },
  '/ethno-calendar': {
    path: '/ethno-calendar',
    section: 'ethno-calendar',
    title: 'Крымскотатарский этно-календарь — праздники и памятные даты | ORAZA',
    description:
      'Календарь крымскотатарских праздников, традиций и памятных дат: Хыдырлез, Дервиза, Наврез, Ораза Байрам и Курбан Байрам.',
    changefreq: 'weekly',
    priority: '0.8',
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=ethno-calendar`,
    noscriptTitle: 'Этно-календарь Крыма',
    noscriptBody:
      'Национальные праздники, религиозные даты и дни памяти крымскотатарского народа на русском и крымскотатарском языках.',
  },
  '/rituals': {
    path: '/rituals',
    section: 'rituals',
    title: 'Обрядовый гид — крымскотатарские традиции и обычаи | ORAZA',
    description:
      'Пошаговые руководства по крымскотатарским семейным и религиозным обрядам на русском и крымскотатарском языках.',
    changefreq: 'monthly',
    priority: '0.8',
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=rituals`,
    noscriptTitle: 'Обрядовый гид ORAZA',
    noscriptBody:
      'Практические памятки и последовательность традиционных крымскотатарских обрядов для семьи и сообщества.',
  },
  '/masters': {
    path: '/masters',
    section: 'masters',
    title: 'Мастера сообщества — халяль-каталог и локальные специалисты | ORAZA',
    description:
      'Проверенные халяль-мастера и сервисы в Крыму: повара, кейтеринг, банкетные залы, фото/видео, ателье, ремесленники и обучение.',
    changefreq: 'weekly',
    priority: '0.8',
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=masters`,
    noscriptTitle: 'Мастера сообщества ORAZA',
    noscriptBody:
      'Каталог локальных мастеров и проверенных халяль-сервисов для Никяха, Суннат-тоя, Курбан-байрама и семейных праздников.',
  },
  '/micro-yardym': {
    path: '/micro-yardym',
    section: 'micro-yardym',
    title: 'Микро-Ярдым — срочная взаимопомощь в Крыму | ORAZA',
    description:
      'Донорство крови, адресная помощь семьям и проверенные сборы без комиссии. Откликнуться или разместить обращение в ORAZA.',
    changefreq: 'daily',
    priority: '0.8',
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=micro-yardym`,
    noscriptTitle: 'Микро-Ярдым — взаимопомощь сообщества',
    noscriptBody:
      'Срочные просьбы о помощи, донорстве крови и поддержке семей в Крыму. Прямые переводы без комиссии и отметка проверенных сборов.',
  },
  '/village-meetings': {
    path: '/village-meetings',
    section: 'village-meetings',
    title: 'Койдешлер 2.0 — встречи сёл и интерактивная карта Крыма | ORAZA',
    description:
      'Справочник 333 сёл Крыма с историческими и современными названиями, интерактивная карта районов, встречи односельчан, проверенные сборы и фотоотчёты.',
    changefreq: 'daily',
    priority: '0.8',
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=village-meetings`,
    noscriptTitle: 'Койдешлер 2.0 — встречи сёл Крыма',
    noscriptBody:
      'Находите земляков из 333 сёл Крыма, следите за встречами, участвуйте в проверенных сборах и просматривайте фотоотчёты.',
  },
  '/support': {
    path: '/support',
    section: 'support',
    title: 'Поддержать ORAZA — Клуб попечителей сообщества',
    description:
      'Прозрачная поддержка работы ORAZA: цель на серверы и развитие, квартальные отчёты и отсутствие рекламных сетей.',
    changefreq: 'monthly',
    priority: '0.5',
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=support`,
    noscriptTitle: 'Клуб попечителей ORAZA',
    noscriptBody:
      'Добровольная поддержка независимого крымскотатарского приложения с открытой квартальной отчётностью и без рекламных сетей.',
  },
  '/privacy': {
    path: '/privacy',
    section: 'privacy',
    title: 'Политика конфиденциальности — ORAZA',
    description:
      'Порядок обработки, хранения и защиты персональных данных пользователей приложения ORAZA (152-ФЗ).',
    changefreq: 'yearly',
    priority: '0.3',
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=privacy`,
    noscriptTitle: 'Политика конфиденциальности ORAZA',
    noscriptBody: 'Документ описывает состав обрабатываемых данных, меры защиты и права пользователей.',
  },
  '/terms': {
    path: '/terms',
    section: 'terms',
    title: 'Условия использования — ORAZA',
    description:
      'Правила использования приложения ORAZA, публикации встреч и обращений, а также порядок модерации.',
    changefreq: 'yearly',
    priority: '0.3',
    ogImage: `${SITE_ORIGIN}/api/og?type=default&section=terms`,
    noscriptTitle: 'Условия использования ORAZA',
    noscriptBody: 'Правила взаимодействия участников сообщества на платформе https://oraza.ru.',
  },
}
