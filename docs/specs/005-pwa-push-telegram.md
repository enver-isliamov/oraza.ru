# Спецификация: `PUB-05` — Стабилизация PWA, Service Worker, Web Push и Telegram-уведомлений

## Метаданные

- **ID задачи:** `PUB-05`
- **Размер:** `M`
- **Статус:** `done`
- **Волна:** 2
- **Ветка:** `feat/pub-05-pwa-push-telegram`
- **Зависимости:** серверная защита функций уведомлений (выполнено ранее)

---

## 1. Цель и проблема

- Ранее в проекте сосуществовали два конфликтующих Service Worker (`public/sw.js` с ручной регистрацией в `src/main.tsx` и `generateSW` из `vite-plugin-pwa`), а также два манифеста (`public/manifest.json` и сгенерированный `manifest.webmanifest`).
- В `public/sw.js` кэшировались все GET-запросы к Supabase без разделения на публичные и персональные данные.
- В схеме БД `public.telegram_users` отсутствовало явное ограничение `UNIQUE(user_id)`, необходимое для безопасного `ON CONFLICT (user_id)` в `generate_telegram_auth_code()`.
- В `src/pages/Notifications.tsx` статус Push проверялся только по `Notification.permission` (без учёта реальной активной `PushSubscription`), отсутствовала кнопка отключения Push, а при недоступности `Notification` мог возникнуть `ReferenceError`.
- В рамках этого же PR закрыты 3 замечания `P2` ревью по `PUB-04`: сохранена реальная широта выше 65°, добавлено живое обновление подсветки следующего намаза и автоматический сдвиг `selectedDate` в полночь на `/prayer-times`.

---

## 2. Реализованные изменения

### Service Worker и PWA (`injectManifest`)
- **`src/sw.ts`** (отдельный `tsconfig.sw.json`, исключён из `tsconfig.json`):
  - Precaching через `precacheAndRoute(self.__WB_MANIFEST)` + `cleanupOutdatedCaches()` + SPA `NavigationRoute`.
  - Очистка устаревших кэшей `oraza-v4`, `oraza-static-v4`, `oraza-api-v4` на `activate`.
  - Селективное `NetworkFirst`-кэширование **только** публичных не-ПДн таблиц (`prayer_times`, `ethno_events`, `rituals`, `ritual_steps`, `app_settings`). Авторизация, профили, уведомления, подписки и жалобы **не кэшируются**.
  - Обработчики `push` (безопасный парсинг JSON, фильтрация внутреннего пути) и `notificationclick` (переход только внутри `self.location.origin` с фокусировкой открытой вкладки).
- **`vite.config.ts`**: переход на `strategies: 'injectManifest'`, единый манифест со всеми размерами иконок (`72`–`512`, отдельные `any` и `maskable` для `192` и `512`).
- Удалены конфликтующие `public/sw.js`, `public/manifest.json` и дублирующая регистрация SW в `src/main.tsx`.
- **`vercel.json`**: добавлены заголовки `Cache-Control: no-cache, no-store, must-revalidate` для `/sw.js` и `max-age=0, must-revalidate` для `/manifest.webmanifest`.

### База данных (Supabase)
- **`supabase/migrations/20261224_telegram_users_unique_and_push.sql`** (идемпотентная миграция):
  - Удаление строк без `user_id` и дедупликация `public.telegram_users` по `user_id` (приоритет у уже привязанного `chat_id`).
  - Установка `NOT NULL` и уникального ограничения `telegram_users_user_id_key` (`UNIQUE (user_id)`), удаление избыточного не-уникального индекса `idx_telegram_users_user_id`.
  - Обновление `public.generate_telegram_auth_code()`: фиксированный `search_path = public`, цикл повторной генерации при коллизии 6-значного кода, явный `REVOKE` от `PUBLIC, anon` и `GRANT EXECUTE` только для `authenticated`.
  - Индекс `idx_push_subscriptions_user_id` на `public.push_subscriptions(user_id)`.

### Интерфейс уведомлений и Telegram
- **`src/pages/Notifications.tsx`**:
  - Честный статус подписки (`subscribed`, `unsubscribed`, `ios_needs_pwa`, `denied`, `unsupported`) с проверкой реальной `PushSubscription` и таймаутом на `serviceWorker.ready`.
  - Кнопка отключения Push с удалением строки из `push_subscriptions`.
  - Компактная карточка Telegram-бота (статус привязки или переход в `/profile` как альтернатива при ограничениях браузера / iOS).
- **`src/pages/Profile.tsx`**:
  - Замена `.single()` на `.maybeSingle()` для `telegram_users` (устраняет 406 у непривязанных аккаунтов).
  - Замена `alert()` на `toast` и добавление ссылки быстрого запуска бота в 1 клик (`https://t.me/OrazaAppBot?start=<код>`).
- **`src/hooks/useNotifications.ts`**: добавлены типы `comment_reply` и `mention`.
- **`src/i18n.ts`**: добавлены переводы `RU` и `CRH`.

### Исправления по ревью `PUB-04`
- **`src/lib/prayerEngine.ts`**: убрано жёсткое ограничение широты до `±65°` (используется фактическая широта до `±89.9°`, fallback применяется только для нерешаемых событий).
- **`src/components/PrayerCountdown.tsx`**, **`src/pages/Home.tsx`**, **`src/pages/PrayerTimes.tsx`**: добавлен колбэк `onNextPrayerChange` для живого обновления подсветки следующего намаза и автоматический сдвиг `selectedDate` в полночь на `/prayer-times`, если выбран текущий день.

---

## 3. Откат SQL-миграции

```sql
DROP INDEX IF EXISTS public.idx_push_subscriptions_user_id;
ALTER TABLE public.telegram_users DROP CONSTRAINT IF EXISTS telegram_users_user_id_key;
ALTER TABLE public.telegram_users ALTER COLUMN user_id DROP NOT NULL;
CREATE INDEX IF NOT EXISTS idx_telegram_users_user_id ON public.telegram_users(user_id);
```

---

## 4. Проверка

- `npx tsc -p tsconfig.sw.json --noEmit` — успешно.
- `npm run build` (`tsc && vite build`) — успешно; в собранном `dist/sw.js` присутствуют precache-манифест, обработчики `push` и `notificationclick`.
- Автопроверка `prayerEngine.ts` (включая `67.5°N` на равноденствие и полярное лето) — успешно.
- Ручная проверка на реальных устройствах: Android Chrome (установка + Web Push + переход по клику), iOS Safari (добавление на экран «Домой» + Push или альтернатива Telegram), генерация кода привязки Telegram и переход по ссылке в 1 клик.
