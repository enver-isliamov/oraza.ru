import { useMemo } from 'react'
import useSWR, { mutate } from 'swr'
import { format } from 'date-fns'
import { supabase, PrayerTimeRow } from '../lib/supabase'
import { reachGoal } from '../lib/analytics'
import { DEFAULT_RESOLVED_CITY, ResolvedCity } from '../data/cities'
import {
  ComputedPrayerTimes,
  addDaysToDateKey,
  buildPrayerTimesFromDbRow,
  calculatePrayerTimes,
  dateKeyToMiddayDate,
  formatDateKeyInTimeZone,
} from '../lib/prayerEngine'

function useHybridPrayerTimes(dateStr: string, city: ResolvedCity): ComputedPrayerTimes {
  const fallback = useMemo(
    () => calculatePrayerTimes(dateStr, city),
    [dateStr, city.id, city.lat, city.lng, city.timeZone]
  )

  const swrKey = city.isSimferopol ? `prayers_db_${dateStr}` : null

  const { data } = useSWR<ComputedPrayerTimes>(
    swrKey,
    async () => {
      const { data: row, error } = await supabase
        .from('prayer_times')
        .select('*')
        .eq('date', dateStr)
        .maybeSingle()

      if (error) {
        console.error('Error fetching prayer_times:', error)
      }
      if (row && !error) {
        return buildPrayerTimesFromDbRow(row as PrayerTimeRow)
      }
      return fallback
    },
    {
      fallbackData: fallback,
      revalidateOnFocus: false,
      shouldRetryOnError: false,
      dedupingInterval: 60_000,
    }
  )

  if (!city.isSimferopol) return fallback
  return data && data.date === dateStr ? data : fallback
}

export function usePrayerTimesForDate(
  date: Date,
  city: ResolvedCity = DEFAULT_RESOLVED_CITY
) {
  const dateStr = format(date, 'yyyy-MM-dd')
  const prayers = useHybridPrayerTimes(dateStr, city)
  return { prayers, loading: false }
}

export function useTodayPrayers(city: ResolvedCity, dayTickKey?: string) {
  const todayDateStr = useMemo(
    () => dayTickKey || formatDateKeyInTimeZone(new Date(), city.timeZone),
    [dayTickKey, city.timeZone]
  )
  const tomorrowDateStr = useMemo(
    () => addDaysToDateKey(todayDateStr, 1),
    [todayDateStr]
  )
  const todayDate = useMemo(() => dateKeyToMiddayDate(todayDateStr), [todayDateStr])

  const todayPrayers = useHybridPrayerTimes(todayDateStr, city)
  const tomorrowPrayers = useHybridPrayerTimes(tomorrowDateStr, city)

  return { todayDateStr, todayDate, todayPrayers, tomorrowPrayers }
}

export function usePrayerCompletions(userId: string | null, date: Date | string) {
  const dateStr = typeof date === 'string' ? date : format(date, 'yyyy-MM-dd')
  const { data: completed = [], isLoading: loading, error } = useSWR(
    userId ? `completions_${userId}_${dateStr}` : null,
    async () => {
      const { data, error: fetchError } = await supabase
        .from('prayer_completions')
        .select('prayer_key')
        .eq('user_id', userId!)
        .eq('date', dateStr)
      if (fetchError) {
        console.error('Error fetching completions:', fetchError)
        throw fetchError
      }
      return data?.map((r) => r.prayer_key) ?? []
    }
  )

  if (error) console.error('SWR Error in usePrayerCompletions:', error)

  const toggle = async (prayerKey: string) => {
    if (!userId) return
    const isCompleted = completed.includes(prayerKey)
    if (isCompleted) {
      const { error: deleteError } = await supabase
        .from('prayer_completions')
        .delete()
        .eq('user_id', userId)
        .eq('date', dateStr)
        .eq('prayer_key', prayerKey)
      if (deleteError) {
        console.error('Error deleting prayer completion:', deleteError)
      }
    } else {
      const { error: insertError } = await supabase
        .from('prayer_completions')
        .insert({ user_id: userId, date: dateStr, prayer_key: prayerKey })
      if (insertError) {
        console.error('Error inserting prayer completion:', insertError)
      } else {
        reachGoal('prayer_completed', { prayer: prayerKey })
      }
    }
    mutate(`completions_${userId}_${dateStr}`)
  }

  return { completed, toggle, loading }
}
