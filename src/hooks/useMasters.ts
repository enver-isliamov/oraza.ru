import useSWR, { mutate } from 'swr'
import { CommunityMasterRow, MasterCategory, supabase } from '../lib/supabase'
import {
  ADMIN_MASTER_REVIEWS_SWR_KEY,
  cleanupMasterPortfolioFiles,
  drainMasterPortfolioCleanupQueue,
} from './useMasterExtras'

export const APPROVED_MASTERS_SWR_KEY = 'community_masters_approved'
export const ADMIN_MASTERS_SWR_KEY = 'community_masters_admin'

const MASTER_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isValidMasterUuid(id?: string | null): boolean {
  return typeof id === 'string' && MASTER_UUID_RE.test(id.trim())
}

export const MASTER_CATEGORIES: ReadonlyArray<{
  id: MasterCategory
  labelKey: string
}> = [
  { id: 'catering', labelKey: 'masters.cat_catering' },
  { id: 'venue', labelKey: 'masters.cat_venue' },
  { id: 'photo_video', labelKey: 'masters.cat_photo_video' },
  { id: 'clothing', labelKey: 'masters.cat_clothing' },
  { id: 'decor', labelKey: 'masters.cat_decor' },
  { id: 'ritual_services', labelKey: 'masters.cat_ritual_services' },
  { id: 'halal_market', labelKey: 'masters.cat_halal_market' },
  { id: 'education', labelKey: 'masters.cat_education' },
  { id: 'umrah', labelKey: 'masters.cat_umrah' },
  { id: 'crafts', labelKey: 'masters.cat_crafts' },
]

export function normalizeMasterWebsite(raw?: string | null): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 300 || /\s/.test(trimmed)) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null
    return parsed.toString()
  } catch {
    return null
  }
}

export function normalizeTelegramHandle(raw?: string | null): string | null {
  if (!raw) return null
  const cleaned = raw.trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '')
  if (!cleaned) return null
  return /^[a-zA-Z0-9_]{5,32}$/.test(cleaned) ? `@${cleaned}` : null
}

export function getTelegramUrl(handle?: string | null): string | null {
  const norm = normalizeTelegramHandle(handle)
  if (!norm) return null
  return `https://t.me/${norm.slice(1)}`
}

export function useApprovedMasters() {
  const { data: masters = [], isLoading } = useSWR<CommunityMasterRow[]>(
    APPROVED_MASTERS_SWR_KEY,
    async () => {
      const { data, error } = await supabase
        .from('community_masters')
        .select('*')
        .eq('status', 'approved')
        .order('is_featured', { ascending: false })
        .order('is_verified', { ascending: false })
        .order('rating_avg', { ascending: false })
        .order('created_at', { ascending: false })
      if (error) {
        console.error('Error fetching approved masters:', error)
        throw error
      }
      return (data as CommunityMasterRow[]) ?? []
    },
    { revalidateOnFocus: false }
  )
  return { masters, loading: isLoading }
}

export function useMasterById(id?: string | null) {
  const valid = isValidMasterUuid(id)
  const key = valid ? `community_master_${id!.trim()}` : null
  const { data, error: fetchError, isLoading } = useSWR<CommunityMasterRow | null>(
    key,
    async () => {
      const { data: row, error } = await supabase
        .from('community_masters')
        .select('*')
        .eq('id', id!.trim())
        .maybeSingle()
      if (error) {
        console.error('Error fetching master by id:', error)
        throw error
      }
      return (row as CommunityMasterRow | null) ?? null
    },
    { revalidateOnFocus: false }
  )
  return {
    master: valid ? (data ?? null) : null,
    loading: valid ? isLoading : false,
    notFound: Boolean(id) && (!valid || (!isLoading && !fetchError && !data)),
    refresh: () => (key ? mutate(key) : undefined),
  }
}

export function useMyMasters(userId?: string | null) {
  const key = userId ? `community_masters_mine_${userId}` : null
  const { data: myMasters = [], isLoading } = useSWR<CommunityMasterRow[]>(
    key,
    async () => {
      const { data, error } = await supabase
        .from('community_masters')
        .select('*')
        .eq('author_id', userId!)
        .order('created_at', { ascending: false })
      if (error) {
        console.error('Error fetching user masters:', error)
        throw error
      }
      return (data as CommunityMasterRow[]) ?? []
    },
    { revalidateOnFocus: false }
  )
  return { myMasters, loading: isLoading, refresh: () => (key ? mutate(key) : undefined) }
}

export function useAdminMasters(enabled: boolean) {
  const { data: masters = [], isLoading } = useSWR<CommunityMasterRow[]>(
    enabled ? ADMIN_MASTERS_SWR_KEY : null,
    async () => {
      const { data, error } = await supabase
        .from('community_masters')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      return (data as CommunityMasterRow[]) ?? []
    },
    { revalidateOnFocus: false }
  )
  return { masters, loading: isLoading, refresh: () => mutate(ADMIN_MASTERS_SWR_KEY) }
}

export interface SubmitMasterInput {
  title: string
  category: MasterCategory
  city: string
  village_id?: string | null
  description: string
  price_hint?: string | null
  contact_phone?: string | null
  telegram_handle?: string | null
  website_url?: string | null
  ritual_tags: string[]
}

export async function submitMaster(input: SubmitMasterInput, authorId: string) {
  const cleanWebsite = input.website_url?.trim() ? normalizeMasterWebsite(input.website_url) : null
  if (input.website_url?.trim() && !cleanWebsite) {
    return { data: null, error: new Error('INVALID_WEBSITE') }
  }
  const cleanTelegram = input.telegram_handle?.trim()
    ? normalizeTelegramHandle(input.telegram_handle)
    : null
  if (input.telegram_handle?.trim() && !cleanTelegram) {
    return { data: null, error: new Error('INVALID_TELEGRAM') }
  }

  const { data, error } = await supabase
    .from('community_masters')
    .insert({
      author_id: authorId,
      title: input.title.trim(),
      category: input.category,
      city: input.city.trim(),
      village_id: input.village_id ?? null,
      description: input.description.trim(),
      price_hint: input.price_hint?.trim() || null,
      contact_phone: input.contact_phone?.trim() || null,
      telegram_handle: cleanTelegram,
      website_url: cleanWebsite,
      ritual_tags: input.ritual_tags,
      status: 'pending',
    })
    .select()
    .single()

  if (!error) {
    await mutate(`community_masters_mine_${authorId}`)
    await mutate(ADMIN_MASTERS_SWR_KEY)
  }
  return { data: data as CommunityMasterRow | null, error }
}

export async function updateMaster(
  id: string,
  input: SubmitMasterInput,
  authorId?: string | null
) {
  const cleanWebsite = input.website_url?.trim() ? normalizeMasterWebsite(input.website_url) : null
  if (input.website_url?.trim() && !cleanWebsite) {
    return { data: null, error: new Error('INVALID_WEBSITE') }
  }
  const cleanTelegram = input.telegram_handle?.trim()
    ? normalizeTelegramHandle(input.telegram_handle)
    : null
  if (input.telegram_handle?.trim() && !cleanTelegram) {
    return { data: null, error: new Error('INVALID_TELEGRAM') }
  }

  const { data, error } = await supabase
    .from('community_masters')
    .update({
      title: input.title.trim(),
      category: input.category,
      city: input.city.trim(),
      village_id: input.village_id ?? null,
      description: input.description.trim(),
      price_hint: input.price_hint?.trim() || null,
      contact_phone: input.contact_phone?.trim() || null,
      telegram_handle: cleanTelegram,
      website_url: cleanWebsite,
      ritual_tags: input.ritual_tags,
    })
    .eq('id', id)
    .select()
    .single()

  if (!error) {
    await mutate(APPROVED_MASTERS_SWR_KEY)
    await mutate(ADMIN_MASTERS_SWR_KEY)
    await mutate(`community_master_${id}`)
    await mutate((key) => typeof key === 'string' && key.startsWith('community_masters_mine_'))
    if (authorId) await mutate(`community_masters_mine_${authorId}`)
  }
  return { data: data as CommunityMasterRow | null, error }
}

export async function moderateMaster(params: {
  id: string
  status: 'pending' | 'approved' | 'rejected'
  is_verified: boolean
  halal_verified: boolean
  is_featured: boolean
  is_founder?: boolean | null
  note?: string | null
}) {
  const { data, error } = await supabase.rpc('moderate_community_master', {
    p_id: params.id,
    p_status: params.status,
    p_is_verified: params.is_verified,
    p_halal_verified: params.halal_verified,
    p_is_featured: params.is_featured,
    p_note: params.note ?? null,
    p_is_founder: params.is_founder ?? null,
  })
  if (!error) {
    await mutate(ADMIN_MASTERS_SWR_KEY)
    await mutate(APPROVED_MASTERS_SWR_KEY)
    await mutate(`community_master_${params.id}`)
    await mutate((key) => typeof key === 'string' && key.startsWith('community_masters_mine_'))
  }
  return { data, error }
}

export async function deleteMaster(id: string, authorId?: string | null) {
  const { error: cleanupError } = await cleanupMasterPortfolioFiles(id)
  if (cleanupError) {
    return { error: cleanupError }
  }
  const { error } = await supabase.from('community_masters').delete().eq('id', id)
  if (!error) {
    void drainMasterPortfolioCleanupQueue()
    await mutate(ADMIN_MASTERS_SWR_KEY)
    await mutate(APPROVED_MASTERS_SWR_KEY)
    await mutate(`community_master_${id}`)
    await mutate(`master_photos_${id}`)
    await mutate(`master_reviews_${id}`)
    await mutate(ADMIN_MASTER_REVIEWS_SWR_KEY)
    await mutate((key) => typeof key === 'string' && key.startsWith('master_photos_batch_'))
    if (authorId) await mutate(`community_masters_mine_${authorId}`)
  }
  return { error }
}
