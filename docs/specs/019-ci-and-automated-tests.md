# Спецификация задачи: PUB-19 — Автотесты и GitHub Actions CI

## Метаданные

- **ID задачи:** `PUB-19`
- **Размер:** `M`
- **Статус:** `done`
- **Волна:** 5
- **Ветка / PR:** `feat/wave5-ramadan-reminders-ci-villages-alerts` / PR #31
- **Зависимости:** —

## 1. Цель

Автоматически проверять каждый Pull Request и коммит в `main` до деплоя в продакшен, не добавляя новых npm-зависимостей и тяжёлых тестовых фреймворков.

## 2. Реализация

1. **Скрипт `npm test` (`package.json`):** использует встроенный в Node.js 22 раннер `node --test tests/*.test.mjs` и существующий `esbuild` для импорта TypeScript-модулей.
2. **Набор модульных тестов (`tests/`):**
   - `tests/prayer-and-ramadan.test.mjs`: паритет `src/lib/prayerEngine.ts`, `api/_lib/prayerCalc.js` и встроенного расчёта в `supabase/functions/prayer-reminders/index.ts` по 12 городам Крыма и граничным датам (включая Рамазан 2027, солнцестояния, високосный день `2028-02-29`), строгий порядок `fajr < sunrise < dhuhr < asr < maghrib < isha`, направление Киблы, фазы `getRamadanStatus` и `getSuhurIftarCountdown`.
   - `tests/url-and-security.test.mjs`: валидация `CloudTips`, ссылок поддержки, подтверждений, сайтов мастеров и Telegram-хендлов; защита `/api/og` (`type=ramadan`, `?download=1`); базовые проверки безопасности Edge Functions (`timingSafeEqualStr`, HTTP `401`).
   - `tests/crh-translit-and-villages.test.mjs`: сохранение плейсхолдеров, тегов, ссылок и арабского текста в `crhTranslit.ts`, отсутствие дефекта `U+0307`, целостность справочника сёл Крыма (20 районов, 300+ сёл, уникальные ID, координаты в границах Крыма, 0 кириллицы в `historicalCrh`, сохранность базовых ID).
3. **Расширение `scripts/verify-release.mjs` (`npm run verify`):**
   - Проверка генерации PNG для `/api/og?type=ramadan&city=bakhchysarai`.
   - Десятый шаг `[10/10]` запускает `npm test`.
4. **GitHub Actions (`.github/workflows/ci.yml`):**
   - Запуск `npm ci && npm run verify` на каждый `pull_request` и `push` в `main` с минимальными правами (`contents: read`).

## 3. Проверка

- Локальный запуск `npm test` и `npm run verify` проходит с кодом `0`.
