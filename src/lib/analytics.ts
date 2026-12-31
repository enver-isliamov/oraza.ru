export const YANDEX_METRIKA_ID = 106936532

export type AnalyticsGoal =
  | 'login_google_click'
  | 'login_magic_link_sent'
  | 'prayer_completed'
  | 'yardym_created'
  | 'yardym_responded'
  | 'meeting_created'
  | 'meeting_attend_confirmed'
  | 'meeting_fund_click'
  | 'support_pay_click'
  | 'support_copy_link'
  | 'telegram_code_generated'
  | 'push_subscribed'
  | 'prayer_city_changed'
  | 'qibla_opened'
  | 'ramadan_opened'
  | 'ramadan_fast_logged'
  | 'qaza_updated'
  | 'ramadan_dua_copied'
  | 'support_mode_switch'
  | 'support_amount_selected'
  | 'support_diaspora_click'
  | 'support_report_opened'
  | 'patron_badge_toggled'
  | 'language_changed'
  | 'village_directory_opened'
  | 'village_map_selected'
  | 'profile_village_set'
  | 'fund_photo_report_uploaded'
  | 'fund_photo_report_viewed'
  | 'meeting_shared'
  | 'prayer_schedule_shared'
  | 'city_seo_page_viewed'
  | 'login_yandex_click'
  | 'ritual_checklist_toggled'
  | 'ritual_dua_played'
  | 'masters_catalog_opened'
  | 'master_submitted'
  | 'master_contact_click'
  | 'ramadan_card_shared'
  | 'prayer_reminder_saved'
  | 'master_photo_uploaded'
  | 'master_review_submitted'
  | 'master_profile_shared'
  | 'master_updated'
  | 'prayer_month_opened'
  | 'prayer_ics_exported'
  | 'prayer_calendar_printed'
  | 'support_donor_code_copied'
  | 'village_card_shared'
  | 'inaccuracy_reported'
  | 'master_qr_opened'

type MetrikaFn = (...args: unknown[]) => void

function getYm(): MetrikaFn | null {
  if (typeof window === 'undefined') return null
  const ym = (window as unknown as { ym?: MetrikaFn }).ym
  return typeof ym === 'function' ? ym : null
}

export function trackPageHit(url: string): void {
  const ym = getYm()
  if (!ym) return
  try {
    ym(YANDEX_METRIKA_ID, 'hit', url)
  } catch {
    // Ignore analytics errors to avoid disrupting UX
  }
}

export function reachGoal(
  goal: AnalyticsGoal,
  params?: Record<string, string | number | boolean>
): void {
  const ym = getYm()
  if (!ym) return
  try {
    if (params) {
      ym(YANDEX_METRIKA_ID, 'reachGoal', goal, params)
    } else {
      ym(YANDEX_METRIKA_ID, 'reachGoal', goal)
    }
  } catch {
    // Ignore analytics errors to avoid disrupting UX
  }
}
