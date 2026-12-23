# Спецификация: PUB-03 — Серверные Feature Toggles и очистка состояния

> Компактная спецификация задачи размера `M`.

## Метаданные

- **ID задачи:** `PUB-03`
- **Размер:** `M`
- **Статус:** `done`
- **Волна:** 1
- **Ветка / PR:** `feat/pub-03-server-toggles-and-state`
- **Зависимости:** —

---

## 1. Цель и контекст

Перенести переключатели разделов и премодерации (`feature_toggles`) из локального `localStorage` (Zustand) в общую таблицу Supabase `public.app_settings`, объединить работу с сессией в едином `AuthContext`, исправить обработку возврата в `AuthCallback`, восстановить приоритет данных из БД в `useEthnoEvents` и убрать устаревшее хранилище `useStore` вместе с отладочными `console.log`.

## 2. Scope

**Делаем:**
- Таблица `public.app_settings` с RLS (`SELECT` для всех, изменение только для `admin`), начальной записью `feature_toggles` и триггером премодерации `BEFORE INSERT` на `public.help_requests`.
- Хук `src/hooks/useFeatureToggles.ts` (SWR + оптимистичное обновление и откат при ошибке) и перевод всех мест использования (`BottomNavigation`, `SectionTabs`, `Home`, `Sections`, `MicroYardym`, `Admin`).
- Удаление устаревшего `src/store/useStore.ts`.
- Общий контекст `src/contexts/AuthContext.tsx` (одна подписка `onAuthStateChange` и один запрос профиля) с реэкспортом `src/hooks/useAuth.ts` и обёрткой `AuthProvider` в `src/App.tsx`.
- Обработка ошибок OAuth/Magic Link, ожидание обмена параметров URL с таймаутом и очистка подписки в `src/pages/AuthCallback.tsx`.
- Приоритет записей из БД над статическим fallback и локальная дата в `src/hooks/useEthnoEvents.ts`, инвалидация SWR-кэша `ethno_events` из `src/pages/Admin.tsx`.
- Удаление отладочных `console.log` в `src/`.

**Не делаем (out of scope):**
- Удаление пакета `zustand` из `package.json` и типов в `src/types/index.ts`.
- Доработка расписания намазов (`PUB-04`) и стабилизация PWA/Push (`PUB-05`).

## 3. Технические изменения

### БД / Миграции (Supabase)
- Файл миграции: `supabase/migrations/20261223_app_settings.sql` (идемпотентно).
- Создаёт `public.app_settings`, включает RLS, задаёт политики чтения для всех и записи для `public.is_admin()`, добавляет дефолтный `feature_toggles` и триггер `tr_enforce_help_request_pre_moderation` на `public.help_requests`.
- Инструкция отката (rollback):
  ```sql
  DROP TRIGGER IF EXISTS tr_enforce_help_request_pre_moderation ON public.help_requests;
  DROP FUNCTION IF EXISTS public.enforce_help_request_pre_moderation();
  DROP TABLE IF EXISTS public.app_settings;
  ```

### API / Edge Functions
- Не требуется.

### Frontend / UI
- `src/hooks/useFeatureToggles.ts`, `src/contexts/AuthContext.tsx`, `src/hooks/useAuth.ts`
- `src/App.tsx`, `src/pages/AuthCallback.tsx`, `src/hooks/useEthnoEvents.ts`
- `src/components/BottomNavigation.tsx`, `src/components/SectionTabs.tsx`
- `src/pages/Home.tsx`, `src/pages/Sections.tsx`, `src/pages/MicroYardym.tsx`, `src/pages/Admin.tsx`
- Очистка отладочных логов в `VillageMeetings.tsx`, `Notifications.tsx`, `useHelpRequests.ts`, `useMeetings.ts`, `usePrayerTimes.ts`.
- Удалён `src/store/useStore.ts`.

## 4. Критерии приёмки (DoD)

- [x] Сборка (`npm run build`) и проверка типов (`tsc`) проходят без ошибок.
- [x] `console.log` и импорты `useStore` в `src/` отсутствуют.
- [x] Переключатели в админ-панели сохраняются в `public.app_settings` и пишутся в журнал действий.
- [x] Миграция `20261223_app_settings.sql` применена через `.github/workflows/deploy-supabase.yml`.
- [x] Обновлён статус задачи в `docs/ROADMAP.md`.

## 5. Риски и ручной чек-лист Supabase

**Возможные риски и как снижаем:**
- Отказ сети при чтении `app_settings` → хук возвращает `DEFAULT_FEATURE_TOGGLES`, чтобы разделы оставались доступными.
- Ошибка записи переключателя в админке → оптимистичный кэш SWR откатывается назад с уведомлением через `toast.error`.

**Ручные шаги после/до мерджа:**
- [ ] Проверить переключение тогглов в `/admin` и их отражение в навигации на `https://oraza.ru`.
