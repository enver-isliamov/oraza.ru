import useSWR, { mutate } from 'swr'
import { supabase } from '../lib/supabase'

export type FeatureToggleKey =
  | 'yardym'
  | 'meetings'
  | 'calendar'
  | 'rituals'
  | 'preModeration'
  | 'ramadan'
  | 'masters'

export type FeatureToggles = Record<FeatureToggleKey, boolean>

export const DEFAULT_FEATURE_TOGGLES: FeatureToggles = {
  yardym: true,
  meetings: true,
  calendar: true,
  rituals: true,
  preModeration: false,
  ramadan: true,
  masters: true,
}

export const FEATURE_TOGGLES_SWR_KEY = 'app_settings_feature_toggles'

function mergeFeatureToggles(raw: unknown): FeatureToggles {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_FEATURE_TOGGLES }
  }
  const src = raw as Record<string, unknown>
  return {
    yardym: typeof src.yardym === 'boolean' ? src.yardym : DEFAULT_FEATURE_TOGGLES.yardym,
    meetings: typeof src.meetings === 'boolean' ? src.meetings : DEFAULT_FEATURE_TOGGLES.meetings,
    calendar: typeof src.calendar === 'boolean' ? src.calendar : DEFAULT_FEATURE_TOGGLES.calendar,
    rituals: typeof src.rituals === 'boolean' ? src.rituals : DEFAULT_FEATURE_TOGGLES.rituals,
    preModeration:
      typeof src.preModeration === 'boolean'
        ? src.preModeration
        : DEFAULT_FEATURE_TOGGLES.preModeration,
    ramadan: typeof src.ramadan === 'boolean' ? src.ramadan : DEFAULT_FEATURE_TOGGLES.ramadan,
    masters: typeof src.masters === 'boolean' ? src.masters : DEFAULT_FEATURE_TOGGLES.masters,
  }
}

async function fetchFeatureToggles(): Promise<FeatureToggles> {
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'feature_toggles')
      .maybeSingle()

    if (error || !data) {
      return { ...DEFAULT_FEATURE_TOGGLES }
    }
    return mergeFeatureToggles(data.value)
  } catch {
    return { ...DEFAULT_FEATURE_TOGGLES }
  }
}

export function useFeatureToggles() {
  const { data, isLoading, mutate: revalidate } = useSWR<FeatureToggles>(
    FEATURE_TOGGLES_SWR_KEY,
    fetchFeatureToggles,
    {
      fallbackData: DEFAULT_FEATURE_TOGGLES,
      revalidateOnFocus: true,
    }
  )

  const featureToggles = data ?? DEFAULT_FEATURE_TOGGLES

  const setFeatureToggle = async (
    key: FeatureToggleKey,
    value: boolean,
    updatedBy?: string | null
  ) => {
    const previous = featureToggles
    const next: FeatureToggles = { ...previous, [key]: value }

    await mutate(FEATURE_TOGGLES_SWR_KEY, next, false)

    const { error } = await supabase.from('app_settings').upsert(
      {
        key: 'feature_toggles',
        value: next,
        updated_by: updatedBy ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    )

    if (error) {
      await mutate(FEATURE_TOGGLES_SWR_KEY, previous, false)
      await revalidate()
      return { error }
    }

    await revalidate()
    return { error: null }
  }

  return { featureToggles, loading: isLoading, setFeatureToggle }
}
