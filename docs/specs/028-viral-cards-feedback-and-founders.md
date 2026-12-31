# Спецификация: `PUB-28` — Инструменты шаринга, обратная связь и бейдж основателя

- **Статус:** `done`
- **Размер:** `M`
- **Зависимости:** `PUB-14`, `PUB-15`, `PUB-16`, `PUB-21`

## Цель
Усилить органический обмен ссылками и качество справочников без сторонних npm-зависимостей:
1. PNG-открытка родного села («Я из села [Название]») со счётчиком земляков.
2. Сообщения о неточностях в названиях сёл и времени намазов в 1 тап.
3. Бейдж «Мастер-основатель» (`is_founder`) для первых участников каталога и печатный QR-стикер мастера.
4. Компактные фильтры категорий в `/masters`, чтобы не перегружать витрину пустыми разделами.

## Решение
### База данных и API
- В `public.community_masters` добавляется колонка `is_founder boolean NOT NULL DEFAULT false`; `guard_community_master_moderation()` запрещает изменение `is_founder` не-привилегированными пользователями и сохраняет флаг при повторной модерации отредактированной карточки.
- `moderate_community_master(...)` принимает опциональный `p_is_founder boolean DEFAULT NULL`.
- `api/_lib/villagesMeta.js` — автономный ESM-справочник 333 сёл и 20 районов (проверяется автотестом на 1:1 паритет с `src/data/villages.ts`).
- `api/_lib/supabasePublic.js` — `fetchPublicVillageMembersCount(villageId)` и поле `is_founder` в `fetchPublicMaster`.
- `api/_lib/ogRenderer.js` и `api/og.js` — новый режим `type=village` (`1200×630` PNG, поддержка `download=1`) и плашка `Основатель каталога` в карточке `type=master`.

### Фронтенд
- `src/lib/qrCode.ts` — pure-TS генератор QR-матриц (ISO/IEC 18004, Byte mode, EC Level M, версии 1–6).
- `src/components/MasterQrStickerDialog.tsx` — SVG QR-стикер на `/masters/:id`, экспорт PNG (`900×1120`) и печать.
- `src/components/ReportIssueDialog.tsx` — отправка неточностей `village_data` / `prayer_time` в `public.reports` (либо переход ко входу / `mailto:support@oraza.ru` для гостей), вывод новых типов и `description` в `src/pages/Admin.tsx`.
- Кнопки «Открытка села (PNG)» и «Сообщить о неточности» в `CrimeaVillagesMap.tsx`, `VillageMeetings.tsx`, `Profile.tsx` и `PrayerTimes.tsx`.
- В `AdminMastersTab.tsx`, `MastersCatalog.tsx`, `MasterDetail.tsx`, `MasterDetailDialog.tsx`: переключатель и бейдж `is_founder`, кнопка QR-стикера и компактные фильтры непустых категорий с раскрытием «Все категории (+N)».

## Критерии приёмки
- `/api/og?type=village&id=uskut&download=1` возвращает валидный PNG `1200×630` с `Content-Disposition: attachment`.
- QR-кодер проходит проверку format bits (ISO 18004) и нулевого синдрома Рида–Соломона для URL `/masters/:id`.
- `api/_lib/villagesMeta.js` на 100% совпадает с `src/data/villages.ts`.
- Все новые строки переведены в `ru` и `crh-Latn` без кириллицы в латинице.
