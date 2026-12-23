# ORAZA — крымскотатарское PWA-приложение

Веб- и PWA-приложение для крымскотатарского сообщества ([`https://oraza.ru`](https://oraza.ru)): расписание намазов, этно-календарь, обрядовый гид, взаимопомощь «Микро-Ярдым» и встречи сёл «Койдешлер».

## Основные возможности

- **Расписание намазов** — время намазов по данным ДУМ Крыма и отметка выполненных молитв.
- **Этно-календарь** — праздники и памятные даты.
- **Обрядовый гид** — пошаговые справочники (Никях, Дженазе, Суннат).
- **Микро-Ярдым** — обращения о помощи, отклики, обсуждения и жалобы.
- **Койдешлер** — встречи сёл, подписки, участники и добровольные сборы через CloudTips.
- **Уведомления** — лента в приложении, Web Push и Telegram-бот (`@OrazaAppBot`).
- **Профиль и роли** — `user`, `moderator`, `admin`, панель модерации и администрирования.
- **Юридическая информация** — Политика конфиденциальности (`/privacy`) и Условия использования (`/terms`).
- **Поддержка проекта** — страница `/support` для добровольных пожертвований.

## Технологический стек

- **Frontend:** React 18, TypeScript 5, Vite 5, React Router 6, Tailwind CSS, UI-компоненты на базе `shadcn/ui` / Base UI, `framer-motion`
- **Состояние и данные:** SWR, Zustand, `i18next` / `react-i18next` (`RU` + `CRH`), `date-fns`, `sonner`
- **Backend / Инфраструктура:** Supabase (PostgreSQL, Auth, Realtime, Storage, Edge Functions), Vercel, PWA (`vite-plugin-pwa`)

## Быстрый старт

```bash
cp .env.example .env.local
# Заполните VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY в .env.local

npm ci
npm run dev
```

Приложение откроется на `http://localhost:5173`.

### Сборка для продакшена

```bash
npm run build
```

Готовый бандл и файлы Service Worker создаются в каталоге `dist/`.

## Структура репозитория

```text
oraza.ru/
├── .github/workflows/   # GitHub Actions (ручной деплой Supabase)
├── docs/                # Публичная дорожная карта и спецификации
│   ├── ROADMAP.md
│   └── specs/
├── public/              # Статические ресурсы и PWA-иконки
├── src/
│   ├── components/      # Общие компоненты и UI-примитивы
│   ├── data/            # Статические справочные данные и тексты документов
│   ├── hooks/           # Хуки работы с Supabase и SWR
│   ├── lib/             # Клиент Supabase, константы и валидаторы
│   ├── pages/           # Страницы приложения
│   ├── store/           # Клиентское состояние (Zustand)
│   └── i18n.ts          # Локализация (RU / CRH)
├── supabase/
│   ├── functions/       # Edge Functions (telegram-bot, send-push)
│   └── migrations/      # SQL-миграции схемы и политик БД
├── .env.example         # Шаблон переменных окружения
├── DEPLOY_GUIDE.md      # Инструкция по развёртыванию
└── vercel.json          # SPA-маршрутизация и HTTP-заголовки
```

## Документация и процесс разработки

- [Дорожная карта (`docs/ROADMAP.md`)](docs/ROADMAP.md)
- [Шаблоны и спецификации задач (`docs/specs/`)](docs/specs/)
- [Инструкция по развёртыванию (`DEPLOY_GUIDE.md`)](DEPLOY_GUIDE.md)

## Лицензия

MIT License — свободное использование и модификация.

## Контакты

- Сайт: [https://oraza.ru](https://oraza.ru)
- Поддержка и вопросы по ПДн: `support@oraza.ru`
