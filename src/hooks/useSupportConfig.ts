import useSWR, { mutate } from 'swr'
import { supabase } from '../lib/supabase'
import { normalizeProofUrl, normalizeSupportUrl } from '../lib/urlValidation'

export type SupportBudgetItem = {
  id: string
  title: string
  title_crh?: string
  amountRub: number
}

export type SupportConfig = {
  monthlyGoalRub: number
  currentMonthRub: number
  currentMonthLabel: string
  activePatronsCount: number
  oneTimeUrl: string
  recurringUrl: string
  diasporaUrl: string
  presetAmounts: number[]
  budgetItems: SupportBudgetItem[]
}

export type SupportReportBreakdownItem = {
  label: string
  label_crh?: string
  amountRub: number
}

export type SupportReport = {
  id: string
  period_code: string
  title: string
  title_crh?: string | null
  summary: string
  summary_crh?: string | null
  collected_rub: number
  spent_rub: number
  breakdown: SupportReportBreakdownItem[]
  proof_url?: string | null
  is_published: boolean
  published_at?: string | null
  created_at?: string
  updated_at?: string
}

export type PatronMembership = {
  user_id: string
  is_active: boolean
  show_badge: boolean
  tier_rub: number | null
  granted_at: string
  updated_at: string
}

const FALLBACK_ONE_TIME_URL = 'https://pay.cloudtips.ru/p/8a27e9ab'

function readEnvSupportUrl(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    return normalizeSupportUrl(env?.VITE_SUPPORT_URL) ?? FALLBACK_ONE_TIME_URL
  } catch {
    return FALLBACK_ONE_TIME_URL
  }
}

export const DEFAULT_SUPPORT_CONFIG: SupportConfig = {
  monthlyGoalRub: 15000,
  currentMonthRub: 0,
  currentMonthLabel: 'Декабрь 2026',
  activePatronsCount: 0,
  oneTimeUrl: readEnvSupportUrl(),
  recurringUrl: '',
  diasporaUrl: '',
  presetAmounts: [150, 300, 500, 1000],
  budgetItems: [
    {
      id: 'infra',
      title: 'Инфраструктура, хостинг, БД и домен',
      title_crh: 'İnfrastruktura, hosting, baza ve domen',
      amountRub: 5000,
    },
    {
      id: 'bot_push',
      title: 'Telegram-бот, push-уведомления и поддержка',
      title_crh: 'Telegram-bot, push-bildirüvler ve destek',
      amountRub: 4000,
    },
    {
      id: 'content',
      title: 'Контент, вычитка текстов и дизайн',
      title_crh: 'Kontent, metin teshiri ve dizayn',
      amountRub: 6000,
    },
  ],
}

export const SUPPORT_CONFIG_SWR_KEY = 'app_settings_support_config'
export const SUPPORT_REPORTS_PUBLIC_SWR_KEY = 'support_reports_public'
export const SUPPORT_REPORTS_ADMIN_SWR_KEY = 'support_reports_admin'
export const ACTIVE_PATRONS_COUNT_SWR_KEY = 'active_patrons_count'

function toNonNegativeInt(raw: unknown, fallback: number, max = 100_000_000): number {
  const num = typeof raw === 'number' ? raw : typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN
  if (!Number.isFinite(num) || num < 0) return fallback
  return Math.min(Math.round(num), max)
}

function toSafeText(raw: unknown, fallback: string, maxLen = 160): string {
  if (typeof raw !== 'string') return fallback
  const trimmed = raw.trim()
  if (!trimmed) return fallback
  return trimmed.slice(0, maxLen)
}

export function mergeSupportConfig(raw: unknown): SupportConfig {
  const defaults = DEFAULT_SUPPORT_CONFIG
  if (!raw || typeof raw !== 'object') {
    return {
      ...defaults,
      presetAmounts: [...defaults.presetAmounts],
      budgetItems: defaults.budgetItems.map((item) => ({ ...item })),
    }
  }

  const src = raw as Record<string, unknown>

  const goalCandidate = toNonNegativeInt(src.monthlyGoalRub, defaults.monthlyGoalRub)
  const monthlyGoalRub = goalCandidate > 0 ? goalCandidate : defaults.monthlyGoalRub
  const currentMonthRub = toNonNegativeInt(src.currentMonthRub, defaults.currentMonthRub)
  const activePatronsCount = toNonNegativeInt(src.activePatronsCount, defaults.activePatronsCount, 1_000_000)
  const currentMonthLabel = toSafeText(src.currentMonthLabel, defaults.currentMonthLabel, 60)

  const oneTimeUrl = normalizeSupportUrl(typeof src.oneTimeUrl === 'string' ? src.oneTimeUrl : null) ?? defaults.oneTimeUrl
  const recurringUrl = normalizeSupportUrl(typeof src.recurringUrl === 'string' ? src.recurringUrl : null) ?? ''
  const diasporaUrl = normalizeSupportUrl(typeof src.diasporaUrl === 'string' ? src.diasporaUrl : null) ?? ''

  let presetAmounts: number[] = [...defaults.presetAmounts]
  if (Array.isArray(src.presetAmounts)) {
    const cleaned = Array.from(
      new Set(
        src.presetAmounts
          .map((v) => toNonNegativeInt(v, 0, 1_000_000))
          .filter((v) => v >= 50)
      )
    ).sort((a, b) => a - b)
    if (cleaned.length > 0) {
      presetAmounts = cleaned.slice(0, 6)
    }
  }

  let budgetItems: SupportBudgetItem[] = defaults.budgetItems.map((item) => ({ ...item }))
  if (Array.isArray(src.budgetItems)) {
    const cleanedItems: SupportBudgetItem[] = []
    for (let i = 0; i < src.budgetItems.length; i += 1) {
      const entry = src.budgetItems[i]
      if (!entry || typeof entry !== 'object') continue
      const item = entry as Record<string, unknown>
      const title = toSafeText(item.title, '', 160)
      const amountRub = toNonNegativeInt(item.amountRub, -1)
      if (!title || amountRub < 0) continue
      const rawId = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 40) : `item_${i + 1}`
      const titleCrh = typeof item.title_crh === 'string' && item.title_crh.trim() ? item.title_crh.trim().slice(0, 160) : undefined
      cleanedItems.push({
        id: rawId,
        title,
        ...(titleCrh ? { title_crh: titleCrh } : {}),
        amountRub,
      })
    }
    if (cleanedItems.length > 0) {
      budgetItems = cleanedItems
    }
  }

  return {
    monthlyGoalRub,
    currentMonthRub,
    currentMonthLabel,
    activePatronsCount,
    oneTimeUrl,
    recurringUrl,
    diasporaUrl,
    presetAmounts,
    budgetItems,
  }
}

export function normalizeReportRow(raw: Record<string, unknown>): SupportReport {
  const breakdown: SupportReportBreakdownItem[] = []
  if (Array.isArray(raw.breakdown)) {
    for (const entry of raw.breakdown) {
      if (!entry || typeof entry !== 'object') continue
      const item = entry as Record<string, unknown>
      const label = toSafeText(item.label, '', 160)
      const amountRub = toNonNegativeInt(item.amountRub, -1)
      if (!label || amountRub < 0) continue
      const labelCrh = typeof item.label_crh === 'string' && item.label_crh.trim() ? item.label_crh.trim().slice(0, 160) : undefined
      breakdown.push({
        label,
        ...(labelCrh ? { label_crh: labelCrh } : {}),
        amountRub,
      })
    }
  }

  return {
    id: String(raw.id ?? ''),
    period_code: String(raw.period_code ?? ''),
    title: String(raw.title ?? ''),
    title_crh: typeof raw.title_crh === 'string' ? raw.title_crh : null,
    summary: typeof raw.summary === 'string' ? raw.summary : '',
    summary_crh: typeof raw.summary_crh === 'string' ? raw.summary_crh : null,
    collected_rub: toNonNegativeInt(raw.collected_rub, 0),
    spent_rub: toNonNegativeInt(raw.spent_rub, 0),
    breakdown,
    proof_url: normalizeProofUrl(typeof raw.proof_url === 'string' ? raw.proof_url : null),
    is_published: Boolean(raw.is_published),
    published_at: typeof raw.published_at === 'string' ? raw.published_at : null,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : undefined,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : undefined,
  }
}

async function fetchSupportConfig(): Promise<SupportConfig> {
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('value')
      .eq('key', 'support_config')
      .maybeSingle()

    if (error || !data) {
      return mergeSupportConfig(null)
    }
    return mergeSupportConfig(data.value)
  } catch {
    return mergeSupportConfig(null)
  }
}

export function useSupportConfig() {
  const { data, isLoading, mutate: revalidate } = useSWR<SupportConfig>(
    SUPPORT_CONFIG_SWR_KEY,
    fetchSupportConfig,
    {
      fallbackData: DEFAULT_SUPPORT_CONFIG,
      revalidateOnFocus: true,
    }
  )

  const config = data ?? DEFAULT_SUPPORT_CONFIG

  const saveSupportConfig = async (next: SupportConfig, updatedBy?: string | null) => {
    const sanitized = mergeSupportConfig(next)
    const previous = config

    await mutate(SUPPORT_CONFIG_SWR_KEY, sanitized, false)

    const { error } = await supabase.from('app_settings').upsert(
      {
        key: 'support_config',
        value: sanitized,
        updated_by: updatedBy ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    )

    if (error) {
      await mutate(SUPPORT_CONFIG_SWR_KEY, previous, false)
      await revalidate()
      return { error }
    }

    await revalidate()
    return { error: null }
  }

  return { config, loading: isLoading, saveSupportConfig, revalidate }
}

async function fetchSupportReports(includeDrafts: boolean): Promise<SupportReport[]> {
  try {
    let query = supabase
      .from('support_reports')
      .select('*')
      .order('period_code', { ascending: false })

    if (!includeDrafts) {
      query = query.eq('is_published', true)
    }

    const { data, error } = await query
    if (error || !data) {
      return []
    }
    return (data as Record<string, unknown>[]).map(normalizeReportRow)
  } catch {
    return []
  }
}

export function useSupportReports(includeDrafts = false) {
  const key = includeDrafts ? SUPPORT_REPORTS_ADMIN_SWR_KEY : SUPPORT_REPORTS_PUBLIC_SWR_KEY
  const { data, isLoading, error, mutate: revalidate } = useSWR<SupportReport[]>(
    key,
    () => fetchSupportReports(includeDrafts),
    { revalidateOnFocus: false }
  )

  return {
    reports: data ?? [],
    loading: isLoading,
    error,
    revalidate,
  }
}

async function fetchActivePatronsCount(): Promise<number> {
  try {
    const { data, error } = await supabase.rpc('get_active_patrons_count')
    if (error || typeof data !== 'number' || !Number.isFinite(data)) {
      return 0
    }
    return Math.max(0, Math.round(data))
  } catch {
    return 0
  }
}

export function useActivePatronsCount() {
  const { data, mutate: revalidate } = useSWR<number>(
    ACTIVE_PATRONS_COUNT_SWR_KEY,
    fetchActivePatronsCount,
    {
      fallbackData: 0,
      revalidateOnFocus: false,
    }
  )

  return {
    count: data ?? 0,
    revalidate,
  }
}

async function fetchOwnPatronMembership(userId: string): Promise<PatronMembership | null> {
  try {
    const { data, error } = await supabase
      .from('patron_memberships')
      .select('user_id, is_active, show_badge, tier_rub, granted_at, updated_at')
      .eq('user_id', userId)
      .maybeSingle()

    if (error || !data) return null
    return data as PatronMembership
  } catch {
    return null
  }
}

export function useOwnPatronMembership(userId?: string | null) {
  const key = userId ? `patron_membership_${userId}` : null
  const { data, isLoading, mutate: revalidate } = useSWR<PatronMembership | null>(
    key,
    () => fetchOwnPatronMembership(userId!),
    { revalidateOnFocus: true }
  )

  const toggleBadgeVisibility = async (showBadge: boolean) => {
    if (!userId || !key) return { error: new Error('Not authenticated') }
    const previous = data ?? null
    if (previous) {
      await mutate(key, { ...previous, show_badge: showBadge }, false)
    }

    const { error } = await supabase.rpc('set_own_patron_badge_visibility', {
      p_show_badge: showBadge,
    })

    if (error) {
      await mutate(key, previous, false)
      await revalidate()
      return { error }
    }

    await revalidate()
    return { error: null }
  }

  return {
    membership: data ?? null,
    loading: isLoading,
    toggleBadgeVisibility,
    revalidate,
  }
}

export type OwnSupportStats = {
  confirmed_count: number
  is_patron: boolean
  show_badge: boolean
  tier_rub: number | null
  donor_code: string
}

export type SupportDonationProvider = 'cloudtips' | 'yookassa' | 'cloudpayments' | 'sbp' | 'manual'

export type SupportDonationRow = {
  id: string
  user_id: string | null
  provider: SupportDonationProvider
  provider_tx_id: string
  donor_code: string | null
  amount_rub: number
  status: 'confirmed' | 'refunded'
  donated_at: string
  note: string | null
  recorded_by: string | null
  created_at: string
}

export type DonorLookupMatch = {
  id: string
  name: string | null
  username: string | null
  donor_code: string
  confirmed_count: number
}

export const ADMIN_SUPPORT_DONATIONS_SWR_KEY = 'admin_support_donations'

const EMPTY_SUPPORT_STATS: OwnSupportStats = {
  confirmed_count: 0,
  is_patron: false,
  show_badge: true,
  tier_rub: null,
  donor_code: '',
}

async function fetchOwnSupportStats(userId: string): Promise<OwnSupportStats> {
  try {
    const { data, error } = await supabase.rpc('get_own_support_stats')
    if (error || !data || typeof data !== 'object') {
      return { ...EMPTY_SUPPORT_STATS }
    }
    const src = data as Record<string, unknown>
    return {
      confirmed_count: toNonNegativeInt(src.confirmed_count, 0, 1_000_000),
      is_patron: Boolean(src.is_patron),
      show_badge: src.show_badge === undefined ? true : Boolean(src.show_badge),
      tier_rub: typeof src.tier_rub === 'number' && Number.isFinite(src.tier_rub) ? Math.round(src.tier_rub) : null,
      donor_code: typeof src.donor_code === 'string' && src.donor_code.trim() ? src.donor_code.trim() : `ORAZA-${userId.replace(/-/g, '').slice(0, 6).toUpperCase()}`,
    }
  } catch {
    return { ...EMPTY_SUPPORT_STATS }
  }
}

export function useOwnSupportStats(userId?: string | null) {
  const key = userId ? `own_support_stats_${userId}` : null
  const { data, isLoading, mutate: revalidate } = useSWR<OwnSupportStats>(
    key,
    () => fetchOwnSupportStats(userId!),
    { revalidateOnFocus: true }
  )

  const toggleBadgeVisibility = async (showBadge: boolean) => {
    if (!userId || !key) return { error: new Error('Not authenticated') }
    const previous = data ?? null
    if (previous) {
      await mutate(key, { ...previous, show_badge: showBadge }, false)
    }

    const { error } = await supabase.rpc('set_own_patron_badge_visibility', {
      p_show_badge: showBadge,
    })

    if (error) {
      await mutate(key, previous, false)
      await revalidate()
      return { error }
    }

    await revalidate()
    await mutate(`patron_membership_${userId}`)
    return { error: null }
  }

  return {
    stats: data ?? EMPTY_SUPPORT_STATS,
    loading: isLoading,
    toggleBadgeVisibility,
    revalidate,
  }
}

export function useAdminSupportDonations(enabled: boolean) {
  const { data, isLoading, error, mutate: revalidate } = useSWR<SupportDonationRow[]>(
    enabled ? ADMIN_SUPPORT_DONATIONS_SWR_KEY : null,
    async () => {
      const { data: rows, error: fetchErr } = await supabase
        .from('support_donations')
        .select('*')
        .order('donated_at', { ascending: false })
        .limit(30)
      if (fetchErr) throw fetchErr
      return (rows as SupportDonationRow[]) ?? []
    },
    { revalidateOnFocus: false }
  )

  return {
    donations: data ?? [],
    loading: isLoading,
    error,
    revalidate,
  }
}

export async function findUserByDonorCode(code: string): Promise<{ matches: DonorLookupMatch[]; error: Error | null }> {
  const { data, error } = await supabase.rpc('find_user_by_donor_code', {
    p_code: code.trim(),
  })
  if (error) {
    return { matches: [], error: new Error(error.message) }
  }
  return { matches: (data as DonorLookupMatch[]) ?? [], error: null }
}

export async function recordSupportDonation(params: {
  userId: string
  providerTxId: string
  amountRub: number
  provider: SupportDonationProvider
  note?: string
}): Promise<{ id: string | null; error: { message: string; code?: string } | null }> {
  const { data, error } = await supabase.rpc('record_support_donation', {
    p_user_id: params.userId,
    p_provider_tx_id: params.providerTxId.trim(),
    p_amount_rub: Math.round(params.amountRub),
    p_provider: params.provider,
    p_note: params.note?.trim() || null,
  })
  if (error) {
    return { id: null, error: { message: error.message, code: error.code } }
  }
  await mutate(ADMIN_SUPPORT_DONATIONS_SWR_KEY)
  await mutate(`own_support_stats_${params.userId}`)
  return { id: typeof data === 'string' ? data : null, error: null }
}

export async function setSupportDonationStatus(
  donationId: string,
  status: 'confirmed' | 'refunded',
  userId?: string | null
): Promise<{ error: { message: string } | null }> {
  const { error } = await supabase.rpc('set_support_donation_status', {
    p_donation_id: donationId,
    p_status: status,
  })
  if (error) {
    return { error: { message: error.message } }
  }
  await mutate(ADMIN_SUPPORT_DONATIONS_SWR_KEY)
  if (userId) await mutate(`own_support_stats_${userId}`)
  return { error: null }
}

