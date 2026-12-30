# Спецификация фичи: PUB-18 — Спринт к Рамазану 2027 (напоминания, карточки шаринга, офлайн-устойчивость)

## Метаданные

- **ID задачи:** `PUB-18`
- **Размер:** `L`
- **Статус:** `done`
- **Волна:** 5
- **Ветка / PR:** `feat/wave5-ramadan-reminders-ci-villages-alerts` / PR #31
- **Зависимости:** `PUB-04`, `PUB-05`, `PUB-10`

## 1. Проблема и ценность для сообщества

Перед Рамазаном 2027 (~8 февраля) пользователям важно:
1. Не пропускать сухур, ифтар и ежедневные намазы — получать точные напоминания по своему городу Крыма через Web Push и Telegram-бота без дубликатов.
2. Делиться расписанием сухура/ифтара и намазов красивой PNG-открыткой в мессенджерах и сторис.
3. Уверенно пользоваться расписанием, трекером Рамазана и обрядами при нестабильном мобильном интернете или в авиарежиме.

## 2. Реализация

1. **База данных (`supabase/migrations/20261230_wave5_reminders_and_admin_alerts.sql`):**
   - Таблица `public.prayer_reminder_settings` с настройками города (12 городов Крыма), флагов `suhur_enabled`, `iftar_enabled`, `prayers_enabled`, `only_during_ramadan`, `lead_minutes` (`5/10/15/30/45`) и языка (`ru`, `crh-Cyrl`, `crh-Latn`). RLS: доступ только владельцу (`auth.uid() = user_id`).
   - Таблица `public.prayer_reminder_deliveries` с составным ключом `(user_id, reminder_date, event_key)` для атомарной защиты от дублей. RLS включён, клиентские политики отсутствуют.
   - Идемпотентное расписание `pg_cron` (`oraza-prayer-reminders-5m`, каждые 5 минут) в защищённом блоке `DO $$` (не падает, если расширение отключено).
   - **Откат:** `SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'oraza-prayer-reminders-5m'; DROP TABLE IF EXISTS public.prayer_reminder_deliveries, public.prayer_reminder_settings CASCADE;`.
2. **Edge Function `supabase/functions/prayer-reminders/index.ts`:**
   - 0 внешних зависимостей, авторизация по `INTERNAL_FUNCTION_SECRET` (`timingSafeEqualStr`, иначе HTTP `401`).
   - Автономный расчёт расписания по 12 городам Крыма (паритет с `api/_lib/prayerCalc.js` и `src/lib/prayerEngine.ts`).
   - Защита от двойной отправки `fajr`/`maghrib`, если уже включены `suhur`/`iftar`, плюс поддержка перехода через полночь.
   - Вставка локализованного уведомления в `public.user_notifications` (`type = 'prayer_reminder'`), откуда существующие триггеры автоматически доставляют Web Push и Telegram.
3. **Интерфейс настроек (`/notifications#reminders`):**
   - Хук `src/hooks/usePrayerReminders.ts` с мягкой обработкой случая, когда миграция ещё не применена.
   - Карточка настроек в `src/pages/Notifications.tsx` с подсказкой о подключении Push/Telegram.
4. **Карточки для шаринга (`api/og.js`, `api/_lib/ogRenderer.js`):**
   - Новый режим `/api/og?type=ramadan&city=<cityId>` (`1200×630` PNG) с датой, обратным отсчётом до Рамазана (или номером дня) и крупными карточками Сухура/Ифтара.
   - Параметр `?download=1` для скачивания PNG в режимах `ramadan` и `city` (`Content-Disposition: attachment`).
   - Кнопки «Поделиться», «Открытка PNG» и «Напоминания» в `src/pages/Ramadan.tsx` и кнопка скачивания PNG в `src/pages/PrayerTimes.tsx`.
5. **Офлайн-устойчивость:**
   - Компонент `src/components/OfflineBanner.tsx`, смонтированный в `src/components/Layout.tsx`.
   - Кэширование публичной таблицы `community_masters` в `src/sw.ts`.

## 3. Аналитика и проверка

- Новые цели Яндекс.Метрики: `ramadan_card_shared`, `prayer_reminder_saved`.
- Проверяется через `npm test`, `npm run verify` и мобильный браузерный аудит (`390×844`).
- Деплой миграции и функции выполняется через `Deploy Supabase` после обновления токена доступа в секретах репозитория.
