# Спецификация фичи: PUB-16 — SEO-пререндеринг, динамические OG-карточки и упаковка TWA для RuStore / Google Play

## Метаданные

- **ID задачи:** `PUB-16`
- **Размер:** `L`
- **Статус:** `done`
- **Волна:** 4
- **Ветка / PR:** `feat/pub-16-seo-og-and-twa` / PR #26
- **Зависимости:** `PUB-04`, `PUB-05`, `PUB-08`
- **Дополнительно в PR:** закрытие 3 P2-замечаний Codex Review из PR #25 (legacy-профили в `get_village_counts`, строгие Storage-политики и квота бакета `fund-reports`, очистка файлов бакета при удалении сбора)

---

## 1. Проблема и ценность для сообщества

- **Какую задачу/боль решаем:**
  1. Все маршруты SPA отдавали единый базовый `index.html` без уникальных `<title>`, `<meta description>`, `<link rel="canonical">`, JSON-LD и пререндеренного контента — поисковые системы (Яндекс, Google) плохо индексируют разделы и страницы намазов по городам Крыма.
  2. При пересылке ссылок на встречи сёл (`/meetings/:id`), срочные обращения Микро-Ярдыма (`/yardym/:id`) и расписание намазов по городам (`/prayer-times/:cityId`) в Telegram, WhatsApp и VK отображалась общая иконка приложения вместо информативной карточки `1200×630` с названием села, датой, статусом проверки или временами намазов.
  3. Пользователям Android проще устанавливать приложение из **RuStore** и **Google Play**, чем вручную добавлять PWA с сайта; для публикации через Trusted Web Activity (TWA) требуются `assetlinks.json`, расширенный `manifest.webmanifest` с ярлыками и готовый проект Bubblewrap.
- **Почему это важно именно сейчас:** после завершения ядра (`PUB-04`, `PUB-09`, `PUB-10`, `PUB-12`, `PUB-14`) органика из поиска, виральный шеринг в мессенджерах и присутствие в магазинах приложений — главный бесплатный канал роста сообщества к Рамазану 2027.
- **Ожидаемая польза:** рост органического трафика по запросам «время намаза Симферополь / Бахчисарай / ...», повышение кликабельности ссылок в мессенджерах, готовый путь публикации `ru.oraza.app` в RuStore и Google Play.

## 2. Целевая аудитория и User Stories

- **Основные группы пользователей:** семьи в Крыму, молодёжь и диаспора, организаторы сельских встреч, авторы обращений Микро-Ярдыма.
- **User Stories:**
  - Как житель Крыма, я хочу найти в Яндексе или Google страницу расписания намазов для своего города (`https://oraza.ru/prayer-times/bakhchysarai`) и поделиться сегодняшним расписанием с семьёй в мессенджере с наглядной карточкой.
  - Как организатор встречи села «Койдешлер», я хочу нажать «Поделиться» и отправить в чат села ссылку `/meetings/:id`, которая красиво раскроется с названием села, датой встречи и бейджем проверки.
  - Как пользователь Android, я хочу скачать ORAZA из RuStore или Google Play и открывать разделы «Намазы», «Микро-Ярдым», «Койдешлер» и «Рамазан» прямо по долгому нажатию на иконку.

## 3. UI/UX-сценарии и локализация

- **Новые и обновлённые маршруты (`https://oraza.ru`):**
  - `/prayer-times/:cityId` — постоянные SEO-URL для всех 12 городов Крыма (`simferopol`, `bakhchysarai`, `sevastopol`, `yalta`, `yevpatoria`, `feodosia`, `kerch`, `dzhankoi`, `alushta`, `sudak`, `bilohirsk`, `saky`), синхронизированные с выбором города в `PrayerTimes.tsx`.
  - Публичные пререндеренные маршруты: `/`, `/prayer-times`, `/prayer-times/<12 городов>`, `/ramadan`, `/ethno-calendar`, `/rituals`, `/micro-yardym`, `/village-meetings`, `/support`, `/privacy`, `/terms`.
  - API-эндпоинты Vercel: `/api/og` (`image/png`, `1200×630`) и `/api/meta` (HTML с динамическими OG/Twitter/JSON-LD тегами для поисковых и мессенджер-ботов).
  - Digital Asset Links: `/.well-known/assetlinks.json`.
- **UI-улучшения:**
  - Кнопка «Поделиться» (Web Share API + fallback копирования ссылки с тостом) в `MeetingDetail.tsx` и `PrayerTimes.tsx`.
  - Компактный блок быстрых ссылок на 12 городов Крыма внизу `PrayerTimes.tsx` (улучшает внутреннюю перелинковку для SEO и быстрый переход по URL).
  - PWA-ярлыки (`shortcuts`) в `manifest.webmanifest`: «Намазы», «Микро-Ярдым», «Койдешлер», «Рамазан».
- **Локализация:** все новые UI-строки добавляются в `src/i18n.ts` для `ru` и `crh-Latn` с автоматической транслитерацией в `crh-Cyrl`.

## 4. Архитектура и технические решения

### Схема БД и идемпотентные миграции (Supabase — правки ревью PR #25)
- Файл миграции: `supabase/migrations/20261229_codex_fixes_villages_and_storage.sql`.
  1. **Учёт legacy-профилей в счётчиках сёл:** детерминированная функция `public.resolve_village_id(text)` для сопоставления текстовых названий всех 156 сёл (историческое/современное, RU/QRM кириллица и латиница) → идемпотентный backfill `village_id` в `public.profiles` и `public.meetings` → обновление `public.get_village_counts()` и `public.get_village_members_count(text, text)` с fallback через `resolve_village_id(village)`.
  2. **Защита бакета `fund-reports` на уровне Storage RLS:** функции `public.can_upload_fund_report_object(text)` и `public.can_delete_fund_report_object(text)` проверяют строгий путь `{uid}/{meeting|help_request}/{uuid}/{uuid}.{ext}`, существование и авторство/права staff на целевой сбор, а также лимит `< 6` объектов в `storage.objects` и `< 6` записей в `fund_photo_reports` на один сбор.
  3. **Очистка файлов бакета при удалении сбора:**
     - Клиентский helper `cleanupFundReportFiles` в `src/hooks/useFundPhotoReports.ts`, вызываемый в `MeetingEdit.tsx` перед удалением встречи, удаляет связанные файлы через Supabase Storage API (без прямого `DELETE FROM storage.objects`, запрещённого `storage.protect_delete`).
     - Таблица `public.fund_report_storage_cleanup_queue` (staff-only RLS) наполняется в триггере `cleanup_fund_photo_reports_on_target_delete()` для случаев прямого удаления строки в БД в обход UI, чтобы пути осиротевших файлов не терялись.
- **Откат (rollback):** откатить политики `storage.objects` к проверке первого сегмента пути, вернуть предыдущие версии `get_village_counts` / `get_village_members_count` и `cleanup_fund_photo_reports_on_target_delete`, удалить вспомогательные функции и очередь `fund_report_storage_cleanup_queue`.

### API и пререндеринг (Vercel, 0 новых npm-зависимостей)
- **`api/_lib/ogFonts.js` + `api/_lib/ogRenderer.js`:** компактный растровый рендерер PNG (`1200×630`) на базе встроенного `node:zlib` и сглаженного атласа глифов DejaVu Sans (RU + QRM латиница с диакритикой `ÇçĞğİıÑñÖöŞşÜüÂâ` + цифры + `₽`), рисует фирменные карточки ORAZA 4 типов: `default`, `city` (с живым расписанием 5 намазов на сегодня по `Europe/Simferopol`), `meeting` (село, дата, прогресс сбора, статус проверки), `yardym` (категория, срочность, район, статус проверки).
- **`api/_lib/prayerCalc.js`:** автономный расчёт 5 намазов для 12 городов Крыма (ДУМ Крыма `16°/16°` + темкин), полностью идентичный `src/lib/prayerEngine.ts`.
- **`api/og.js`:** Vercel Serverless Function, возвращает `image/png` (`1200×630`) с кэшированием `public, s-maxage=3600, stale-while-revalidate=86400`. Для `type=meeting|yardym` подгружает публичные (не-ПДн) поля из Supabase REST с таймаутом 3.5 с и безопасным fallback.
- **`api/meta.js`:** Vercel Serverless Function для ботов/краулеров (`TelegramBot`, `WhatsApp`, `vkShare`, `facebookexternalhit`, `Twitterbot`, `Viber`, `Googlebot`, `Yandex`, `Discordbot`, `Slackbot`, `Odnoklassniki`, `Mail.RU_Bot` и др.), подключаемый через `vercel.json` `rewrites` с условием `has` по `user-agent` на маршрутах `/meetings/:id`, `/yardym/:id`, `/micro-yardym/:id`, `/rituals/:id`. Обычные браузеры по-прежнему получают быстрый статический CDN-бандл SPA без cold start.
- **`scripts/prerender-seo.mjs`:** запускается на этапе `npm run build` после `vite build`, генерирует 22 статических HTML-файла (`dist/<route>/index.html`) с уникальными мета-тегами, `canonical`, `og:image`, JSON-LD и семантическим `<noscript>`-контентом; не раздувает precache Service Worker.
- **`public/og-default.png`:** статическая резервная PNG-карточка `1200×630`.

### Frontend и TWA-упаковка
- **`src/lib/seo.ts` + `src/hooks/useSeoMeta.ts`:** динамическое обновление `document.title`, `meta[name="description"]`, `link[rel="canonical"]`, `og:*`, `twitter:*` и JSON-LD при клиентской навигации.
- **`vite.config.ts` (`VitePWA.manifest`):** добавлены `id`, `display_override`, `prefer_related_applications: false` и 4 `shortcuts`.
- **`src/sw.ts`:** `/.well-known/` добавлен в `denylist` `NavigationRoute`.
- **`public/.well-known/assetlinks.json`:** заготовка Digital Asset Links для `ru.oraza.app` с заголовком `application/json` в `vercel.json`.
- **`twa/` (`twa-manifest.json`, `.gitignore`, `scripts/update-assetlinks.mjs`) + `docs/TWA_PUBLISHING.md`:** готовый конфиг Bubblewrap и пошаговая инструкция сборки `.aab`/`.apk`, добавления SHA-256 отпечатков и публикации в RuStore и Google Play.

## 5. Edge Cases и ограничения

- Недоступность или таймаут Supabase в `/api/meta` или `/api/og`: мгновенный fallback на фирменную общую карточку ORAZA без HTTP 500.
- Невалидный UUID в `/meetings/:id` или `/yardym/:id`: строгая regex-проверка до запроса в Supabase.
- Неизвестный `:cityId` в `/prayer-times/:cityId`: безопасный fallback на выбранный/дефолтный город (`simferopol`) и канонический URL `/prayer-times`.
- Защита от XSS в HTML-ответах `/api/meta`: обязательное экранирование всех текстовых полей из БД и URL-параметров; исключение контактов (`phone`, `organizer_phone`, `organizer_email`) из мета-тегов и JSON-LD.
- Вне Scope v1: автоматическая подпись и публикация `.aab`/`.apk` в CI (требует приватный keystore и аккаунты разработчика RuStore/Google Play — выполняется владельцем по `docs/TWA_PUBLISHING.md`).

## 6. Аналитика и критерии успеха

- **Новые цели Яндекс.Метрики (`src/lib/analytics.ts`):**
  - `meeting_shared` — пользователь поделился встречей села.
  - `prayer_schedule_shared` — пользователь поделился расписанием намазов города.
  - `city_seo_page_viewed` — открытие городской страницы `/prayer-times/:cityId`.
- **Критерии успеха релиза:**
  - `npm run build` (включая `tsc`, `vite build`, `prerender-seo.mjs`) и `tsc -p tsconfig.sw.json --noEmit` проходят с кодом 0.
  - `/api/og` генерирует валидные `1200×630` PNG для всех 4 режимов с читаемой кириллицей и крымскотатарской латиницей.
  - `/api/meta` отдаёт корректные OG/Twitter/JSON-LD теги для ботов без утечки ПДн.
  - `/.well-known/assetlinks.json` и `twa/twa-manifest.json` готовы к сборке `ru.oraza.app`.
  - Миграция `20261229_codex_fixes_villages_and_storage.sql` успешно применена через GitHub Actions.

## 7. План проверки и ручной чек-лист деплоя

- [x] `npx tsc -p tsconfig.sw.json --noEmit && npm run build` проходит без ошибок.
- [x] Сгенерированы 22 пререндеренные HTML-страницы в `dist/` и обновлён `public/sitemap.xml`.
- [x] Автотестами проверены `/api/og`, `/api/meta`, совпадение `api/_lib/prayerCalc.js` с `src/lib/prayerEngine.ts` и `twa/scripts/update-assetlinks.mjs`.
- [x] Визуально проверены сгенерированные PNG-карточки `1200×630` и превью в headless-браузере (`/prayer-times/bakhchysarai`, `/prayer-times`, `/village-meetings`, кнопки «Поделиться»).
- [x] Миграция `20261229_codex_fixes_villages_and_storage.sql` применена через `Deploy Supabase` (GitHub Actions run `52397279856`, `success`).
- [x] Обновлён статус `PUB-16` в `docs/ROADMAP.md`.
