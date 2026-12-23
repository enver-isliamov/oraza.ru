# Спецификация: PUB-01 — Юридические страницы (152-ФЗ) и согласие при входе

> Компактная спецификация задачи размера `S`.

## Метаданные

- **ID задачи:** `PUB-01`
- **Размер:** `S`
- **Статус:** `done`
- **Волна:** 1
- **Ветка / PR:** `feat/wave1-legal-and-docs`
- **Зависимости:** —

---

## 1. Цель и контекст

Добавить публичные юридические документы для `https://oraza.ru` в соответствии с требованиями 152-ФЗ: Политику конфиденциальности (`/privacy`), Условия использования (`/terms`) и явное согласие пользователя перед авторизацией через Google OAuth или Magic Link.

## 2. Scope

**Делаем:**
- Двуязычный (`RU` / `CRH`) контент документов в `src/data/legalContent.ts` (оператор — владелец проекта ORAZA как физическое лицо, контакт для обращений по ПДн — `support@oraza.ru`, без публикации персональных реквизитов).
- Публичные страницы `src/pages/PrivacyPolicy.tsx` (`/privacy`) и `src/pages/TermsOfUse.tsx` (`/terms`) с взаимной навигацией и ссылкой на `mailto:support@oraza.ru`.
- Обязательный чекбокс согласия (по умолчанию снят) на экране входа `src/pages/Login.tsx` для обоих способов авторизации (Google и Magic Link) и рабочие ссылки на `/terms` и `/privacy`.
- Ссылки на документы в подвале `src/pages/Sections.tsx` (для гостей и авторизованных пользователей) и в модалке безопасности `src/pages/Profile.tsx`.
- Ключи локализации в `src/i18n.ts` (`ru` и `crh`).

**Не делаем (out of scope):**
- Публикация ИНН/ФИО/адреса оператора до регистрации ИП/НКО.
- Серверная таблица журнала согласий и перенос существующих модалок на `Dialog`.

## 3. Технические изменения

### БД / Миграции (Supabase)
- Не требуется.

### API / Edge Functions
- Не требуется.

### Frontend / UI
- `src/data/legalContent.ts` — структурированные тексты `PRIVACY_CONTENT` и `TERMS_CONTENT` (`ru` / `crh`).
- `src/pages/PrivacyPolicy.tsx`, `src/pages/TermsOfUse.tsx` — адаптивный мобильный интерфейс в стиле приложения на безопасных React-компонентах.
- `src/App.tsx` — регистрация публичных маршрутов `/privacy` и `/terms` внутри `Layout`.
- `src/pages/Login.tsx` — проверка `consentAccepted` перед `signInWithGoogle` и `signInWithMagicLink`, вывод ошибок над блоком согласия, замена заглушки `<a href="#">` на `<Trans>` с `<Link>`.
- `src/pages/Sections.tsx`, `src/pages/Profile.tsx` — быстрый доступ к `/privacy` и `/terms`.
- `src/i18n.ts` — ключи `auth.consent_label`, `auth.consent_required`, `auth.privacy_link` и раздел `legal.*` для `ru` и `crh`.

## 4. Критерии приёмки (DoD)

- [x] Сборка (`npm run build`) и проверка типов (`tsc`) проходят без ошибок.
- [x] Маршруты `/privacy` и `/terms` доступны без авторизации и отображаются на `RU` и `CRH`.
- [x] Вход через Google и Magic Link требует явного подтверждения согласия с `/terms` и `/privacy`.
- [x] Обновлён статус задачи в `docs/ROADMAP.md`.

## 5. Риски и ручной чек-лист Supabase

**Возможные риски и как снижаем:**
- Отсутствие явных реквизитов юрлица → указан владелец проекта ORAZA (физлицо) и контакт `support@oraza.ru`; при смене статуса на ИП/НКО достаточно обновить `src/data/legalContent.ts`.

**Ручные шаги после/до мерджа:**
- [ ] Проверить открытие `https://oraza.ru/privacy`, `https://oraza.ru/terms` и чекбокс на `https://oraza.ru/login` после деплоя Vercel.
