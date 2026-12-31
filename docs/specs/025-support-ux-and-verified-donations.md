# Спецификация: `PUB-25` — UX `/support` и достоверный учёт поддержек проекта

- **Статус:** `done`
- **Размер:** `S`
- **Зависимости:** `PUB-09`

## Цель
1. Устранить вводящий в заблуждение повторный ввод суммы при переходе со страницы `/support` на CloudTips: передавать выбранную сумму в URL `?amount=<N>` (и `invoiceid` с персональным кодом донатора для авторизованных пользователей) согласно официальной документации CloudTips, а для прочих платёжных ссылок честно обозначать сумму как ориентир.
2. Обеспечить достоверный учёт подтверждённых поддержек проекта без ложных просчётов по кликам, без публичного раскрытия сумм в рублях и без влияния на `trust_score`.

## Решение
### База данных (`supabase/migrations/20261231_pub25_pub28_support_and_founders.sql`)
- Приватная таблица `public.support_donations` (`user_id`, `provider`, уникальный `provider_tx_id`, `donor_code`, `amount_rub`, `status` in `'confirmed' | 'refunded'`, `donated_at`, `note`, `recorded_by`).
- RLS: `SELECT` только владельцу (`auth.uid() = user_id`) и администраторам; прямые `INSERT`/`UPDATE`/`DELETE` для `anon`/`authenticated` отозваны.
- Пересчёт бейджа `patron` в `sync_patron_badge_to_profile(uuid)` и `update_user_badges(uuid)`: при `show_badge = true` и (`is_active` или `confirmed_count > 0`) добавляется опциональное поле `count` (только количество подтверждённых переводов, без рублей). `trust_score` не изменяется.
- `set_own_patron_badge_visibility(boolean)` создаёт/обновляет запись в `patron_memberships`, позволяя управлять тумблером «анонимная садака» любому авторизованному пользователю.
- RPC: `get_own_support_stats()`, `find_user_by_donor_code(text)`, `record_support_donation(...)`, `set_support_donation_status(...)`.

### Фронтенд
- `src/lib/urlValidation.ts`: `formatDonorCode(userId)`, `isCloudTipsUrl(url)`, `buildSupportPayUrl(baseUrl, { amountRub, invoiceId })`.
- `src/hooks/useSupportConfig.ts`: `useOwnSupportStats`, `useAdminSupportDonations`, RPC-хелперы для админки.
- `src/pages/Support.tsx`: предзаполнение CloudTips через `?amount=` и `invoiceid`, честная подсказка для остальных доменов, блок персонального кода `ORAZA-XXXXXX` с копированием в 1 клик, счётчик подтверждённых поддержек и тумблер анонимности.
- `src/components/AdminSupportTab.tsx`: блок сверки и регистрации подтверждённых переводов по выписке (`provider_tx_id` защищает от дублей) и смена статуса `confirmed` / `refunded`.
- `src/pages/Profile.tsx` и `src/pages/PublicProfile.tsx`: отображение `count` на бейдже `patron` (без рублей) и управление видимостью для разовых подтверждённых донаторов.

## Критерии приёмки
- Выбранная сумма на `/support` передаётся в CloudTips через `?amount=<N>`, `hideamount` не ставится.
- Клики по кнопке не увеличивают счётчик поддержек; счётчик обновляется только после подтверждения транзакции админом.
- Публично никогда не выводятся суммы в рублях по конкретному пользователю.
- Пожертвования не изменяют `profiles.trust_score`.
