# Настройка входа через Яндекс ID (`PUB-17`)

Код авторизации через Яндекс уже встроен в ORAZA (фронтенд + Edge Function `yandex-auth`). Чтобы кнопка **«Войти через Яндекс»** заработала на бою, выполните 4 шага (~5 минут).

---

## 1. Создайте приложение в Яндекс OAuth

1. Перейдите на https://oauth.yandex.ru/client/new (войдите под своим рабочим аккаунтом Яндекса).
2. Заполните поля:
   - **Название сервиса:** `ORAZA`
   - **Иконка:** загрузите `public/icon-192x192.png`
   - **Платформа:** выберите **Веб-сервисы**
   - **Redirect URI:** укажите строго:
     ```text
     https://oraza.ru/auth/yandex/callback
     ```
   - **Suggest Hostname (если есть поле):** `https://oraza.ru`
3. В разделе **Доступ к данным** отметьте только 3 минимальных права:
   - `login:email` — адрес электронной почты
   - `login:info` — имя / отображаемое имя
   - `login:avatar` — аватар профиля
4. В разделе **Контактная почта** укажите `support@oraza.ru`.
5. Нажмите **Создать приложение**.

---

## 2. Скопируйте `ClientID` и `Client secret`

На странице созданного приложения скопируйте:
- **ClientID**
- **Client secret**

---

## 3. Добавьте секреты в GitHub

1. Откройте репозиторий на GitHub → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
2. Добавьте два секрета:
   - `YANDEX_CLIENT_ID` — значение `ClientID`
   - `YANDEX_CLIENT_SECRET` — значение `Client secret`

---

## 4. Примените секреты в Supabase

Откройте вкладку **Actions** в репозитории → **Deploy Supabase** → **Run workflow**:
- `sync_secrets`: **`true`**
- `deploy_functions`: **`true`**
- `verify_endpoints`: **`true`**
- `migration_file`: оставить пустым

После зелёного завершения кнопка **«Войти через Яндекс»** на `https://oraza.ru/login` автоматически заработает без повторной сборки сайта.

> Пока секреты не добавлены, кнопка безопасно показывает сообщение о том, что вход через Яндекс подключается, и предлагает войти через Google или по e-mail (Magic Link).
