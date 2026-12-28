import useSWR from 'swr'
import { format } from 'date-fns'
import { supabase, EthnoEventRow } from '../lib/supabase'
import { ethnoEvents as staticEvents } from '../store/data/ethnoCalendar'

export function useEthnoEvents() {
  const { data: events = [], isLoading: loading } = useSWR('ethno_events', async () => {
    const { data: dbData, error } = await supabase
      .from('ethno_events')
      .select('*')
      .order('event_date')

    const mappedStatic = staticEvents.map((e) => ({
      id: e.id,
      event_date: e.date,
      title: e.title,
      title_crh: e.titleCrh,
      description: e.description,
      description_crh: e.descriptionCrh,
      type: e.type as EthnoEventRow['type'],
      is_recurring: false,
    })) as EthnoEventRow[]

    if (error || !dbData) {
      return mappedStatic
    }

    // DB rows take precedence over static fallback entries on the same date and title
    const seen = new Set<string>()
    const unique: EthnoEventRow[] = []
    for (const current of [...(dbData as EthnoEventRow[]), ...mappedStatic]) {
      const key = `${current.event_date}-${current.title.trim().toLowerCase()}`
      if (!seen.has(key)) {
        seen.add(key)
        unique.push(current)
      }
    }

    return unique.sort((a, b) => a.event_date.localeCompare(b.event_date))
  })

  const upcoming = (count = 5) => {
    const today = format(new Date(), 'yyyy-MM-dd')
    return events.filter((e) => e.event_date >= today).slice(0, count)
  }

  return { events, loading, upcoming }
}
