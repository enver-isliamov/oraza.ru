import useSWR from 'swr'
import { supabase, RitualRow, RitualStepRow } from '../lib/supabase'
import { getRitualById, rituals as staticRituals } from '../store/data/rituals'
import type { Ritual } from '../types'

export type EnrichedRitualRow = RitualRow & {
  meta?: Ritual
}

export function getRitualChecklistStorageKey(ritualId: string): string {
  return `oraza_ritual_checklist_${ritualId}`
}

export function readRitualChecklistProgress(ritualId: string): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(getRitualChecklistStorageKey(ritualId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function useRituals() {
  const { data: rituals = [], isLoading: loading } = useSWR<EnrichedRitualRow[]>('rituals', async () => {
    const staticRows: EnrichedRitualRow[] = staticRituals.map((r, idx) => ({
      id: r.id,
      title: r.title,
      title_crh: r.titleCrh,
      subtitle: r.subtitle,
      subtitle_crh: r.subtitleCrh,
      icon: r.icon,
      sort_order: idx + 1,
      meta: r,
    }))

    const { data, error } = await supabase.from('rituals').select('*').order('sort_order')
    if (error || !data || data.length === 0) {
      return staticRows
    }

    const dbById = new Map((data as RitualRow[]).map((row) => [row.id, row]))
    const merged: EnrichedRitualRow[] = []

    // Merge DB entries first (preserving admin customizations), enriching with static v2 metadata
    for (const row of data as RitualRow[]) {
      merged.push({ ...row, meta: getRitualById(row.id) })
    }
    // Append any of the 12 rich static rituals not yet present in DB
    for (const sr of staticRows) {
      if (!dbById.has(sr.id)) {
        merged.push(sr)
      }
    }
    return merged
  })
  return { rituals, loading }
}

export function useRitualDetail(id: string) {
  const { data, isLoading: loading } = useSWR(id ? `ritual_${id}` : null, async () => {
    const staticMatch = getRitualById(id)
    const [rRes, sRes] = await Promise.all([
      supabase.from('rituals').select('*').eq('id', id).maybeSingle(),
      supabase.from('ritual_steps').select('*').eq('ritual_id', id).order('step_order'),
    ])

    if (rRes.data && !rRes.error) {
      const dbSteps = (sRes.data as RitualStepRow[]) ?? []
      return {
        ritual: { ...(rRes.data as RitualRow), meta: staticMatch } as EnrichedRitualRow,
        steps:
          dbSteps.length > 0
            ? dbSteps
            : (staticMatch?.steps ?? []).map((step, i) => ({
                id: i + 1,
                ritual_id: id,
                step_order: i + 1,
                title: step.title,
                title_crh: step.titleCrh,
                description: step.description,
                description_crh: step.descriptionCrh,
              })),
      }
    }

    if (staticMatch) {
      return {
        ritual: {
          id: staticMatch.id,
          title: staticMatch.title,
          title_crh: staticMatch.titleCrh,
          subtitle: staticMatch.subtitle,
          subtitle_crh: staticMatch.subtitleCrh,
          icon: staticMatch.icon,
          meta: staticMatch,
        } as EnrichedRitualRow,
        steps: staticMatch.steps.map((step, i) => ({
          id: i + 1,
          ritual_id: id,
          step_order: i + 1,
          title: step.title,
          title_crh: step.titleCrh,
          description: step.description,
          description_crh: step.descriptionCrh,
        })) as RitualStepRow[],
      }
    }

    return { ritual: null as EnrichedRitualRow | null, steps: [] as RitualStepRow[] }
  })

  return {
    ritual: data?.ritual || null,
    steps: data?.steps || [],
    loading,
  }
}
