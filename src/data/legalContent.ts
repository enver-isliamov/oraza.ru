export type LegalLang = 'ru' | 'crh'

export interface LegalSection {
  heading: string
  paragraphs: string[]
  bullets?: string[]
}

export interface LegalDocument {
  title: string
  subtitle: string
  updatedDate: string
  intro: string
  sections: LegalSection[]
}

export const LEGAL_CONTACT_EMAIL = 'support@oraza.ru'
export const SITE_URL = 'https://oraza.ru'

export const PRIVACY_CONTENT: Record<LegalLang, LegalDocument> = {
  ru: {
    title: 'Политика конфиденциальности',
    subtitle: 'Порядок обработки и защиты персональных данных пользователей ORAZA (152-ФЗ)',
    updatedDate: '23 декабря 2026',
    intro:
      'Настоящая Политика конфиденциальности описывает, какие данные обрабатывает сервис ORAZA (https://oraza.ru), с какой целью они используются, как защищаются и как пользователь может реализовать свои права в соответствии с Федеральным законом РФ от 27.07.2006 № 152-ФЗ «О персональных данных».',
    sections: [
      {
        heading: '1. Оператор персональных данных',
        paragraphs: [
          'Оператором персональных данных является владелец проекта ORAZA (физическое лицо).',
          'По всем вопросам обработки, уточнения, ограничения или удаления персональных данных можно обратиться по электронной почте support@oraza.ru.',
        ],
      },
      {
        heading: '2. Какие данные мы обрабатываем',
        paragraphs: [
          'Мы запрашиваем и храним только те данные, которые необходимы для работы функций сервиса:',
        ],
        bullets: [
          'Учётная запись: адрес электронной почты и идентификатор провайдера входа (Magic Link по email или Google OAuth).',
          'Профиль и публикации: имя, никнейм (@username), выбранный язык, село (если указано), аватар, отметки намазов, тексты обращений «Микро-Ярдым», встреч «Койдешлер», комментариев и жалоб, а также добровольно указанный контактный телефон в объявлениях.',
          'Уведомления: технические параметры подписки Web Push (endpoint и ключи шифрования браузера) и идентификатор Telegram при добровольной привязке бота @OrazaAppBot.',
          'Техническая аналитика: сведения о посещениях, кликах, прокрутке и действиях на страницах через Яндекс.Метрику (включая Вебвизор для улучшения удобства интерфейса), а также локальные настройки браузера (cookie и localStorage для сессии, языка и интерфейса). Поля ввода с контактными данными (email, телефоны) и служебные блоки (коды привязки Telegram, административные разделы) маскируются официальными классами Яндекс.Метрики (ym-disable-keys, ym-hide-content) и не записываются в открытом виде.',
        ],
      },
      {
        heading: '3. Цели и правовые основания обработки',
        paragraphs: [
          'Обработка данных осуществляется на основании добровольного согласия пользователя, выраженного при входе в сервис, а также для предоставления запрошенных пользователем функций:',
        ],
        bullets: [
          'Аутентификация и сохранение пользовательского профиля и настроек языка.',
          'Работа разделов «Микро-Ярдым», «Койдешлер», комментариев, подписок и личной статистики намазов.',
          'Отправка уведомлений в приложении, через Web Push и Telegram при согласии пользователя.',
          'Модерация публикаций, предотвращение злоупотреблений и улучшение стабильности интерфейса.',
        ],
      },
      {
        heading: '4. Хранение, сторонние сервисы и защита данных',
        paragraphs: [
          'Для работы приложения используются сторонние технологические провайдеры:',
        ],
        bullets: [
          'Supabase — хранение базы данных, авторизация и хранение аватаров. Доступ к записям разграничен политиками Row Level Security (RLS), а контактные поля профиля (email и телефон) скрыты от публичного чтения другими пользователями.',
          'Vercel — хостинг и доставка веб-приложения с использованием защищённого протокола HTTPS и заголовков безопасности.',
          'Яндекс.Метрика (включая Вебвизор) — статистика посещаемости, кликов, прокрутки и обезличенные записи взаимодействия с интерфейсом. Конфиденциальные поля ввода (email, телефоны), коды привязки Telegram и административные разделы защищены маскированием ym-disable-keys и ym-hide-content.',
          'Web Push и Telegram Bot API — доставка выбранных пользователем уведомлений.',
          'CloudTips — внешний платёжный сервис для добровольных переводов и сборов. ORAZA не получает и не хранит номера банковских карт и платёжные реквизиты.',
        ],
      },
      {
        heading: '5. Сроки хранения, права пользователя и отзыв согласия',
        paragraphs: [
          'Данные хранятся до удаления учётной записи, достижения целей обработки либо отзыва согласия пользователем.',
          'Вы вправе запросить доступ к своим данным, их исправление, блокирование или удаление, а также отозвать согласие на обработку персональных данных, направив письмо на support@oraza.ru с адреса, привязанного к аккаунту. Срок рассмотрения и ответа — до 10 рабочих дней (ст. 14 и ст. 21 152-ФЗ).',
          'Отключить уведомления Web Push можно в настройках браузера, а отвязать Telegram-бота — в личном кабинете на странице профиля.',
        ],
      },
      {
        heading: '6. Изменение Политики',
        paragraphs: [
          'Актуальная версия Политики всегда доступна по адресу https://oraza.ru/privacy. При существенных изменениях дата обновления в начале документа будет изменена.',
        ],
      },
    ],
  },
  crh: {
    title: 'Mahremiyet siyaseti',
    subtitle: 'ORAZA qullanıcılarınıñ şahsiy malümatlarını işlev ve qorçalav tertibi (152-FZ)',
    updatedDate: '23 dekabr 2026',
    intro:
      'Bu Mahremiyet siyaseti ORAZA (https://oraza.ru) servisiniñ qaysı malümatlarnı işlegenini, olarnıñ maqsadını, qorçalav usullarını ve Rusiye Federatsiyasınıñ 27.07.2006 tarihlı 152-FZ «Şahsiy malümatlar aqında» qanunına binaen qullanıcınıñ aqlarını añlata.',
    sections: [
      {
        heading: '1. Şahsiy malümatlarnıñ operatorı',
        paragraphs: [
          'Şahsiy malümatlarnıñ operatorı — ORAZA leyhasınıñ saibi (fizikiy şahıs).',
          'Şahsiy malümatlarnı işlev, tüzetüv, sıñırlav ya da yoq etüv meseleleri boyunca support@oraza.ru adresine yazmañız mümkün.',
        ],
      },
      {
        heading: '2. Qaysı malümatlarnı işleyimiz',
        paragraphs: [
          'Biz tek servisniñ çalışmaq içün kerek olğan malümatlarnı saqlaymız:',
        ],
        bullets: [
          'Esap malümatları: elektron poçta adresi ve kiriş provayderiniñ identifikatorı (email Magic Link ya da Google OAuth).',
          'Profil ve neşirler: ad, @username, saylanğan til, köy (kiritilgen olsa), avatar, namaz qaydları, «Mikro-Yardım» ve «Qoydeşler» yazıları, izaatlar, şikâyetler ve ilânlarda öz isteginen kiritilgen telefon nomerası.',
          'Bildirişler: Web Push abuneligi içün tehnik parametrler ve @OrazaAppBot öz isteginen bağlanğan taqdirde Telegram identifikatorı.',
          'Tehnik analitika: Yandex.Metrika vastasınen ziyaret, basuv, aylav ve saife areketleri aqında malümat (interfeys qulaylığını yahşılaştırmaq içün Vebvizor dahil), em de brauzerdeki lokal sazlamalar (sessiya, til ve interfeys içün cookie ve localStorage). Kontakt malümatları olğan kirme alanları (email, telefon) ve hızmet blokları (Telegram bağlav kodları, idare bölükleri) Yandex.Metrikaniñ resmiy klasslarınen (ym-disable-keys, ym-hide-content) maskalanıp, açıq şekilde yazılmay.',
        ],
      },
      {
        heading: '3. İşlev maqsadları ve uquqiy esaslar',
        paragraphs: [
          'Malümatlar qullanıcınıñ kiriş vaqtında bergen ihtiyarî razılığı esasında ve servisniñ imkânlarını teminlemek içün işlene:',
        ],
        bullets: [
          'Avtorizatsiya, profilni ve til sazlamalarını saqlav.',
          '«Mikro-Yardım», «Qoydeşler», izaatlar, abuneler ve namaz taqibiniñ çalışmağı.',
          'Qullanıcınıñ razılığı ile ilâve içinde, Web Push ve Telegram vastasınen bildirişler yollav.',
          'Neşirlerni moderatsiya etüv, suiistimalnıñ ögüni aluv ve interfeysniñ stabil çalışmağını yahşılaştırmaq.',
        ],
      },
      {
        heading: '4. Saqlav, tış servisler ve qorçalav',
        paragraphs: [
          'Servisniñ çalışmağı içün tış tehnologik hızmetler qullanıla:',
        ],
        bullets: [
          'Supabase — malümatlar bazası, avtorizatsiya ve avatarlarnı saqlav. İrişim Row Level Security (RLS) qaidelerinen sıñırlanğan, profilniñ email ve telefon alanları başqa qullanıcılar içün açıq degil.',
          'Vercel — HTTPS ve havfsızlıq serlevhaları ile veb-ilâveni hostingleme.',
          'Yandex.Metrika (Vebvizor dahil) — ziyaret, basuv, aylav statistikası ve interfeysnen bağlanışnıñ adsız yazuvları. Gizli kirme alanları (email, telefon), Telegram bağlav kodları ve idare bölükleri ym-disable-keys ve ym-hide-content klasslarınen maskalanğan.',
          'Web Push ve Telegram Bot API — qullanıcı saylağan bildirişlerni yetkizüv.',
          'CloudTips — ihtiyarî yardımlar içün tış tölev servisi. ORAZA bank kartalarınıñ nomeralarını ve tölev rekvizitlerini almay ve saqlamay.',
        ],
      },
      {
        heading: '5. Saqlav müddeti, qullanıcı aqları ve razılıqnı keri almaq',
        paragraphs: [
          'Malümatlar esap yoq etilgence, işlev maqsadı yerine ketirilgence ya da razılıq keri alıngança saqlana.',
          'Esapqa bağlanğan elektron poçtadan support@oraza.ru adresine mektüp yollap, malümatlarıñıznı körmek, tüzetmek, blok etmek, yoq etmek ya da razılığıñıznı keri almaq aqına saipsiñiz. Cevap müddeti — 10 iş kününe qadar (152-FZ 14 ve 21-inci maddeleri).',
          'Web Push bildirişlerini brauzer sazlamalarında söndürmek, Telegram-botnı ise profil saifesinde ayırmaq mümkün.',
        ],
      },
      {
        heading: '6. Siyasetniñ yañartılması',
        paragraphs: [
          'Siyasetniñ aktual versiyası er vaqıt https://oraza.ru/privacy adresinde yerleşe. Mühim deñişiklikler olğanda vesiqanıñ başındaki tarih yañartılır.',
        ],
      },
    ],
  },
}

export const TERMS_CONTENT: Record<LegalLang, LegalDocument> = {
  ru: {
    title: 'Условия использования',
    subtitle: 'Правила пользования веб-приложением ORAZA (https://oraza.ru)',
    updatedDate: '23 декабря 2026',
    intro:
      'Настоящие Условия использования регулируют порядок доступа и работы с приложением ORAZA (https://oraza.ru). Авторизуясь и используя сервис, вы подтверждаете согласие с данными правилами.',
    sections: [
      {
        heading: '1. Общие положения',
        paragraphs: [
          'ORAZA — информационное и общественное веб-приложение (PWA) для крымскотатарского сообщества, предоставляемое владельцем проекта на безвозмездной основе по принципу «как есть».',
          'Актуальная версия условий размещена по адресу https://oraza.ru/terms.',
        ],
      },
      {
        heading: '2. Справочные разделы',
        paragraphs: [
          'Расписание намазов, этно-календарь и обрядовый гид носят справочно-информационный характер. Администрация стремится поддерживать точность сведений, однако при необходимости уточнения религиозных вопросов рекомендуется сверяться с официальными источниками ДУМ Крыма.',
        ],
      },
      {
        heading: '3. Пользовательский контент и модерация',
        paragraphs: [
          'Пользователи несут ответственность за достоверность и законность публикуемых материалов в разделах «Микро-Ярдым», «Койдешлер» и комментариях. Запрещается размещать:',
        ],
        bullets: [
          'Ложные сведения, мошеннические объявления и вводящие в заблуждение сборы.',
          'Оскорбления, спам, призывы к нарушению закона и рекламу без согласования.',
          'Персональные данные третьих лиц без их согласия.',
        ],
      },
      {
        heading: '4. Сборы средств и внешние ссылки',
        paragraphs: [
          'ORAZA является информационной площадкой: сервис не выступает платёжным агентом, не принимает благотворительные взносы пользователей на свои счета и не гарантирует целевое расходование средств по пользовательским объявлениям.',
          'В карточках встреч и обращений допускаются только внешние ссылки на сервис CloudTips (https://pay.cloudtips.ru/...). Любые переводы совершаются пользователями добровольно на стороне платёжного сервиса.',
          'Перед переводом средств рекомендуем проверять контакты организатора и при подозрениях отправлять жалобу через кнопку жалобы или на support@oraza.ru.',
        ],
      },
      {
        heading: '5. Учётная запись и модерация',
        paragraphs: [
          'Администрация и модераторы вправе скрывать, отклонять или удалять публикации, нарушающие настоящие Условия, а также ограничивать доступ при выявлении злоупотреблений.',
          'Пользователь может самостоятельно отключать уведомления в браузере и отвязывать Telegram-бота в настройках профиля.',
        ],
      },
      {
        heading: '6. Ограничение ответственности и контакты',
        paragraphs: [
          'Сервис не несёт ответственности за содержание сторонних ресурсов, временные технические перерывы или действия пользователей вне платформы.',
          'По вопросам работы сервиса, жалоб и предложений обращайтесь на support@oraza.ru.',
        ],
      },
    ],
  },
  crh: {
    title: 'Qullanuv şartları',
    subtitle: 'ORAZA veb-ilâvesini (https://oraza.ru) qullanuv qaideleri',
    updatedDate: '23 dekabr 2026',
    intro:
      'Bu Qullanuv şartları ORAZA (https://oraza.ru) ilâvesine irişim ve onıñ çalışma tertibini belgiley. Serviske kirip ve ondan faydalanıp, siz bu qaidelerge razı olğanıñıznı tasdiqlaysıñız.',
    sections: [
      {
        heading: '1. Umumiy qaideler',
        paragraphs: [
          'ORAZA — Qırımtatar toplulığı içün yaratılğan, leyha saibi tarafından parasız ve «olğanı kibi» berilgen malümat ve cemaat veb-ilâvesidir (PWA).',
          'Şartlarnıñ aktual versiyası https://oraza.ru/terms adresinde yerleşe.',
        ],
      },
      {
        heading: '2. Malümat bölükleri',
        paragraphs: [
          'Namaz vaqıtları, etno-taqvim ve adetler kılavuzı tek malümat maqsadı taşıy. İdare malümatlarnıñ doğrulığına tırışa, lâkin diniy meselelerni Qırım Müslümanları Diniy İdaresiniñ resmiy menbalarınen teşkermek tevsiye etile.',
        ],
      },
      {
        heading: '3. Qullanıcı kontenti ve moderatsiya',
        paragraphs: [
          'Qullanıcılar «Mikro-Yardım», «Qoydeşler» ve izaatlarda neşir etilgen malümatlarnıñ doğrulığı ve qanuniyligi içün mesuliyet taşıylar. Aşağıdakilerni yerleştirmege yasaq:',
        ],
        bullets: [
          'Yalan malümatlar, dolandırıcı ilânlar ve yañıltıcı para toplavları.',
          'Aşağılav, spam, qanun bozuvğa çağıruvlar ve razılaşılmağan reklama.',
          'Başqa şahıslarnıñ razılığı olmağan şahsiy malümatları.',
        ],
      },
      {
        heading: '4. Para toplavları ve tış bağlantılar',
        paragraphs: [
          'ORAZA — tek malümat meydanıdır: servis tölev agenti degil, hayriye paralarını öz esaplarına almay ve qullanıcı ilânları boyunca paralarınıñ maqsadına qullanılacağına kefalet bermey.',
          'Körüşüv ve müracaat kartlarında tek CloudTips (https://pay.cloudtips.ru/...) tış bağlantılarına izin berile. Bütün para köçürmeleri qullanıcılar tarafından ihtiyarî şekilde tölev servisi tarafında yapıla.',
          'Para yollamadan evel teşkilâtçınıñ kontaktlarını teşkermekni ve şübhe olğanda şikâyet düğmesi ya da support@oraza.ru vastasınen bildirmekni tevsiye etemiz.',
        ],
      },
      {
        heading: '5. Esap ve moderatsiya',
        paragraphs: [
          'İdare ve moderatorlar bu Şartlarnı bozğan neşirlerni gizlemek, red etmek ya da yoq etmek, em de suiistimal olğanda irişimni sıñırlamaq aqına saipler.',
          'Qullanıcı bildirişlerni brauzerde söndürip, Telegram-botnı ise profil sazlamalarında özbaşlayış ayırabilir.',
        ],
      },
      {
        heading: '6. Mesuliyetni sıñırlav ve kontaktlar',
        paragraphs: [
          'Servis tış resurslarnıñ mündericesi, vaqtınca tehnik teneffüsler ya da qullanıcılarnıñ platforma tışındaki areketleri içün mesuliyet taşımay.',
          'Servis işi, şikâyet ve teklifler boyunca support@oraza.ru adresine muracaat etiñiz.',
        ],
      },
    ],
  },
}
