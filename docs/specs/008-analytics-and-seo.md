# Спецификация: PUB-08 — Аналитика воронки (Яндекс.Метрика + Вебвизор) и базовое SEO

> Компактная спецификация задачи размера `S`.

## Метаданные

- **ID задачи:** `PUB-08`
- **Размер:** `S`
- **Статус:** `done`
- **Волна:** 2
- **Ветка / PR:** `feat/pub-08-analytics-and-seo`
- **Зависимости:** —

---

## 1. Цель и контекст

Подключить типизированные цели воронки в Яндекс.Метрике, сохранить работу Вебвизора с официальным маскированием чувствительных полей и обновлением Политики конфиденциальности (152-ФЗ), а также настроить базовое SEO и доступность (`favicon`, `viewport`, Open Graph, Twitter Card, `canonical`, `robots.txt`, `sitemap.xml`) для основного домена `https://oraza.ru`.

## 2. Scope

**Делаем:**
- Восстановление `webvisor:true` в `index.html` с сохранением всех настроек счётчика (`clickmap`, `ecommerce`, `accurateTrackBounce`, `trackLinks`).
- Официальное маскирование Яндекс.Метрики (`ym-disable-keys` на полях ввода email и телефонов; `ym-hide-content` на экране подтверждения email, блоке кода привязки Telegram и в админ-панели).
- Раскрытие работы Вебвизора и маскирования в `src/data/legalContent.ts` (`RU` и `CRH`).
- Единый хелпер `src/lib/analytics.ts` (`trackPageHit`, `reachGoal`) и подключение 12 целей воронки.
- Замена `/vite.svg` favicon на иконки ORAZA (`/icon-192x192.png`, `/icon-96x96.png`), снятие `user-scalable=no` / `maximum-scale=1.0`, добавление `viewport-fit=cover`, `canonical`, Open Graph и Twitter Card тегов в `index.html`.
- Добавление `public/robots.txt` и `public/sitemap.xml` для `https://oraza.ru`.

**Не делаем (out of scope):**
- Динамический пререндеринг/OG-карточки для отдельных встреч и обращений (`PUB-16`).
- Внешний трекинг JS-ошибок (Sentry).

## 3. Цели Яндекс.Метрики (тип: JavaScript-событие)

Добавьте в кабинете Яндекс.Метрики (**Настройки → Цели → Добавить цель → JavaScript-событие**) следующие идентификаторы:

| Идентификатор цели | Событие | Где вызывается |
|---|---|---|
| `login_google_click` | Клик по входу через Google (после согласия) | `src/pages/Login.tsx` |
| `login_magic_link_sent` | Успешная отправка ссылки входа на email | `src/pages/Login.tsx` |
| `prayer_completed` | Отметка намаза выполненным (параметр `prayer`) | `src/hooks/usePrayerTimes.ts` |
| `yardym_created` | Создание нового обращения (параметры `type`, `urgency`) | `src/pages/MicroYardym.tsx` |
| `yardym_responded` | Отклик на обращение в «Микро-Ярдым» | `src/pages/MicroYardym.tsx` |
| `meeting_created` | Создание новой встречи села | `src/pages/VillageMeetings.tsx` |
| `meeting_attend_confirmed` | Подтверждение участия («Я поеду») | `VillageMeetings.tsx`, `MeetingDetail.tsx` |
| `meeting_fund_click` | Переход по ссылке CloudTips в карточке/деталке встречи | `VillageMeetings.tsx`, `MeetingDetail.tsx` |
| `support_pay_click` | Клик «Перейти к оплате» на `/support` | `src/pages/Support.tsx` |
| `support_copy_link` | Копирование ссылки поддержки на `/support` | `src/pages/Support.tsx` |
| `telegram_code_generated` | Генерация кода привязки Telegram-бота | `src/pages/Profile.tsx` |
| `push_subscribed` | Успешная подписка на Web Push | `src/pages/Notifications.tsx` |

## 4. Технические изменения

### БД / Миграции (Supabase)
- Не требуется.

### API / Edge Functions
- Не требуется.

### Frontend / UI
- `index.html`, `public/robots.txt`, `public/sitemap.xml`
- `src/lib/analytics.ts`, `src/components/YandexMetrika.tsx`
- `src/data/legalContent.ts`
- `src/pages/Login.tsx`, `src/hooks/usePrayerTimes.ts`, `src/pages/MicroYardym.tsx`, `src/pages/VillageMeetings.tsx`, `src/pages/MeetingDetail.tsx`, `src/pages/MeetingEdit.tsx`, `src/pages/Support.tsx`, `src/pages/Profile.tsx`, `src/pages/Notifications.tsx`, `src/pages/Admin.tsx`.

## 5. Критерии приёмки (DoD)

- [x] `webvisor:true` включён в `index.html`, а чувствительные поля/блоки защищены `ym-disable-keys` и `ym-hide-content`.
- [x] В `/privacy` (`RU` и `CRH`) раскрыты сбор данных Вебвизором и маскирование.
- [x] Favicon заменён с `/vite.svg` на иконки ORAZA, `user-scalable=no` убран, добавлены OG-теги, `canonical`, `robots.txt`, `sitemap.xml`.
- [x] Сборка (`npm run build`) и проверка типов (`tsc`) проходят без ошибок.
- [x] Обновлён статус задачи в `docs/ROADMAP.md`.

## 6. Риски и ручной чек-лист

- **Ручной шаг в Яндекс.Метрике:** завести идентификаторы целей из раздела 3 и убедиться, что в настройках счётчика включено маскирование конфиденциальных полей («Записывать все поля» с учётом `ym-disable-keys`, либо выборочная запись).
- **Проверка после деплоя:** проверить `https://oraza.ru/robots.txt`, `https://oraza.ru/sitemap.xml`, favicon и превью ссылки в Telegram/WhatsApp.
