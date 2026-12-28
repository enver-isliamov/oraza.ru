import useSWR, { mutate } from 'swr'
import { supabase } from '../lib/supabase'

export const VILLAGE_COUNTS_SWR_KEY = 'village_counts'

export function useVillageCounts() {
  const { data: countsMap = {}, isLoading } = useSWR<Record<string, number>>(
    VILLAGE_COUNTS_SWR_KEY,
    async () => {
      const { data, error } = await supabase.rpc('get_village_counts')
      if (error || !Array.isArray(data)) return {}
      const map: Record<string, number> = {}
      for (const row of data as Array<{ village_id?: unknown; members_count?: unknown }>) {
        if (typeof row.village_id === 'string' && row.village_id) {
          const n = Number(row.members_count)
          if (Number.isFinite(n) && n > 0) {
            map[row.village_id] = n
          }
        }
      }
      return map
    },
    { revalidateOnFocus: false }
  )

  return {
    countsMap,
    loading: isLoading,
    getCount: (villageId?: string | null) => (villageId ? countsMap[villageId] ?? 0 : 0),
    refresh: () => mutate(VILLAGE_COUNTS_SWR_KEY),
  }
}

export function useVillageMemberCount(villageId?: string | null, villageName?: string | null) {
  const cleanId = villageId?.trim() || null
  const cleanName = villageName?.trim() || null
  const key = cleanId || cleanName ? `village_member_count:${cleanId ?? ''}:${cleanName ?? ''}` : null

  const { data: count = 0, isLoading } = useSWR<number>(
    key,
    async () => {
      const { data, error } = await supabase.rpc('get_village_members_count', {
        p_village_id: cleanId,
        p_village_name: cleanId ? null : cleanName,
      })
      if (error) return 0
      const n = Number(data)
      return Number.isFinite(n) && n >= 0 ? n : 0
    },
    { revalidateOnFocus: false }
  )

  return { count, loading: isLoading }
}
