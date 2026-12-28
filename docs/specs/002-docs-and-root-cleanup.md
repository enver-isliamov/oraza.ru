# Спецификация: PUB-02 — Реорганизация документации и чистка корня репозитория

> Компактная спецификация задачи размера `S`.

## Метаданные

- **ID задачи:** `PUB-02`
- **Размер:** `S`
- **Статус:** `done`
- **Волна:** 1
- **Ветка / PR:** `feat/wave1-legal-and-docs`
- **Зависимости:** предварительная внутренняя подготовка (выполнена)

---

## 1. Цель и контекст

Убрать устаревшие рабочие файлы из корня репозитория, добавить базовую конфигурацию `.gitignore` и `.env.example`, а также актуализировать публичную документацию (`README.md` и `DEPLOY_GUIDE.md`) под текущий стек и основной домен `https://oraza.ru`.

## 2. Scope

**Делаем:**
- Добавление `.gitignore` (`node_modules/`, `dist/`, `.env*` с исключением `!.env.example`, логи, локальные файлы редакторов и Supabase CLI).
- Добавление `.env.example` с безопасными плейсхолдерами (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SUPPORT_URL`, `VITE_VAPID_PUBLIC_KEY`).
- Уточнение необязательных переменных в `src/vite-env.d.ts`.
- Замена жёстко заданной ссылки на проект Supabase в `src/pages/Admin.tsx` на вычисляемую из `VITE_SUPABASE_URL` (с безопасным fallback на `https://supabase.com/dashboard` и `rel="noopener noreferrer"`).
- Удаление устаревших корневых документов (`Todo.MD`, `Instruction.MD`, `Offer.MD`, `_01`).
- Переписывание `README.md` и `DEPLOY_GUIDE.md` под `https://oraza.ru`, Vercel, Supabase и `.github/workflows/deploy-supabase.yml`.

**Не делаем (out of scope):**
- Изменение исторических SQL-миграций в `supabase/migrations/`.
- Рефакторинг кода хуков и состояния (`PUB-03`).

## 3. Технические изменения

### БД / Миграции (Supabase)
- Не требуется.

### API / Edge Functions
- Не требуется.

### Frontend / UI
- `src/vite-env.d.ts` — `VITE_SUPPORT_URL` и `VITE_VAPID_PUBLIC_KEY` помечены как необязательные.
- `src/pages/Admin.tsx` — ссылка `Dashboard →` формируется динамически из `import.meta.env.VITE_SUPABASE_URL`.

## 4. Критерии приёмки (DoD)

- [x] `git status` не показывает `node_modules/` и `dist/` как неотслеживаемые каталоги.
- [x] Устаревшие корневые файлы удалены, ссылки в `src/` на них отсутствуют.
- [x] `README.md`, `DEPLOY_GUIDE.md` и `.env.example` не содержат идентификаторов боевого проекта и устаревших доменов.
- [x] Сборка (`npm run build`) и проверка типов (`tsc`) проходят без ошибок.
- [x] Обновлён статус задачи в `docs/ROADMAP.md`.

## 5. Риски и ручной чек-лист Supabase

**Возможные риски и как снижаем:**
- Отсутствие переменных при локальной сборке → `.env.example` документирует все используемые `VITE_*` ключи, а ссылка в `Admin.tsx` имеет безопасный fallback.

**Ручные шаги после/до мерджа:**
- Не требуются.
