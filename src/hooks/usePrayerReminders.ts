import { useCallback, useEffect, useState } from 'react'
import { supabase, PrayerReminderSettingsRow } from '../lib/supabase'
import { normalizeAppLanguage } from '../lib/crhTranslit'

export const LEAD_MINUTE_OPTIONS = [5, 10, 15, 30, 45] as const

export function getDefaultReminderSettings(
  userId: string,
  defaultCityId = 'simferopol',
  language = 'ru'
): PrayerReminderSettingsRow {
  return {
    user_id: userId,
    city_id: defaultCityId,
    suhur_enabled: false,
    iftar_enabled: false,
    prayers_enabled: false,
    lead_minutes: 15,
    only_during_ramadan: false,
    language: normalizeAppLanguage(language),
  }
}

export function usePrayerReminders(
  userId: string | null,
  defaultCityId = 'simferopol',
  currentLanguage = 'ru'
) {
  const [settings, setSettings] = useState<PrayerReminderSettingsRow | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [tableUnavailable, setTableUnavailable] = useState(false)

  useEffect(() => {
    if (!userId) {
      setSettings(null)
      setTableUnavailable(false)
      return
    }
    let cancelled = false
    setLoading(true)
    const load = async () => {
      try {
        const { data, error } = await supabase
          .from('prayer_reminder_settings')
          .select('user_id, city_id, suhur_enabled, iftar_enabled, prayers_enabled, lead_minutes, only_during_ramadan, language, updated_at')
          .eq('user_id', userId)
          .maybeSingle()
        if (cancelled) return
        if (error) {
          if (error.code === '42P01' || /does not exist|schema cache/i.test(error.message || '')) {
            setTableUnavailable(true)
          }
          setSettings(getDefaultReminderSettings(userId, defaultCityId, currentLanguage))
        } else if (data) {
          setTableUnavailable(false)
          setSettings({
            ...(data as PrayerReminderSettingsRow),
            language: normalizeAppLanguage(data.language),
          })
        } else {
          setTableUnavailable(false)
          setSettings(getDefaultReminderSettings(userId, defaultCityId, currentLanguage))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [userId, defaultCityId, currentLanguage])

  const saveSettings = useCallback(
    async (next: PrayerReminderSettingsRow): Promise<{ ok: boolean; error?: string }> => {
      if (!userId) return { ok: false, error: 'AUTH_REQUIRED' }
      setSaving(true)
      try {
        const payload = {
          user_id: userId,
          city_id: next.city_id,
          suhur_enabled: next.suhur_enabled,
          iftar_enabled: next.iftar_enabled,
          prayers_enabled: next.prayers_enabled,
          lead_minutes: next.lead_minutes,
          only_during_ramadan: next.only_during_ramadan,
          language: normalizeAppLanguage(next.language),
          updated_at: new Date().toISOString(),
        }
        const { error } = await supabase
          .from('prayer_reminder_settings')
          .upsert(payload, { onConflict: 'user_id' })
        if (error) {
          if (error.code === '42P01' || /does not exist|schema cache/i.test(error.message || '')) {
            setTableUnavailable(true)
            return { ok: false, error: 'MIGRATION_PENDING' }
          }
          return { ok: false, error: error.message }
        }
        setTableUnavailable(false)
        setSettings(payload)
        return { ok: true }
      } finally {
        setSaving(false)
      }
    },
    [userId]
  )

  return { settings, setSettings, loading, saving, tableUnavailable, saveSettings }
}
