# Публикация ORAZA в RuStore и Google Play (TWA)

Готовый проект Trusted Web Activity (TWA) для пакета **`ru.oraza.app`**, открывающего `https://oraza.ru` в полноэкранном режиме без адресной строки браузера.

---

## 1. Требования

- **Node.js** 18+ (рекомендуется 22 LTS)
- **JDK 17** (`keytool`, сборка Android)
- **Bubblewrap CLI**:
  ```bash
  npm install -g @bubblewrap/cli
  ```

---

## 2. Генерация release-ключа (один раз)

> Храните `android.keystore` и пароли **вне репозитория** (они уже добавлены в `twa/.gitignore`). Сделайте резервную копию!

```bash
cd twa
keytool -genkeypair \
  -keystore ./android.keystore \
  -alias oraza-release \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

Получите SHA-256 отпечаток сертификата:

```bash
keytool -list -v -keystore ./android.keystore -alias oraza-release | grep SHA256
```

---

## 3. Привязка домена (Digital Asset Links)

Без корректного `https://oraza.ru/.well-known/assetlinks.json` в приложении будет отображаться строка браузера сверху.

Добавьте отпечатки через готовый скрипт (можно передать сразу несколько ключей — например, локальный release-ключ, ключ **Google Play App Signing** и ключ **RuStore**):

```bash
node twa/scripts/update-assetlinks.mjs \
  AA:BB:CC:...:FF \
  11:22:33:...:99
```

Затем закоммитьте обновлённый `public/.well-known/assetlinks.json`, задеплойте на Vercel и убедитесь, что файл доступен по адресу:

- `https://oraza.ru/.well-known/assetlinks.json` (`Content-Type: application/json`, HTTP `200`).

---

## 4. Сборка `.aab` (Google Play) и `.apk` (RuStore)

Из каталога `twa/`:

```bash
bubblewrap update
bubblewrap build
```

На выходе появятся:
- `app-release-bundle.aab` — для загрузки в **Google Play Console**.
- `app-release-signed.apk` — для загрузки в **RuStore Консоль**.

Перед каждым новым релизом увеличивайте `appVersionCode` (и при необходимости `appVersionName`) в `twa/twa-manifest.json`.

---

## 5. Данные для карточек магазинов

| Поле | Значение |
|---|---|
| Package ID | `ru.oraza.app` |
| Название | `ORAZA — Крымскотатарское приложение` |
| Краткое описание | Расписание намазов в Крыму, Кибла, Рамазан, этно-календарь, Микро-Ярдым и Койдешлер |
| Категория | Образ жизни / Справочники |
| Возрастной рейтинг | `0+` (RuStore) / `Everyone` (Google Play) |
| Политика конфиденциальности | `https://oraza.ru/privacy` |
| Условия использования | `https://oraza.ru/terms` |
| Поддержка (email) | `support@oraza.ru` |
| Иконка | `public/icon-512x512.png` |
| Промо-изображение (`1200×630`) | `public/og-default.png` |

---

## 6. Особенности модерации

- **Google Play:** в разделе *Data Safety* укажите, что приложение собирает данные профиля/входа (при авторизации через Google / Magic Link) и аналитику Яндекс.Метрики с маскированием полей, не содержит сторонних рекламных SDK и позволяет удалить аккаунт или обратиться на `support@oraza.ru`.
- **RuStore:** в комментарии для модератора укажите, что приложение использует проверенный PWA-домен `https://oraza.ru` с активным `assetlinks.json` и работает без рекламных сетей; для сборов Микро-Ярдыма и Койдешлера комиссия платформы составляет 0%.
- **Google Play App Signing:** после первой загрузки `.aab` скопируйте SHA-256 *App signing key certificate* из Play Console и повторно запустите `node twa/scripts/update-assetlinks.mjs <upload_sha256> <play_signing_sha256>`.
