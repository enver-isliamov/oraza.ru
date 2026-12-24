# Спецификация: `PUB-06` — Исправление навигации, UX и разделение бандла

## Метаданные

- **ID задачи:** `PUB-06`
- **Размер:** `M`
- **Статус:** `done`
- **Волна:** 2
- **Ветка:** `feat/pub-06-07-ux-ui-system`
- **Зависимости:** —

---

## 1. Цель и проблема

- Уведомления и переходы по обращениям «Микро-Ярдым» ссылались на `/yardym/:id`, но такого маршрута не было в `src/App.tsx`.
- Отсутствовала страница `404` для несуществующих маршрутов.
- На главной странице (`Home.tsx`) вместо реальных участников встречи отображались жёстко заданные кружки `1 / 2 / 3`, а карточка срочной помощи вела на общий список вместо детальной страницы обращения.
- На странице поддержки (`Support.tsx`) была нерабочая заглушка `href="#"` у карточки Telegram-канала.
- Логика комментариев с `@mention` дублировалась в `MicroYardym.tsx` и `MeetingDetail.tsx`.
- Все страницы импортировались статически в один общий JS-бандл (без `React.lazy` и выделения vendor-чанков).

---

## 2. Реализованные изменения

### Маршрутизация и детальные страницы
- **`src/pages/YardymDetail.tsx`**: детальная страница обращения (`/yardym/:id` и `/micro-yardym/:id`) с загрузкой через `.maybeSingle()`, кнопкой «Поделиться», звонком `tel:`, безопасной ссылкой CloudTips, диалогами отклика/закрытия/жалобы и встроенным потоком комментариев.
- **`src/pages/NotFound.tsx`**: двуязычная (`RU` / `CRH`) страница `404` с кнопками «Назад» и «На главную».
- **`src/App.tsx`**: добавлены маршруты `yardym/:id`, `micro-yardym/:id` и catch-all `*` → `NotFound`.

### Общие компоненты и реальные данные
- **`src/components/CommentsThread.tsx`**: переиспользуемый компонент комментариев с realtime-обновлениями, автодополнением `@mention` (клавиши стрелок, `Tab`, `Enter`, `Escape`), вложенными ответами с цитатой, кликабельными `@username` (через `.maybeSingle()`), переходами в `/user/:id` и безопасной отправкой уведомлений.
- **`src/pages/MeetingDetail.tsx`** и **`src/pages/MicroYardym.tsx`**: переведены на общий `<CommentsThread>`; заголовки карточек в `MicroYardym.tsx` ведут на `/yardym/:id`.
- **`src/hooks/useMeetings.ts`**: добавлен хук `useMeetingAttendeePreview(meetingId?)` (тип `AttendeePreview`).
- **`src/pages/Home.tsx`**: карточка ближайшей встречи отображает реальные аватары/инициалы участников (или иконку `Users`, если участников ещё нет); карточка срочной помощи ведёт на `/yardym/:id`.
- **`src/pages/Support.tsx`**, **`src/vite-env.d.ts`**, **`.env.example`**: карточка Telegram-канала показывается только при заданном валидном `VITE_TELEGRAM_CHANNEL_URL` (`https://t.me/...`), добавлены рабочая кнопка «Поделиться проектом» и контакт `support@oraza.ru`.
- **Гостевой UI в `PrayerTimes.tsx`**: выполнен ранее в рамках `PUB-04`.
- **`src/i18n.ts`**: добавлены ключи `RU` и `CRH` для `not_found.*`, `yardym.back_to_list`, `yardym.not_found`, `yardym.share`, `yardym.link_copied`.

### Разделение бандла (Code Splitting)
- **`src/App.tsx`**: все страницы, кроме главной (`Home`), переведены на `React.lazy` + `Suspense` с единым индикатором загрузки `PageLoader`.
- **`vite.config.ts`**: добавлена конфигурация `build.rollupOptions.output.manualChunks` с выделением `vendor-react`, `vendor-supabase`, `vendor-motion`, `vendor-i18n`, `vendor-ui`.

---

## 3. Миграции БД

Не требуются.

---

## 4. Проверка

- `npx tsc -p tsconfig.sw.json --noEmit` — без ошибок.
- `npm run build` (`tsc && vite build`) — без ошибок, проверка разделения чанков и корректной сборки `dist/sw.js`.
- Поиск `href="#"` в `src/pages/Support.tsx` и `console.log` в `src/` — `0` совпадений.
- Ручная проверка сценариев: переход по `/yardym/:id`, неизвестный URL → 404, реальные аватары на главной, комментарии и `@mention` в `MeetingDetail` и `MicroYardym` / `YardymDetail`, кнопка «Поделиться» в `Support`.
