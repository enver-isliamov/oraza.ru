# PUB-21 — Профиль мастера `/masters/:id`, редактирование, фильтры и динамические OG-карточки

- **Статус:** `done`
- **Волна:** 6
- **Размер:** `M`
- **Зависимости:** `PUB-15`, `PUB-20b`
- **Затрагивает миграции БД:** нет (используются существующие таблицы, RLS и триггер `guard_community_master_moderation`)

## Цель
Сделать каталог «Мастера сообщества» удобным для распространения в мессенджерах и самостоятельного управления карточками: отдельная ссылка на каждого мастера с превью-карточкой, редактирование своей заявки автором, фильтр «С фото» и сортировка.

## Что реализовано

### 1. Публичный профиль `/masters/:id` и редактирование автором
- **`src/hooks/useMasters.ts`**:
  - `isValidMasterUuid()` и `useMasterById()` для безопасной загрузки карточки по UUID.
  - `updateMaster()` обновляет только редактируемые поля контента (без полей модерации/верификации/агрегатов); БД-триггер автоматически отправляет изменённую одобренную/отклонённую карточку на повторную модерацию.
- **Переиспользуемые компоненты** (без дублирования логики между модалкой и страницей):
  - `src/components/MasterFormDialog.tsx` — единая форма создания и редактирования карточки с предупреждением о повторной модерации.
  - `src/components/MasterPortfolioSection.tsx` — галерея, лайтбокс, сжатая загрузка до 6 фото и удаление.
  - `src/components/MasterReviewsSection.tsx` — антифрод-форма отзыва (1 отзыв/пользователь, запрет самооценки, премодерация) и список одобренных отзывов.
  - `src/components/MasterDetailDialog.tsx` — компактное окно из каталога со ссылкой «Открыть страницу» на `/masters/:id`.
- **`src/pages/MasterDetail.tsx`** + ленивый маршрут `/masters/:id` в `src/App.tsx`:
  - Кнопки «Назад», «Поделиться» и «Редактировать» (для автора).
  - Карточка с бейджами, рейтингом, тегами обрядов, контактами, встроенными секциями портфолио и отзывов и состоянием 404 для невалидного/отсутствующего UUID.
- **`src/pages/MastersCatalog.tsx`**:
  - Фильтр **«С фото»**, сортировка (**«Рекомендуемые» / «По рейтингу» / «Новые»**).
  - Кликабельные заголовки на `/masters/:id`, кнопка «Поделиться» на каждой карточке и кнопка «Редактировать» в «Моих заявках».

### 2. Динамические OG-карточки и bot-meta (без PII)
- `api/_lib/supabasePublic.js`: `fetchPublicMaster(id)` — выбирает только публичные поля одобренных карточек (`status=eq.approved`), без телефонов, Telegram и `author_id`.
- `api/_lib/sectionsMeta.js`: `MASTER_CATEGORY_LABELS`.
- `api/_lib/ogRenderer.js`: режим `type=master` (`1200×630` PNG, только поддерживаемые глифы шрифта — `Рейтинг X.Y (N)`).
- `api/og.js`: поддержка `/api/og?type=master&id=<uuid>`.
- `api/meta.js`: поддержка `type=master` с `LocalBusiness` JSON-LD (включая `aggregateRating` при наличии отзывов) и XSS-экранированием.
- `vercel.json`: bot-only rewrite для `/masters/:id`.

### 3. Исправления надёжности (Codex PR #34 / PR #35)
- `src/hooks/useMasterExtras.ts`: `cleanupMasterPortfolioFiles()` возвращает ошибку при сбое чтения/удаления, добавлен глобальный `drainMasterPortfolioCleanupQueue()` (до 100 записей очереди).
- `src/hooks/useMasters.ts`: `deleteMaster()` отменяет удаление при ошибке очистки и вызывает `drainMasterPortfolioCleanupQueue()` после удаления.
- `src/components/AdminMastersTab.tsx`: автоматический запуск `drainMasterPortfolioCleanupQueue()` при открытии вкладки админом.
- `supabase/migrations/20261230_wave5_reminders_and_admin_alerts.sql`: функция `alert_staff_on_meeting_fund_insert()` синхронизирована с проверкой изменения `fund_cloudtips_url` и привязана к `public.meetings` (безопасный порядок при полном прогоне миграций).

## Проверки
- `npm run verify` (включая проверку `api/og?type=master`, `api/meta?type=master` без PII и XSS, и все 5 bot-rewrite в `vercel.json`).
- Мобильный аудит (`390×844`) `/masters` и `/masters/not-a-uuid` в RU и `crh-Latn`.
