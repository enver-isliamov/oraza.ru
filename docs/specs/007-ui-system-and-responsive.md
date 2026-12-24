# Спецификация: `PUB-07` — Единая UI-система и адаптивность

## Метаданные

- **ID задачи:** `PUB-07`
- **Размер:** `M`
- **Статус:** `done`
- **Волна:** 2
- **Ветка:** `feat/pub-06-07-ux-ui-system`
- **Зависимости:** —

---

## 1. Цель и проблема

- В проекте используется **Tailwind CSS v3.4**, но пакеты `shadcn` и `tw-animate-css` (а также неиспользуемый `zustand`) попали в production-зависимости и привнесли в стили директивы и классы от **Tailwind CSS v4** (`@theme inline`, `@custom-variant`, `ring-3`, `data-open:`, `outline-hidden`, `max-h-(--available-height)`).
- В `Profile.tsx`, `EthnoCalendar.tsx`, `MicroYardym.tsx` и `MeetingDetail.tsx` оставались самописные модальные окна на базе класса `modal-overlay` вместо единого доступного `<Dialog>`.
- В окне уведомлений `Profile.tsx` отображались статичные переключатели-заглушки вместо перехода на рабочую страницу `/notifications`.
- Основной макет и нижняя навигация были жёстко ограничены мобильной шириной `max-w-md` даже на планшетах, десктопах и в админ-панели.

---

## 2. Реализованные изменения

### Согласование зависимостей и Tailwind CSS v3
- **`package.json`** / **`package-lock.json`**: удалены пакеты `shadcn`, `tw-animate-css` и неиспользуемый `zustand`.
- **`src/index.css`**: удалены v4-импорты `@import "tw-animate-css";` и `@import "shadcn/tailwind.css";`.
- **`src/components/ui/dialog.tsx`**, **`button.tsx`**, **`input.tsx`**, **`textarea.tsx`**, **`select.tsx`**: переведены на корректные классы Tailwind CSS v3 (`data-[open]:` / `data-[closed]:`, `ring-2`, `max-h-[var(--available-height)]`, удалены v4-only утилиты `in-data-[...]`, `has-data-[...]`, `outline-hidden`, `field-sizing-content`, `active:not-aria-[haspopup]`).

### Единые модальные окна (`Dialog`)
- **`src/pages/MeetingDetail.tsx`**: окна редактирования сбора и жалобы переведены на `<Dialog>`.
- **`src/pages/MicroYardym.tsx`**: окна комментариев и жалобы переведены на `<Dialog>` (в паре с `<CommentsThread>` и `<Textarea>`).
- **`src/pages/Profile.tsx`**: все 4 окна (`showLogout`, `showSettings`, `showNotifSettings`, `showSecurity`) переведены на `<Dialog>`; статичные переключатели в настройках уведомлений заменены на описание и кнопку перехода к `/notifications` (`ym-hide-content` на блоке кода Telegram сохранён).
- **`src/pages/EthnoCalendar.tsx`**: окно просмотра события переведено на `<Dialog>`.
- **`src/i18n.ts`**: добавлены ключи `RU` и `CRH` для `profile.manage_notifications_desc` и `profile.open_notifications`.

### Адаптивность для десктопа и админ-панели
- **`src/components/Layout.tsx`**: внешняя нейтральная подложка и расширение контейнера до `max-w-md md:max-w-2xl` (для `/admin` — до `max-w-5xl`).
- **`src/components/BottomNavigation.tsx`**: ширина внутреннего контейнера синхронизирована с `Layout.tsx` (`max-w-5xl` на `/admin`, `max-w-md md:max-w-2xl` на остальных страницах).
- **`src/pages/MeetingDetail.tsx`**: фиксированная нижняя панель действий расширена до `max-w-md md:max-w-2xl`.
- **`src/pages/Admin.tsx`**: сетка статистики адаптирована как `grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3`; списки на вкладках пользователей, событий, обращений и встреч переведены на `grid grid-cols-1 md:grid-cols-2 gap-3` с сохранением горизонтального скролла таблицы журнала действий (`overflow-x-auto`) и класса `ym-hide-content`.

---

## 3. Миграции БД

Не требуются.

---

## 4. Проверка

- `npm run build` (`tsc && vite build`) — успешно.
- Поиск `modal-overlay` в `src/pages/{Profile,EthnoCalendar,MicroYardym,MeetingDetail}.tsx` — `0` совпадений.
- Поиск `shadcn/tailwind|tw-animate-css` в `src/` и `package.json` — `0` совпадений.
- Ручная проверка на мобильном (`375px`), планшетном (`768px`) и десктопном (`1280px+`) экранах, включая админ-панель и закрытие всех диалогов по `Escape` / клику вне окна.
