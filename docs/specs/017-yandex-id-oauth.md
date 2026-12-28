# Спецификация фичи: PUB-17 — Авторизация через Яндекс ID (OAuth 2.0)

## Метаданные

- **ID задачи:** `PUB-17`
- **Размер:** `M`
- **Статус:** `done`
- **Волна:** 4
- **Ветка / PR:** `feat/wave4-rituals-masters-yandex-map-audit` / PR #29
- **Зависимости:** —

## 1. Цель

Добавить удобный для пользователей из РФ и Крыма вход через **Яндекс ID** наравне с Google OAuth и Magic Link — без зависимости от зарубежных провайдеров и без нарушения политики 152-ФЗ.

## 2. Архитектура (0 внешних зависимостей)

1. **Edge Function `supabase/functions/yandex-auth/index.ts`** (`--no-verify-jwt`, CORS для `https://oraza.ru`, `https://www.oraza.ru` и preview-доменов Vercel):
   - `POST { action: 'start', nonce }`: проверяет наличие `YANDEX_CLIENT_ID` и `YANDEX_CLIENT_SECRET` (иначе `503 { error: 'yandex_not_configured' }`), подписывает `state = base64url({ nonce, exp }).hmac_sha256` (TTL 10 мин) с помощью `INTERNAL_FUNCTION_SECRET`, возвращает `authorize_url`.
   - `POST { action: 'exchange', code, state, nonce }`: проверяет подпись `state` (timing-safe), TTL и совпадение `nonce`; обменивает `code` в `https://oauth.yandex.ru/token`; читает профиль `https://login.yandex.ru/info?format=json`; создаёт/подтверждает сессию через GoTrue Admin API (`POST /auth/v1/admin/generate_link`, `type: 'magiclink'`); обновляет базовые поля профиля (`name`, `avatar_url`, `provider = 'yandex'`) **не затрагивая `role`**; возвращает `{ token_hash, email, type: 'magiclink' }`.
2. **Frontend:**
   - `AuthContext.signInWithYandex()` генерирует случайный `nonce` (`sessionStorage`), вызывает `yandex-auth` (`action: 'start'`) и перенаправляет на `authorize_url`.
   - `src/pages/YandexCallback.tsx` (`/auth/yandex/callback`) сверяет `nonce`, вызывает `exchange`, выполняет `supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })` и ведёт пользователя в `/profile`.
   - В `src/pages/Login.tsx` добавлена кнопка «Войти через Яндекс» (с проверкой чекбокса согласия 152-ФЗ и целью `login_yandex_click`).
3. **CSP (`vercel.json`):** `https://avatars.yandex.net` добавлен в `img-src`.
4. **Активация:** по инструкции [YANDEX_OAUTH_SETUP.md](../YANDEX_OAUTH_SETUP.md) владелец создаёт приложение в Yandex OAuth, добавляет `YANDEX_CLIENT_ID` и `YANDEX_CLIENT_SECRET` в GitHub Secrets и запускает `Deploy Supabase`.
5. **Деплой Edge Function:** `yandex-auth` задеплоена успешно (`Deploy Supabase` run `52403978844`).
