# Спецификация задачи: PUB-20a — Уведомления админу и расширение базы сёл Крыма (300+)

## Метаданные

- **ID задачи:** `PUB-20a`
- **Размер:** `M`
- **Статус:** `done`
- **Волна:** 5
- **Ветка / PR:** `feat/wave5-ramadan-reminders-ci-villages-alerts` / PR #30
- **Зависимости:** `PUB-14`, `PUB-15`

## 1. Цель

1. Ускорить модерацию контента: автоматически оповещать администраторов и модераторов через уже работающие каналы (Web Push и Telegram-бот) при появлении новых заявок, срочных обращений и неподтверждённых сборов.
2. Покрыть в разделе «Койдешлер» весь Крым, включая западные и северные районы (Саки, Евпатория, Черноморское, Раздольное, Первомайское, Красноперекопск/Армянск), доведя справочник со 158 до 300+ сёл.

## 2. Реализация

1. **Авто-уведомления для персонала (`supabase/migrations/20261230_wave5_reminders_and_admin_alerts.sql`):**
   - Функция `public.notify_staff_event(p_title, p_body, p_link, p_exclude_user_id)` (`SECURITY DEFINER`, `search_path = public`, закрыта от `PUBLIC`/`anon`/`authenticated`), создаёт записи `type = 'admin_alert'` в `public.user_notifications` для всех пользователей с `role IN ('admin', 'moderator')`.
   - Триггеры `AFTER INSERT`:
     - `public.community_masters` (`status = 'pending'`) — новая заявка мастера;
     - `public.help_requests` (`status = 'pending' OR urgency = 'urgent'`) — срочное или премодерируемое обращение;
     - `public.village_meetings` (указана ссылка `fund_cloudtips_url` и `fund_verified = false`) — новый сбор на проверку;
     - `public.reports` (опционально, под защитой `to_regclass('public.reports') IS NOT NULL`) — новая жалоба.
   - В `src/pages/Notifications.tsx` и `src/i18n.ts` добавлены иконка и подпись типа `admin_alert`.
2. **Справочник сёл Крыма (`src/data/villages.ts`):**
   - Количество районов/регионов расширено с **14 до 20**: добавлены Сакский, Евпаторийский, Черноморский, Раздольненский, Первомайский и Красноперекопский/Армянский регионы.
   - База увеличена со **158 до 345** сёл с сохранением всех прежних `id` (профили и встречи остаются полностью совместимыми).
   - Целостность координат, уникальность ID, отсутствие кириллицы в `historicalCrh` и `nameCrh` гарантированы тестом `tests/crh-translit-and-villages.test.mjs`.

## 3. Проверка

- Автоматический тест `tests/crh-translit-and-villages.test.mjs` и мобильный аудит карты 2.0 и фильтра районов в `/village-meetings?tab=directory`.
