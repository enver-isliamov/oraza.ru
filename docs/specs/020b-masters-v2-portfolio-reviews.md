# PUB-20b — «Мастера 2.0»: портфолио и отзывы с антифродом

- **Статус:** `done`
- **Волна:** 5
- **Размер:** `L`
- **Зависимости:** `PUB-15`
- **Pull Request:** #32

## Цель
Добавить в каталог «Мастера сообщества» (`/masters`) визуальное портфолио работ (до 6 сжатых фото на карточку) и проверенные отзывы со звёздным рейтингом, защищённые от накрутки и самооценки на уровне базы данных. Также в рамках этого релиза закрыты 2 замечания автопроверки (Codex) по PR #31.

## Архитектура

### 1. Исправления по PR #31
- **`supabase/functions/prayer-reminders/index.ts`**: добавлен откат (`DELETE`) строки из `prayer_reminder_deliveries`, если запрос `POST /rest/v1/user_notifications` завершился ошибкой или исключением — доставка остаётся доступной для повтора в следующем 5-минутном запуске.
- **`supabase/migrations/20261230_wave5_masters_v2_and_fixes.sql`**: триггер `on_meeting_fund_staff_alert` перенесён с несуществующей `public.village_meetings` на реальную таблицу `public.meetings` (`AFTER INSERT OR UPDATE OF fund_cloudtips_url`).

### 2. База данных и Storage (`20261230_wave5_masters_v2_and_fixes.sql`)
- **`public.community_masters`**: добавлены вычисляемые колонки `rating_avg`, `reviews_count`, `photos_count`. Обновлён триггер `guard_community_master_moderation()` — прямые изменения агрегатов клиентом блокируются (`42501`), а вложенные системные пересчёты (`pg_trigger_depth() > 1` и локальная настройка `oraza.sync_master_aggregates = 'on'`) не сбрасывают статус модерации карточки.
- **`public.master_portfolio_photos`** + публичный bucket **`master-portfolio`** (JPG/PNG/WebP до 2 МБ):
  - Путь хранения: `<author_id>/<master_id>/<uuid>.<ext>`.
  - Лимит 6 фото на карточку контролируется на уровне таблицы (`pg_advisory_xact_lock`) и `storage.objects` (`can_upload_master_portfolio_object`).
  - Очередь очистки `master_portfolio_storage_cleanup_queue` сохраняет пути файлов при каскадном удалении карточки в БД.
  - Триггер `tr_sync_master_photos_count` автоматически пересчитывает `photos_count`.
- **`public.master_reviews`**:
  - Уникальное ограничение `UNIQUE (master_id, author_id)` (1 отзыв на пару пользователь + мастер).
  - Триггер `guard_master_review()` запрещает отзывы на неодобренные карточки, запрещает самооценку (включая сотрудников), сбрасывает статус в `'pending'` при редактировании текста/оценки автором и блокирует изменение полей модерации обычными пользователями.
  - Триггер `tr_sync_master_rating_aggregates` пересчитывает `rating_avg` и `reviews_count` только по `status = 'approved'`.
  - Триггер `on_master_review_pending_alert` уведомляет сотрудников через `notify_staff_event`.
  - RPC `moderate_master_review(p_review_id, p_status, p_note)` (`SECURITY DEFINER`, проверка `is_staff()`, запись в `audit_logs`).

### 3. Клиентская часть (0 новых зависимостей)
- `src/lib/imageCompress.ts`: валидация MIME/размера (до 10 МБ на входе, до 2 МБ на выходе), `isSafePortfolioImageUrl`, валидация отзыва и клиентское сжатие через Canvas (WebP с откатом на JPEG, макс. сторона 1280px).
- `src/hooks/useMasterExtras.ts`: пакетная загрузка фото для каталога (`useBatchMasterPhotos` без N+1), загрузка/удаление фото, отзывы и модерация.
- `src/components/MasterDetailDialog.tsx`: окно карточки с вкладками «Портфолио» (сетка, лайтбокс, загрузка/удаление для владельца и модератора) и «Отзывы» (форма оценки 1–5 с антифрод-подсказками, статус премодерации).
- `src/pages/MastersCatalog.tsx`: звёздный рейтинг, лента превью портфолио, кнопки «Фото и отзывы» и «Портфолио (N/6)» в «Мои заявки».
- `src/components/AdminMastersTab.tsx`: переключатель «Карточки / Отзывы» со счётчиками ожидающих и модерацией отзывов.
- `src/lib/analytics.ts`: цели `master_photo_uploaded`, `master_review_submitted`.
- `src/i18n.ts`: полные переводы RU и `crh-Latn` (без кириллицы в латинице).

## План отката (SQL)
```sql
DROP TABLE IF EXISTS public.master_reviews;
DROP TABLE IF EXISTS public.master_portfolio_photos;
DROP TABLE IF EXISTS public.master_portfolio_storage_cleanup_queue;
DROP FUNCTION IF EXISTS public.moderate_master_review(uuid, text, text);
DROP FUNCTION IF EXISTS public.recalculate_master_rating(uuid);
DROP FUNCTION IF EXISTS public.recalculate_master_photos_count(uuid);
DROP FUNCTION IF EXISTS public.can_upload_master_portfolio_object(text);
DROP FUNCTION IF EXISTS public.can_delete_master_portfolio_object(text);
DROP POLICY IF EXISTS "Public read master portfolio" ON storage.objects;
DROP POLICY IF EXISTS "Owners and staff upload master portfolio" ON storage.objects;
DROP POLICY IF EXISTS "Owners and staff delete master portfolio" ON storage.objects;
DELETE FROM storage.buckets WHERE id = 'master-portfolio';
ALTER TABLE public.community_masters
  DROP COLUMN IF EXISTS rating_avg,
  DROP COLUMN IF EXISTS reviews_count,
  DROP COLUMN IF EXISTS photos_count;
```

## Проверки
- `npm run verify` (10/10 включая 4 набора `node --test`).
- Мобильный аудит (`390×844`) маршрута `/masters` в RU / QRM (кириллица) / QRM (латиница).
- Деплой миграции `20261230_wave5_masters_v2_and_fixes.sql` и обновлённой функции `prayer-reminders` через GitHub Actions.
