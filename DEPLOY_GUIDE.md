# ORAZA — инструкция по развёртыванию

Актуальное руководство по деплою приложения [`https://oraza.ru`](https://oraza.ru) на **Vercel** + **Supabase** с автоматизацией миграций и Edge Functions через **GitHub Actions**.

---

## 1. Деплой фронтенда на Vercel

1. Импортируйте репозиторий в Vercel.
2. Параметры сборки:
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Подключите основной домен: `https://oraza.ru`.
4. Настройте переменные окружения (**Project Settings → Environment Variables**), ориентируясь на [`.env.example`](.env.example):

| Переменная | Обязательна | Назначение |
|---|---|---|
| `VITE_SUPABASE_URL` | Да | URL проекта Supabase (`https://<project>.supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | Да | Публичный `anon` ключ Supabase |
| `VITE_SUPPORT_URL` | Нет | Ссылка поддержки формата `https://pay.cloudtips.ru/...` |
| `VITE_VAPID_PUBLIC_KEY` | Нет | Публичный VAPID-ключ для Web Push |

Маршрутизация SPA и заголовки безопасности (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`) задаются в `vercel.json`.

---

## 2. Настройка Supabase

### 2.1 Auth и URL-редиректы
- **Authentication → URL Configuration:**
  - `Site URL`: `https://oraza.ru`
  - `Redirect URLs`: `https://oraza.ru/auth/callback`
- **Authentication → Providers:**
  - Включите **Email** (Magic Link).
  - Включите **Google OAuth** и укажите callback URL вашего Supabase-проекта в Google Cloud Console.
- _(Опционально)_ Обновите шаблон письма Magic Link в разделе **Email Templates** на русский/крымскотатарский язык.

### 2.2 Storage
- Создайте бакет `avatars` для хранения пользовательских аватаров (разрешённые типы на клиенте: JPG, PNG, WebP, до 2 МБ).

### 2.3 Миграции БД и Edge Functions
- SQL-миграции находятся в `supabase/migrations/`.
- Edge Functions находятся в `supabase/functions/`:
  - `telegram-bot` — привязка аккаунта и отправка уведомлений в Telegram.
  - `send-push` — отправка Web Push уведомлений.
- Все функции требуют настроенных секретов среды выполнения (`SITE_URL`, `VAPID_SUBJECT`, `INTERNAL_FUNCTION_SECRET`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_BOT_TOKEN`, `PUSH_PUBLIC_KEY`, `PUSH_PRIVATE_KEY`) и секретов Vault (`edge_functions_base_url`, `internal_function_secret`).

---

## 3. GitHub Actions (`deploy-supabase.yml`)

Для безопасного управления Supabase из репозитория предусмотрен ручной workflow [`.github/workflows/deploy-supabase.yml`](.github/workflows/deploy-supabase.yml) (`workflow_dispatch`).

### Необходимые GitHub Actions Secrets
Задайте их в **Settings → Secrets and variables → Actions**:
- `SUPABASE_ACCESS_TOKEN` — персональный токен доступа Supabase Management API
- `SUPABASE_PROJECT_REF` — идентификатор проекта Supabase
- `INTERNAL_FUNCTION_SECRET` — внутренний секрет для вызовов Edge Functions из триггеров БД
- `TELEGRAM_WEBHOOK_SECRET` — секретный токен webhook Telegram (`[A-Za-z0-9_-]`)
- `TELEGRAM_BOT_TOKEN` — токен Telegram-бота

### Параметры ручного запуска
- `sync_secrets` — синхронизировать секреты Edge Functions.
- `deploy_functions` — задеплоить `telegram-bot` и `send-push` (`--no-verify-jwt`).
- `register_telegram_webhook` — зарегистрировать webhook Telegram с `secret_token`.
- `sync_vault_secrets` — обновить значения в Supabase Vault.
- `migration_file` — путь к одному файлу миграции (`supabase/migrations/YYYYMMDD_name.sql`).
- `verify_endpoints` — проверить, что неавторизованный POST к функциям возвращает `HTTP 401`.

---

## 4. Чек-лист проверки после деплоя

- [ ] `npm run build` (`tsc && vite build`) проходит без ошибок.
- [ ] Открываются публичные разделы на `https://oraza.ru`, включая `/privacy` и `/terms`.
- [ ] Работает вход по Magic Link и/или Google OAuth с редиректом на `/auth/callback`.
- [ ] На экране входа отображается согласие с Условиями использования и Политикой конфиденциальности.
- [ ] Создание/редактирование обращений и встреч работает корректно, ссылки CloudTips проходят валидацию.
- [ ] Неавторизованный вызов Edge Functions отклоняется с `HTTP 401`.
