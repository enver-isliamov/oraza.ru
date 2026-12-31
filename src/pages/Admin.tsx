import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Users, Shield, Settings, BarChart3, ChevronLeft, Edit, Trash2, Plus, X, Check, Save, BookOpen, ToggleRight, ChevronRight, ArrowUp, ArrowDown, Heart, BadgeCheck, ShieldCheck, Camera, Store } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useFeatureToggles, FeatureToggleKey } from '../hooks/useFeatureToggles'
import AdminSupportTab from '../components/AdminSupportTab'
import AdminMastersTab from '../components/AdminMastersTab'
import { RitualIcon, RITUAL_ICON_OPTIONS } from '../components/RitualIcon'
import { getRitualById, rituals as staticRituals } from '../store/data/rituals'
import { ACTIVE_PATRONS_COUNT_SWR_KEY } from '../hooks/useSupportConfig'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog'
import { Button } from '../components/ui/button'
import { Textarea } from '../components/ui/textarea'
import useSWR, { mutate } from 'swr'
import { toast } from 'sonner'

type Tab = 'stats' | 'users' | 'events' | 'help' | 'meetings' | 'rituals' | 'masters' | 'support' | 'settings' | 'moderation'
type UserRow = { id: string; name: string; username?: string | null; avatar_url?: string; role: string; provider?: string; created_at: string }
type EventRow = { id: string; event_date: string; title: string; title_crh?: string; description?: string; description_crh?: string; type: string }
type HelpRow  = { id: string; title: string; type: string; urgency: string; status: string; location: string; created_at: string; responses_count?: number; author_id?: string; cloudtips_url?: string; fund_verified?: boolean; fund_verification_note?: string | null; photo_reports_count?: number; organizer_verified?: boolean }
type MeetRow  = { id: string; village: string; organizer: string; meeting_date: string; status: string; attendees_count?: number; fund_cloudtips_url?: string; fund_goal?: number; fund_verified?: boolean; fund_verification_note?: string | null; photo_reports_count?: number; organizer_verified?: boolean }
type RitualRow = { id: string; title: string; title_crh?: string; subtitle?: string; subtitle_crh?: string; icon?: string; sort_order?: number; _isStaticOnly?: boolean }
type RitualStepRow = { id: number; ritual_id: string; step_order: number; title: string; title_crh?: string; description?: string; description_crh?: string }
type ReportRow = { id: string; reporter_id: string; target_type: string; target_id: string; reason: string; description?: string; status: string; created_at: string }
type AuditLogRow = { id: string; admin_id: string; action: string; target_type: string; target_id: string; created_at: string; admin?: { name: string; email?: string } }

const RITUAL_SLUG_RE = /^[a-z0-9-]+$/

function safeParseInt(value: string, fallback = 0): number {
  const n = parseInt(value, 10)
  return Number.isFinite(n) ? n : fallback
}

function formatDateOnlyRu(dateStr?: string | null): string {
  if (!dateStr) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr)
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString('ru-RU')
  }
  const parsed = new Date(dateStr)
  return Number.isNaN(parsed.getTime()) ? dateStr : parsed.toLocaleDateString('ru-RU')
}

const fetcher = async (key: string): Promise<{ data: UserRow[] | null; count: number | null }> => {
  const [table, pageStr, limitStr] = key.split(':');
  const page = parseInt(pageStr, 10);
  const limit = parseInt(limitStr, 10);
  const from = (page - 1) * limit;
  const to = from + limit - 1;

  if (table === 'profiles') {
    const { data, count, error } = await supabase
      .from('profiles')
      .select('id, name, username, avatar_url, role, provider, created_at', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);
    if (error) throw error;
    return { data: (data as UserRow[] | null) ?? null, count };
  }

  const { data, count, error } = await supabase
    .from(table)
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);
  if (error) throw error;
  return { data: (data as UserRow[] | null) ?? null, count };
};

export default function Admin() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const { featureToggles, setFeatureToggle } = useFeatureToggles()
  const [savingToggle, setSavingToggle] = useState<FeatureToggleKey | null>(null)
  const isModerator = profile?.role === 'moderator'
  const [tab, setTab] = useState<Tab>(isModerator ? 'moderation' : 'stats')
  const [stats, setStats] = useState<Record<string, number>>({})
  const [events, setEvents] = useState<EventRow[]>([])
  const [helpReqs, setHelpReqs] = useState<HelpRow[]>([])
  const [meetingList, setMeetingList] = useState<MeetRow[]>([])
  const [rituals, setRituals] = useState<RitualRow[]>([])
  const [ritualSteps, setRitualSteps] = useState<RitualStepRow[]>([])
  const [selectedRitual, setSelectedRitual] = useState<RitualRow | null>(null)
  const [reports, setReports] = useState<ReportRow[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([])
  const [loading, setLoading] = useState(false)
  const [editEvent, setEditEvent] = useState<Partial<EventRow> | null>(null)
  const [editUser, setEditUser] = useState<UserRow | null>(null)
  const [editRitual, setEditRitual] = useState<Partial<RitualRow> | null>(null)
  const [editingRitualIsNew, setEditingRitualIsNew] = useState(false)
  const [editStep, setEditStep] = useState<Partial<RitualStepRow> | null>(null)

  // Pagination state for users
  const [usersPage, setUsersPage] = useState(1);
  const usersLimit = 10;
  
  const { data: usersData, mutate: mutateUsers } = useSWR(
    tab === 'users' && !isModerator ? `profiles:${usersPage}:${usersLimit}` : null,
    fetcher
  );
  const [patronMap, setPatronMap] = useState<Record<string, { is_active: boolean; show_badge: boolean; tier_rub: number | null }>>({})
  const [patronMapLoading, setPatronMapLoading] = useState(false)
  const [patronMapLoadedKey, setPatronMapLoadedKey] = useState<string | null>(null)
  const [editPatronActive, setEditPatronActive] = useState(false)
  const [editPatronTier, setEditPatronTier] = useState('')
  const [savingPatron, setSavingPatron] = useState(false)

  const [verifiedMap, setVerifiedMap] = useState<Record<string, { is_verified: boolean; note: string | null }>>({})
  const [verifiedMapLoading, setVerifiedMapLoading] = useState(false)
  const [verifiedMapLoadedKey, setVerifiedMapLoadedKey] = useState<string | null>(null)
  const [editOrgVerified, setEditOrgVerified] = useState(false)
  const [editOrgNote, setEditOrgNote] = useState('')
  const [savingOrgVerified, setSavingOrgVerified] = useState(false)

  const [verifyFundTarget, setVerifyFundTarget] = useState<{
    type: 'meeting' | 'help_request'
    id: string
    title: string
    verified: boolean
    note: string
  } | null>(null)
  const [savingFundVerify, setSavingFundVerify] = useState(false)

  const currentUsersKey = usersData?.data?.map((u) => u.id).join(',') ?? ''
  const patronDataReady = Boolean(currentUsersKey) && !patronMapLoading && patronMapLoadedKey === currentUsersKey
  const verifiedDataReady = Boolean(currentUsersKey) && !verifiedMapLoading && verifiedMapLoadedKey === currentUsersKey

  useEffect(() => {
    const ids = usersData?.data?.map((u) => u.id) ?? []
    if (tab !== 'users' || isModerator || ids.length === 0) {
      setPatronMapLoading(false)
      setVerifiedMapLoading(false)
      return
    }
    const key = ids.join(',')
    let cancelled = false
    setPatronMapLoading(true)
    setVerifiedMapLoading(true)
    Promise.all([
      supabase
        .from('patron_memberships')
        .select('user_id, is_active, show_badge, tier_rub')
        .in('user_id', ids),
      supabase
        .from('verified_organizers')
        .select('user_id, is_verified, note')
        .in('user_id', ids),
    ]).then(([patronRes, verifiedRes]) => {
      if (cancelled) return
      if (!patronRes.error && patronRes.data) {
        const next: Record<string, { is_active: boolean; show_badge: boolean; tier_rub: number | null }> = {}
        for (const row of patronRes.data as Array<{ user_id: string; is_active: boolean; show_badge: boolean; tier_rub: number | null }>) {
          next[row.user_id] = {
            is_active: Boolean(row.is_active),
            show_badge: Boolean(row.show_badge),
            tier_rub: typeof row.tier_rub === 'number' ? row.tier_rub : null,
          }
        }
        setPatronMap(next)
        setPatronMapLoadedKey(key)
      }
      if (!verifiedRes.error && verifiedRes.data) {
        const nextV: Record<string, { is_verified: boolean; note: string | null }> = {}
        for (const row of verifiedRes.data as Array<{ user_id: string; is_verified: boolean; note: string | null }>) {
          nextV[row.user_id] = {
            is_verified: Boolean(row.is_verified),
            note: typeof row.note === 'string' ? row.note : null,
          }
        }
        setVerifiedMap(nextV)
        setVerifiedMapLoadedKey(key)
      }
      setPatronMapLoading(false)
      setVerifiedMapLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [tab, isModerator, usersData])

  useEffect(() => {
    if (!editUser || !patronDataReady) return
    const currentPatron = patronMap[editUser.id]
    setEditPatronActive(Boolean(currentPatron?.is_active))
    setEditPatronTier(currentPatron?.tier_rub ? String(currentPatron.tier_rub) : '')
  }, [editUser, patronDataReady, patronMap])

  useEffect(() => {
    if (!editUser || !verifiedDataReady) return
    const currentVerified = verifiedMap[editUser.id]
    setEditOrgVerified(Boolean(currentVerified?.is_verified))
    setEditOrgNote(currentVerified?.note ?? '')
  }, [editUser, verifiedDataReady, verifiedMap])

  const [deleteConfirm, setDeleteConfirm] = useState<{ id: string | number; type: 'event' | 'ritual' | 'step'; title: string } | null>(null)

  const loadTab = useCallback(async (tabName: Tab) => {
    setLoading(true)
    try {
      if (tabName === 'stats' && !isModerator) {
        const { data, error } = await supabase.from('admin_stats').select('*').single()
        if (error) throw error
        if (data) setStats(data as any)
      }
      if (tabName === 'events') {
        const { data, error } = await supabase.from('ethno_events').select('*').order('event_date')
        if (error) throw error
        if (data) setEvents(data as EventRow[])
      }
      if (tabName === 'help') {
        const { data, error } = await supabase.from('help_requests_with_count').select('*').order('created_at', { ascending: false })
        if (error) throw error
        if (data) setHelpReqs(data as HelpRow[])
      }
      if (tabName === 'moderation') {
        const [hRes, rRes, aRes] = await Promise.all([
          supabase.from('help_requests_with_count').select('*').eq('status', 'pending').order('created_at', { ascending: false }),
          supabase.from('reports').select('*').order('created_at', { ascending: false }),
          supabase.from('audit_logs').select('*, admin:profiles!audit_logs_admin_id_fkey(name)').order('created_at', { ascending: false }).limit(50),
        ])
        if (hRes.error) throw hRes.error
        if (rRes.error) throw rRes.error
        if (aRes.error) throw aRes.error
        if (hRes.data) setHelpReqs(hRes.data as HelpRow[])
        if (rRes.data) setReports(rRes.data as ReportRow[])
        if (aRes.data) setAuditLogs(aRes.data as AuditLogRow[])
      }
      if (tabName === 'meetings') {
        // Используем VIEW meetings_with_stats для получения вычисляемых полей
        const { data, error } = await supabase.from('meetings_with_stats').select('*').order('meeting_date', { ascending: false })
        if (error) throw error
        if (data) setMeetingList(data as MeetRow[])
      }
      if (tabName === 'rituals') {
        const { data, error } = await supabase.from('rituals').select('*').order('sort_order')
        if (error) throw error
        const dbRows = (data as RitualRow[] | null) ?? []
        const dbIds = new Set(dbRows.map((r) => r.id))
        const merged: RitualRow[] = [...dbRows]
        staticRituals.forEach((sr, idx) => {
          if (!dbIds.has(sr.id)) {
            merged.push({
              id: sr.id,
              title: sr.title,
              title_crh: sr.titleCrh,
              subtitle: sr.subtitle,
              subtitle_crh: sr.subtitleCrh,
              icon: sr.icon,
              sort_order: idx + 1,
              _isStaticOnly: true,
            })
          }
        })
        merged.sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999))
        setRituals(merged)
        setSelectedRitual(null)
        setRitualSteps([])
      }
    } catch (error) {
      console.error('Error loading tab data:', error)
      toast.error(t('admin.error_loading'))
    } finally {
      setLoading(false)
    }
  }, [isModerator, t])

  useEffect(() => { loadTab(tab) }, [tab, loadTab])

  const logAudit = async (action: string, target_type: string, target_id: string) => {
    if (!profile) return
    const { error } = await supabase.rpc('log_admin_action', {
      p_action: action,
      p_target_type: target_type,
      p_target_id: target_id
    })
    if (error) console.error('Error logging audit:', error)
  }

  const handleToggleFeature = async (id: FeatureToggleKey) => {
    if (savingToggle) return
    const nextValue = !featureToggles[id]
    setSavingToggle(id)
    const { error } = await setFeatureToggle(id, nextValue, user?.id)
    setSavingToggle(null)
    if (error) {
      toast.error('Не удалось сохранить настройку')
      return
    }
    await logAudit(nextValue ? 'enable_feature' : 'disable_feature', 'app_settings', id)
    toast.success(t('admin.success_save'))
  }

  const ensureRitualInDb = async (ritual: RitualRow): Promise<RitualRow | null> => {
    if (!ritual._isStaticOnly) return ritual
    const payload = {
      id: ritual.id,
      title: ritual.title,
      title_crh: ritual.title_crh || null,
      subtitle: ritual.subtitle || null,
      subtitle_crh: ritual.subtitle_crh || null,
      icon: ritual.icon || 'book',
      sort_order: ritual.sort_order ?? 0,
    }
    const { error } = await supabase.from('rituals').upsert(payload, { onConflict: 'id' })
    if (error) {
      toast.error(t('admin.error_loading'))
      return null
    }
    const staticMatch = getRitualById(ritual.id)
    if (staticMatch && staticMatch.steps.length > 0) {
      const { count } = await supabase
        .from('ritual_steps')
        .select('id', { count: 'exact', head: true })
        .eq('ritual_id', ritual.id)
      if (!count || count === 0) {
        const stepsPayload = staticMatch.steps.map((s, idx) => ({
          ritual_id: ritual.id,
          step_order: idx + 1,
          title: s.title,
          title_crh: s.titleCrh || null,
          description: s.description || null,
          description_crh: s.descriptionCrh || null,
        }))
        await supabase.from('ritual_steps').insert(stepsPayload)
      }
    }
    const hydrated: RitualRow = { ...ritual, _isStaticOnly: false }
    setRituals((prev) => prev.map((r) => (r.id === ritual.id ? hydrated : r)))
    return hydrated
  }

  const saveEvent = async () => {
    if (!editEvent) return
    if (!editEvent.event_date?.trim() || !editEvent.title?.trim()) {
      toast.error(t('admin.required_fields_error'))
      return
    }
    const payload = {
      event_date: editEvent.event_date.trim(),
      title: editEvent.title.trim(),
      title_crh: editEvent.title_crh?.trim() || null,
      description: editEvent.description?.trim() || null,
      description_crh: editEvent.description_crh?.trim() || null,
      type: editEvent.type || 'holiday',
    }
    if (editEvent.id) {
      const { error } = await supabase.from('ethno_events').update(payload).eq('id', editEvent.id)
      if (error) {
        toast.error(error.message || t('admin.error_loading'))
        return
      }
      await logAudit('update', 'ethno_events', editEvent.id)
    } else {
      const { data, error } = await supabase.from('ethno_events').insert(payload).select().single()
      if (error) {
        toast.error(error.message || t('admin.error_loading'))
        return
      }
      if (data) await logAudit('create', 'ethno_events', data.id)
    }
    await mutate('ethno_events')
    setEditEvent(null); loadTab('events'); toast.success(t('admin.success_save'))
  }

  const handleDelete = async () => {
    if (!deleteConfirm) return
    const { id, type } = deleteConfirm
    try {
      if (type === 'event') {
        const { error } = await supabase.from('ethno_events').delete().eq('id', id)
        if (error) throw error
        await logAudit('delete', 'ethno_events', String(id))
        await mutate('ethno_events')
        loadTab('events')
      } else if (type === 'ritual') {
        const target = rituals.find((r) => r.id === String(id))
        if (!target?._isStaticOnly) {
          const { error } = await supabase.from('rituals').delete().eq('id', id)
          if (error) throw error
          await logAudit('delete', 'rituals', String(id))
        }
        await mutate('rituals')
        await mutate(`ritual_${id}`)
        loadTab('rituals')
      } else if (type === 'step') {
        const { error } = await supabase.from('ritual_steps').delete().eq('id', id)
        if (error) throw error
        await logAudit('delete', 'ritual_steps', String(id))
        if (selectedRitual) {
          await mutate(`ritual_${selectedRitual.id}`)
          loadRitualSteps(selectedRitual.id)
        }
      }
      toast.success(t('admin.success_delete'))
    } catch (error) {
      console.error('Delete error:', error)
      toast.error(t('admin.error_delete'))
    } finally {
      setDeleteConfirm(null)
    }
  }

  const saveRitual = async () => {
    if (!editRitual) return
    const cleanId = (editRitual.id || '').trim().toLowerCase()
    const cleanTitle = (editRitual.title || '').trim()
    if (!cleanId || !cleanTitle) {
      toast.error(t('admin.required_fields_error'))
      return
    }
    if (!RITUAL_SLUG_RE.test(cleanId)) {
      toast.error(t('admin.invalid_slug_error'))
      return
    }
    const payload = {
      id: cleanId,
      title: cleanTitle,
      title_crh: editRitual.title_crh?.trim() || null,
      subtitle: editRitual.subtitle?.trim() || null,
      subtitle_crh: editRitual.subtitle_crh?.trim() || null,
      icon: editRitual.icon?.trim() || 'book',
      sort_order: typeof editRitual.sort_order === 'number' && Number.isFinite(editRitual.sort_order) ? editRitual.sort_order : 0,
    }
    if (editingRitualIsNew) {
      const { data, error } = await supabase.from('rituals').insert(payload).select().single()
      if (error) {
        toast.error(error.message || t('admin.error_loading'))
        return
      }
      if (data) await logAudit('create', 'rituals', data.id)
    } else if (editRitual._isStaticOnly) {
      const { error } = await supabase.from('rituals').upsert(payload, { onConflict: 'id' })
      if (error) {
        toast.error(error.message || t('admin.error_loading'))
        return
      }
      const staticMatch = getRitualById(cleanId)
      if (staticMatch && staticMatch.steps.length > 0) {
        const { count } = await supabase
          .from('ritual_steps')
          .select('id', { count: 'exact', head: true })
          .eq('ritual_id', cleanId)
        if (!count || count === 0) {
          await supabase.from('ritual_steps').insert(
            staticMatch.steps.map((s, idx) => ({
              ritual_id: cleanId,
              step_order: idx + 1,
              title: s.title,
              title_crh: s.titleCrh || null,
              description: s.description || null,
              description_crh: s.descriptionCrh || null,
            }))
          )
        }
      }
      await logAudit('create', 'rituals', cleanId)
    } else {
      const { error } = await supabase.from('rituals').update({
        title: payload.title,
        title_crh: payload.title_crh,
        subtitle: payload.subtitle,
        subtitle_crh: payload.subtitle_crh,
        icon: payload.icon,
        sort_order: payload.sort_order,
      }).eq('id', cleanId)
      if (error) {
        toast.error(error.message || t('admin.error_loading'))
        return
      }
      await logAudit('update', 'rituals', cleanId)
    }
    await mutate('rituals')
    await mutate(`ritual_${cleanId}`)
    setEditRitual(null)
    setEditingRitualIsNew(false)
    loadTab('rituals')
    toast.success(t('admin.ritual_saved'))
  }

  const deleteRitual = async (id: string) => {
    const ritual = rituals.find(r => r.id === id)
    setDeleteConfirm({ id, type: 'ritual', title: ritual?.title || 'обряд' })
  }

  const loadRitualSteps = async (ritualId: string) => {
    setLoading(true)
    try {
      const { data, error } = await supabase.from('ritual_steps').select('*').eq('ritual_id', ritualId).order('step_order')
      if (error) throw error
      if (data) setRitualSteps(data as RitualStepRow[])
    } catch (error) {
      console.error('Error loading ritual steps:', error)
      toast.error(t('admin.error_loading'))
    } finally {
      setLoading(false)
    }
  }

  const openRitualSteps = async (r: RitualRow) => {
    const hydrated = await ensureRitualInDb(r)
    if (!hydrated) return
    setSelectedRitual(hydrated)
    loadRitualSteps(hydrated.id)
  }

  const saveStep = async () => {
    if (!editStep || !selectedRitual) return
    const cleanTitle = (editStep.title || '').trim()
    if (!cleanTitle) {
      toast.error(t('admin.required_fields_error'))
      return
    }
    const stepData = {
      ritual_id: selectedRitual.id,
      title: cleanTitle,
      title_crh: editStep.title_crh?.trim() || null,
      description: editStep.description?.trim() || null,
      description_crh: editStep.description_crh?.trim() || null,
      step_order: typeof editStep.step_order === 'number' && Number.isFinite(editStep.step_order)
        ? editStep.step_order
        : ritualSteps.length + 1,
    }
    if (editStep.id) {
      const { error } = await supabase.from('ritual_steps').update(stepData).eq('id', editStep.id)
      if (error) {
        toast.error(error.message || t('admin.error_loading'))
        return
      }
      await logAudit('update', 'ritual_steps', String(editStep.id))
    } else {
      const { error } = await supabase.from('ritual_steps').insert(stepData)
      if (error) {
        toast.error(error.message || t('admin.error_loading'))
        return
      }
      await logAudit('create', 'ritual_steps', selectedRitual.id)
    }
    await mutate(`ritual_${selectedRitual.id}`)
    setEditStep(null); loadRitualSteps(selectedRitual.id); toast.success(t('admin.step_saved'))
  }

  const deleteStep = async (id: number) => {
    const step = ritualSteps.find(s => s.id === id)
    setDeleteConfirm({ id, type: 'step', title: step?.title || 'шаг' })
  }

  const moveStep = async (step: RitualStepRow, direction: 'up' | 'down') => {
    if (!selectedRitual) return
    const index = ritualSteps.findIndex(s => s.id === step.id)
    if (index < 0) return
    if (direction === 'up' && index === 0) return
    if (direction === 'down' && index === ritualSteps.length - 1) return

    const targetIndex = direction === 'up' ? index - 1 : index + 1
    const reordered = [...ritualSteps]
    const [moved] = reordered.splice(index, 1)
    reordered.splice(targetIndex, 0, moved)

    // Normalize sequential step_order values so duplicates never break swapping
    const updates = reordered
      .map((item, idx) => ({ id: item.id, step_order: idx + 1, prev: item.step_order }))
      .filter((u) => u.step_order !== u.prev)

    for (const u of updates) {
      const { error } = await supabase.from('ritual_steps').update({ step_order: u.step_order }).eq('id', u.id)
      if (error) {
        toast.error(error.message || t('admin.error_loading'))
        loadRitualSteps(selectedRitual.id)
        return
      }
    }
    await mutate(`ritual_${selectedRitual.id}`)
    loadRitualSteps(selectedRitual.id)
  }

  const updateUserRole = async (uid: string, role: string) => {
    if (isModerator) return

    const { error } = await supabase.rpc('set_user_role', { target_user_id: uid, new_role: role })

    if (error) {
      console.error('Error updating role:', error)
      toast.error(t('admin.error_role_update'))
      return
    }
    await logAudit('update_role', 'profiles', uid)
    if (usersData) {
      mutateUsers()
    }
    setEditUser(null); toast.success(t('admin.role_updated'))
  }

  const savePatronStatus = async (uid: string) => {
    if (isModerator || savingPatron || !patronDataReady) return
    const trimmedTier = editPatronTier.trim()
    let parsedTier: number | null = null
    if (trimmedTier !== '') {
      const n = Number(trimmedTier)
      if (!Number.isFinite(n) || n < 50 || n > 1000000) {
        toast.error('Уровень поддержки должен быть от 50 до 1 000 000 ₽ или пустым')
        return
      }
      parsedTier = Math.round(n)
    }

    setSavingPatron(true)
    const { error } = await supabase.rpc('set_user_patron_status', {
      target_user_id: uid,
      p_is_active: editPatronActive,
      p_tier_rub: parsedTier,
    })
    setSavingPatron(false)

    if (error) {
      toast.error('Не удалось обновить статус попечителя')
      return
    }

    setPatronMap((prev) => ({
      ...prev,
      [uid]: {
        is_active: editPatronActive,
        show_badge: prev[uid]?.show_badge ?? true,
        tier_rub: parsedTier,
      },
    }))
    await logAudit(editPatronActive ? 'grant_patron' : 'revoke_patron', 'patron_memberships', uid)
    await mutate(ACTIVE_PATRONS_COUNT_SWR_KEY)
    toast.success(t('admin.patron_saved'))
  }

  const saveVerifiedOrganizer = async (uid: string) => {
    if (savingOrgVerified || !verifiedDataReady) return
    const trimmed = editOrgNote.trim()
    setSavingOrgVerified(true)
    const { error } = await supabase.rpc('set_user_verified_organizer', {
      target_user_id: uid,
      p_is_verified: editOrgVerified,
      p_note: trimmed || null,
    })
    setSavingOrgVerified(false)
    if (error) {
      toast.error(t('admin.verified_org_error'))
      return
    }
    setVerifiedMap((prev) => ({
      ...prev,
      [uid]: {
        is_verified: editOrgVerified,
        note: editOrgVerified ? (trimmed || null) : null,
      },
    }))
    await logAudit(editOrgVerified ? 'verify_organizer' : 'unverify_organizer', 'verified_organizers', uid)
    await mutate('meetings')
    await mutate('help_requests')
    toast.success(t('admin.verified_org_saved'))
  }

  const saveFundVerification = async () => {
    if (!verifyFundTarget || savingFundVerify) return
    const trimmed = verifyFundTarget.note.trim()
    setSavingFundVerify(true)
    const rpcName =
      verifyFundTarget.type === 'meeting'
        ? 'set_meeting_fund_verification'
        : 'set_help_request_fund_verification'
    const params =
      verifyFundTarget.type === 'meeting'
        ? { p_meeting_id: verifyFundTarget.id, p_verified: verifyFundTarget.verified, p_note: trimmed || null }
        : { p_request_id: verifyFundTarget.id, p_verified: verifyFundTarget.verified, p_note: trimmed || null }
    const { error } = await supabase.rpc(rpcName, params)
    setSavingFundVerify(false)
    if (error) {
      toast.error(t('admin.verify_fund_error'))
      return
    }
    await logAudit(
      verifyFundTarget.verified ? 'verify_fund' : 'unverify_fund',
      verifyFundTarget.type === 'meeting' ? 'meetings' : 'help_requests',
      verifyFundTarget.id
    )
    if (verifyFundTarget.type === 'meeting') {
      await mutate('meetings')
      await mutate(`meeting_${verifyFundTarget.id}`)
    } else {
      await mutate('help_requests')
      await mutate(`yardym_detail_${verifyFundTarget.id}`)
    }
    setVerifyFundTarget(null)
    toast.success(t('admin.verify_fund_saved'))
    loadTab(tab)
  }

  const closeHelpRequest = async (id: string) => {
    const { error } = await supabase.from('help_requests').update({ status: 'completed' }).eq('id', id)
    if (error) {
      toast.error(error.message || t('admin.error_loading'))
      return
    }
    await logAudit('close', 'help_requests', id)
    await mutate('help_requests')
    await mutate(`yardym_detail_${id}`)
    loadTab('help'); toast.success(t('admin.request_closed'))
  }

  const allTabs = [
    { id: 'stats'    as Tab, label: t('admin.stats'),   icon: BarChart3, show: !isModerator },
    { id: 'users'    as Tab, label: t('admin.users'), icon: Users,     show: !isModerator },
    { id: 'moderation' as Tab, label: t('admin.moderation'), icon: Shield,    show: true },
    { id: 'events'   as Tab, label: t('admin.calendar'),    icon: Settings,  show: true },
    { id: 'help'     as Tab, label: t('admin.yardym'),         icon: Shield,    show: true },
    { id: 'meetings' as Tab, label: t('admin.meetings'),       icon: Settings,  show: true },
    { id: 'rituals'  as Tab, label: t('admin.rituals'),        icon: BookOpen,  show: true },
    { id: 'masters'  as Tab, label: t('admin.masters'),        icon: Store,     show: true },
    { id: 'support'  as Tab, label: t('admin.support'),        icon: Heart,     show: !isModerator },
    { id: 'settings' as Tab, label: t('admin.settings'),     icon: ToggleRight, show: !isModerator },
  ]
  const tabs = allTabs.filter(t => t.show)

  const statCards = [
    { key: 'total_users',     label: t('admin.stats_users'),    color: 'text-purple-600', bg: 'bg-purple-50' },
    { key: 'new_users_week',  label: t('admin.stats_week'),        color: 'text-blue-600',   bg: 'bg-blue-50' },
    { key: 'active_help',     label: t('admin.stats_requests'),        color: 'text-rose-600',   bg: 'bg-rose-50' },
    { key: 'urgent_help',     label: t('admin.stats_urgent'),          color: 'text-orange-600', bg: 'bg-orange-50' },
    { key: 'upcoming_meetings', label: t('admin.stats_meetings'),         color: 'text-amber-600',  bg: 'bg-amber-50' },
    { key: 'prayers_today',   label: t('admin.stats_prayers'),  color: 'text-emerald-600',bg: 'bg-emerald-50' },
  ]

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50 ym-hide-content">
      <div className="bg-white px-4 py-4 border-b border-gray-200">
        <button onClick={() => navigate('/sections')} className="flex items-center gap-2 text-gray-600 mb-2">
          <ChevronLeft className="w-5 h-5" /><span>{t('admin.sections')}</span>
        </button>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-gray-800">{t('admin.title')}</h1>
            <p className="text-sm text-gray-500">{profile?.name}</p>
          </div>
          <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center">
            <Shield className="w-5 h-5 text-purple-600" />
          </div>
        </div>
      </div>

      <div className="bg-white border-b border-gray-200 overflow-x-auto">
        <div className="flex hide-scrollbar">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setTab(id)}
              className={`flex items-center gap-1.5 px-4 py-3 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
                tab === id ? 'border-purple-500 text-purple-600' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}>
              <Icon className="w-4 h-4" />{label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 pb-24">
        {loading && (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => <div key={i} className="h-16 bg-white rounded-xl animate-pulse border border-gray-100" />)}
          </div>
        )}

        {/* STATS */}
        {!loading && tab === 'stats' && (
          <div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-4">
              {statCards.map(({ key, label, color, bg }) => (
                <div key={key} className={`${bg} rounded-xl p-4 border border-white`}>
                  <div className={`text-3xl font-bold ${color}`}>{stats[key] ?? '—'}</div>
                  <div className="text-sm text-gray-600 mt-1">{label}</div>
                </div>
              ))}
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
              <p className="text-sm text-emerald-700">
                {t('admin.supabase_realtime')}{' '}
                <a
                  href={(() => {
                    try {
                      const host = new URL(import.meta.env.VITE_SUPABASE_URL).hostname
                      const match = host.match(/^([a-z0-9-]+)\.supabase\.co$/i)
                      return match
                        ? `https://supabase.com/dashboard/project/${match[1]}`
                        : 'https://supabase.com/dashboard'
                    } catch {
                      return 'https://supabase.com/dashboard'
                    }
                  })()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium underline"
                >
                  Dashboard →
                </a>
              </p>
            </div>
          </div>
        )}

        {/* USERS */}
        {!loading && tab === 'users' && !isModerator && (
          <div className="space-y-3">
            {!usersData ? (
              <div className="text-center py-4 text-gray-500">{t('admin.loading')}</div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {usersData.data?.map(u => (
                    <div key={u.id} className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center font-semibold text-purple-600 flex-shrink-0">
                            {u.name?.[0]?.toUpperCase() ?? '?'}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-800 truncate">{u.name || t('admin.no_name')}</p>
                            <p className="text-xs text-gray-400 truncate">{u.provider} · {new Date(u.created_at).toLocaleDateString('ru-RU')}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0 flex-wrap justify-end">
                          {verifiedMap[u.id]?.is_verified && (
                            <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200">
                              <BadgeCheck className="w-3 h-3" />
                              {t('admin.verified_org_badge')}
                            </span>
                          )}
                          {patronMap[u.id]?.is_active && (
                            <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                              <Heart className="w-3 h-3" />
                              Попечитель
                            </span>
                          )}
                          <span className={`text-xs px-2 py-0.5 rounded-full ${
                            u.role === 'admin' ? 'bg-purple-100 text-purple-700'
                              : u.role === 'moderator' ? 'bg-blue-100 text-blue-700'
                              : 'bg-gray-100 text-gray-600'
                          }`}>{u.role === 'admin' ? t('admin.role_admin') : u.role === 'moderator' ? t('admin.role_moderator') : t('admin.role_user')}</span>
                          <button
                            onClick={() => {
                              const currentPatron = patronMap[u.id]
                              setEditPatronActive(Boolean(currentPatron?.is_active))
                              setEditPatronTier(currentPatron?.tier_rub ? String(currentPatron.tier_rub) : '')
                              const currentVerified = verifiedMap[u.id]
                              setEditOrgVerified(Boolean(currentVerified?.is_verified))
                              setEditOrgNote(currentVerified?.note ?? '')
                              setEditUser(u as UserRow)
                            }}
                            className="p-1.5 hover:bg-gray-100 rounded-lg"
                          >
                            <Edit className="w-4 h-4 text-gray-400" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                
                {/* Pagination Controls */}
                {usersData.count && usersData.count > usersLimit && (
                  <div className="flex items-center justify-between bg-white p-4 rounded-xl shadow-sm border border-gray-100 mt-4">
                    <button 
                      onClick={() => setUsersPage(p => Math.max(1, p - 1))}
                      disabled={usersPage === 1}
                      className="p-2 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-5 h-5 text-gray-600" />
                    </button>
                    <span className="text-sm text-gray-600 font-medium">
                      {t('admin.page')} {usersPage} {t('admin.of')} {Math.ceil(usersData.count / usersLimit)}
                    </span>
                    <button 
                      onClick={() => setUsersPage(p => p + 1)}
                      disabled={usersPage >= Math.ceil(usersData.count / usersLimit)}
                      className="p-2 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="w-5 h-5 text-gray-600" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* MODERATION */}
        {!loading && tab === 'moderation' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold text-gray-800 mb-3">{t('admin.pending_moderation')}</h2>
              {helpReqs.length === 0 ? (
                <p className="text-sm text-gray-500 bg-white p-4 rounded-xl border border-gray-100">{t('admin.no_pending')}</p>
              ) : (
                <div className="space-y-3">
                  {helpReqs.map(r => (
                    <div key={r.id} className="bg-white rounded-xl p-4 shadow-sm border border-amber-200">
                      <div className="flex items-start justify-between mb-2">
                        <p className="font-semibold text-gray-800 flex-1 min-w-0">{r.title}</p>
                        <span className="text-xs px-2 py-0.5 rounded-full ml-2 flex-shrink-0 bg-amber-100 text-amber-700">{t('admin.on_moderation')}</span>
                      </div>
                      <p className="text-sm text-gray-500 mb-3">{r.location}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mb-3">
                        {r.fund_verified && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                            <ShieldCheck className="w-3 h-3" />
                            {t('admin.fund_verified_badge')}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setVerifyFundTarget({
                              type: 'help_request',
                              id: r.id,
                              title: r.title,
                              verified: Boolean(r.fund_verified),
                              note: r.fund_verification_note ?? '',
                            })
                          }
                          className="text-xs px-2.5 py-1 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50 inline-flex items-center gap-1"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          {r.fund_verified ? t('admin.fund_verified_badge') : t('admin.verify_fund_button')}
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={async () => {
                          const { error } = await supabase.from('help_requests').update({ status: 'active' }).eq('id', r.id)
                          if (error) {
                            toast.error(error.message || t('admin.error_loading'))
                            return
                          }
                          await logAudit('approve', 'help_requests', r.id)
                          if (r.author_id) {
                            await supabase.from('user_notifications').insert({
                              user_id: r.author_id,
                              type: 'system',
                              title: t('admin.request_approved_title'),
                              body: t('admin.request_approved_body', { title: r.title }),
                              link: `/yardym/${r.id}`
                            })
                          }
                          await mutate('help_requests')
                          await mutate(`yardym_detail_${r.id}`)
                          loadTab('moderation'); toast.success(t('admin.approved'))
                        }} className="flex-1 bg-emerald-500 text-white py-2 rounded-xl text-sm font-medium hover:bg-emerald-600">
                          {t('admin.approve')}
                        </button>
                        <button onClick={async () => {
                          const { error } = await supabase.from('help_requests').update({ status: 'rejected' }).eq('id', r.id)
                          if (error) {
                            toast.error(error.message || t('admin.error_loading'))
                            return
                          }
                          await logAudit('reject', 'help_requests', r.id)
                          if (r.author_id) {
                            await supabase.from('user_notifications').insert({
                              user_id: r.author_id,
                              type: 'system',
                              title: t('admin.request_rejected_title'),
                              body: t('admin.request_rejected_body', { title: r.title })
                            })
                          }
                          await mutate('help_requests')
                          await mutate(`yardym_detail_${r.id}`)
                          loadTab('moderation'); toast.success(t('admin.rejected'))
                        }} className="flex-1 bg-rose-100 text-rose-700 py-2 rounded-xl text-sm font-medium hover:bg-rose-200">
                          {t('admin.reject')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h2 className="text-lg font-bold text-gray-800 mb-3">{t('admin.reports')}</h2>
              {reports.length === 0 ? (
                <p className="text-sm text-gray-500 bg-white p-4 rounded-xl border border-gray-100">{t('admin.no_reports')}</p>
              ) : (
                <div className="space-y-3">
                  {reports.map(r => (
                    <div key={r.id} className="bg-white rounded-xl p-4 shadow-sm border border-rose-200">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <span className="text-xs font-bold text-rose-600 uppercase tracking-wider">
                            {r.target_type === 'help_request'
                              ? t('admin.report_type_request')
                              : r.target_type === 'profile'
                                ? t('admin.report_type_profile')
                                : r.target_type === 'village_data'
                                  ? t('admin.report_type_village')
                                  : r.target_type === 'prayer_time'
                                    ? t('admin.report_type_prayer')
                                    : t('admin.report_type_comment')}
                          </span>
                          <p className="font-medium text-gray-800 mt-1">{t('admin.report_reason')}: {r.reason}</p>
                          {r.description && (
                            <p className="text-sm text-gray-600 mt-1 whitespace-pre-wrap">{r.description}</p>
                          )}
                        </div>
                        <span className={`text-xs px-2 py-0.5 rounded-full ml-2 flex-shrink-0 ${r.status === 'pending' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-500'}`}>
                          {r.status === 'pending' ? t('admin.report_status_new') : t('admin.report_status_reviewed')}
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 mb-3">ID: {r.target_id}</p>
                      {r.status === 'pending' && (
                        <div className="flex items-center gap-2">
                          <button onClick={async () => {
                            const { error } = await supabase.from('reports').update({ status: 'reviewed' }).eq('id', r.id)
                            if (error) {
                              toast.error(error.message || t('admin.error_loading'))
                              return
                            }
                            await logAudit('review', 'reports', r.id)
                            loadTab('moderation'); toast.success(t('admin.success_reviewed'))
                          }} className="flex-1 bg-emerald-50 text-emerald-600 py-2 rounded-xl text-sm font-medium hover:bg-emerald-100">
                            {t('admin.reviewed')}
                          </button>
                          <button onClick={async () => {
                            const { error } = await supabase.from('reports').update({ status: 'dismissed' }).eq('id', r.id)
                            if (error) {
                              toast.error(error.message || t('admin.error_loading'))
                              return
                            }
                            await logAudit('dismiss', 'reports', r.id)
                            loadTab('moderation'); toast.success(t('admin.report_dismissed'))
                          }} className="flex-1 bg-gray-100 text-gray-600 py-2 rounded-xl text-sm font-medium hover:bg-gray-200">
                            {t('admin.reject')}
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h2 className="text-lg font-bold text-gray-800 mb-3">{t('admin.audit_log')}</h2>
              {auditLogs.length === 0 ? (
                <p className="text-sm text-gray-500 bg-white p-4 rounded-xl border border-gray-100">{t('admin.audit_empty')}</p>
              ) : (
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead className="bg-gray-50 text-gray-500 font-medium">
                        <tr>
                          <th className="px-4 py-3">{t('admin.audit_date')}</th>
                          <th className="px-4 py-3">{t('admin.audit_moderator')}</th>
                          <th className="px-4 py-3">{t('admin.audit_action')}</th>
                          <th className="px-4 py-3">{t('admin.audit_object')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {auditLogs.map(log => (
                          <tr key={log.id} className="hover:bg-gray-50">
                            <td className="px-4 py-3 text-gray-500 whitespace-nowrap">{new Date(log.created_at).toLocaleString('ru-RU')}</td>
                            <td className="px-4 py-3 font-medium text-gray-800">{log.admin?.name || t('admin.unknown')}</td>
                            <td className="px-4 py-3 text-gray-600">{log.action}</td>
                            <td className="px-4 py-3 text-gray-400 font-mono text-xs">{log.target_type} ({log.target_id.slice(0, 8)}...)</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* EVENTS */}
        {!loading && tab === 'events' && (
          <div>
            <button onClick={() => setEditEvent({ type: 'holiday' })}
              className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-sm font-medium mb-4 hover:bg-emerald-600">
              <Plus className="w-4 h-4" />{t('admin.add_event')}
            </button>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {events.map(e => (
                <div key={e.id} className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-gray-400">{e.event_date}</p>
                      <p className="font-semibold text-gray-800">{e.title}</p>
                      {e.description && <p className="text-sm text-gray-500 mt-0.5 line-clamp-2">{e.description}</p>}
                      <span className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full ${
                        e.type === 'holiday' ? 'bg-emerald-100 text-emerald-700'
                          : e.type === 'memorial' ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-700'
                      }`}>{e.type === 'holiday' ? t('admin.event_type_holiday') : e.type === 'memorial' ? t('admin.event_type_memorial') : t('admin.event_type_other')}</span>
                    </div>
                      <div className="flex gap-1 ml-2 flex-shrink-0">
                        <button onClick={() => setEditEvent(e)} className="p-1.5 hover:bg-gray-100 rounded-lg">
                          <Edit className="w-4 h-4 text-gray-400" />
                        </button>
                        <button onClick={() => setDeleteConfirm({ id: e.id, type: 'event', title: e.title })} className="p-1.5 hover:bg-rose-50 rounded-lg">
                          <Trash2 className="w-4 h-4 text-rose-400" />
                        </button>
                      </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* HELP */}
        {!loading && tab === 'help' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {helpReqs.map(r => (
              <div key={r.id} className={`rounded-xl p-4 shadow-sm border ${r.urgency === 'urgent' ? 'bg-rose-50 border-rose-200' : 'bg-white border-gray-100'}`}>
                <div className="flex items-start justify-between mb-1">
                  <p className="font-semibold text-gray-800 flex-1 min-w-0 truncate">{r.title}</p>
                  <span className={`text-xs px-2 py-0.5 rounded-full ml-2 flex-shrink-0 ${
                    r.status === 'active'
                      ? 'bg-green-100 text-green-700'
                      : r.status === 'pending'
                        ? 'bg-amber-100 text-amber-700'
                        : r.status === 'rejected'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-gray-100 text-gray-500'
                  }`}>
                    {r.status === 'active'
                      ? t('admin.active')
                      : r.status === 'pending'
                        ? t('admin.on_moderation')
                        : r.status === 'rejected'
                          ? t('admin.rejected')
                          : t('admin.closed')}
                  </span>
                </div>
                <p className="text-sm text-gray-500">{r.location}</p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {r.fund_verified && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      <ShieldCheck className="w-3 h-3" />
                      {t('admin.fund_verified_badge')}
                    </span>
                  )}
                  {(r.photo_reports_count ?? 0) > 0 && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                      <Camera className="w-3 h-3" />
                      {r.photo_reports_count}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2 mt-2 flex-wrap">
                  <span className="text-xs text-gray-400">{t('admin.responses')}: {r.responses_count ?? 0}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setVerifyFundTarget({
                          type: 'help_request',
                          id: r.id,
                          title: r.title,
                          verified: Boolean(r.fund_verified),
                          note: r.fund_verification_note ?? '',
                        })
                      }
                      className={`text-xs px-2.5 py-1 rounded-lg border inline-flex items-center gap-1 ${
                        r.fund_verified
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                          : 'text-gray-600 border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {r.fund_verified ? t('admin.fund_verified_badge') : t('admin.verify_fund_button')}
                    </button>
                    {r.status === 'active' && (
                      <button onClick={() => closeHelpRequest(r.id)}
                        className="text-xs text-gray-500 border border-gray-200 px-3 py-1 rounded-lg hover:bg-gray-50">
                        {t('admin.close')}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* MEETINGS */}
        {!loading && tab === 'meetings' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {meetingList.map(m => (
              <div key={m.id} className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 cursor-pointer hover:border-emerald-200"
                onClick={() => navigate(`/meetings/${m.id}`)}>
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-800 truncate">{m.village}</p>
                    <p className="text-sm text-gray-500">{m.organizer} · {formatDateOnlyRu(m.meeting_date)}</p>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {m.fund_cloudtips_url && (
                        <div className="flex items-center gap-1 text-[10px] font-medium text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded w-fit">
                          <Heart className="w-2.5 h-2.5 fill-rose-600" />
                          <span>CloudTips: {m.fund_cloudtips_url.slice(0, 20)}...</span>
                        </div>
                      )}
                      {m.fund_verified && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                          <ShieldCheck className="w-3 h-3" />
                          {t('admin.fund_verified_badge')}
                        </span>
                      )}
                      {(m.photo_reports_count ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full">
                          <Camera className="w-3 h-3" />
                          {m.photo_reports_count}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right ml-2 flex-shrink-0">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${m.status === 'upcoming' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-500'}`}>
                      {m.status === 'upcoming' ? t('admin.upcoming') : m.status}
                    </span>
                    <p className="text-xs text-gray-400 mt-0.5">{m.attendees_count ?? 0} {t('admin.people')}</p>
                  </div>
                </div>
                <div className="mt-2 pt-2 border-t border-gray-50 flex justify-end">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setVerifyFundTarget({
                        type: 'meeting',
                        id: m.id,
                        title: m.village,
                        verified: Boolean(m.fund_verified),
                        note: m.fund_verification_note ?? '',
                      })
                    }}
                    className={`text-xs px-2.5 py-1 rounded-lg border inline-flex items-center gap-1 ${
                      m.fund_verified
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                        : 'text-gray-600 border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {m.fund_verified ? t('admin.fund_verified_badge') : t('admin.verify_fund_button')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* RITUALS */}
        {!loading && tab === 'rituals' && (
          <div>
            {!selectedRitual ? (
              <>
                <button onClick={() => { setEditingRitualIsNew(true); setEditRitual({ icon: 'book', sort_order: rituals.length + 1 }); }}
                  className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-sm font-medium mb-4 hover:bg-emerald-600">
                  <Plus className="w-4 h-4" />{t('admin.add_ritual')}
                </button>
                <div className="space-y-3">
                  {rituals.map(r => (
                    <div key={r.id} className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 cursor-pointer hover:border-emerald-200"
                      onClick={() => openRitualSteps(r)}>
                      <div className="flex items-start justify-between">
                        <div className="flex-1 min-w-0 flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center flex-shrink-0">
                            <RitualIcon iconName={r.icon} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-semibold text-gray-800">{r.title}</p>
                              {r._isStaticOnly && (
                                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                  {t('admin.ritual_static_badge')}
                                </span>
                              )}
                            </div>
                            {r.subtitle && <p className="text-sm text-gray-500 mt-0.5">{r.subtitle}</p>}
                          </div>
                        </div>
                        <div className="flex gap-1 ml-2 flex-shrink-0">
                          <button onClick={(e) => { e.stopPropagation(); setEditingRitualIsNew(false); setEditRitual(r); }} className="p-1.5 hover:bg-gray-100 rounded-lg">
                            <Edit className="w-4 h-4 text-gray-400" />
                          </button>
                          <button onClick={(e) => { e.stopPropagation(); deleteRitual(r.id); }} className="p-1.5 hover:bg-rose-50 rounded-lg">
                            <Trash2 className="w-4 h-4 text-rose-400" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div>
                <div className="flex items-center justify-between mb-4">
                  <button onClick={() => setSelectedRitual(null)} className="flex items-center gap-1 text-gray-600">
                    <ChevronLeft className="w-5 h-5" /><span>{t('admin.back_to_list')}</span>
                  </button>
                  <h2 className="font-bold text-gray-800">{selectedRitual.title} — {t('admin.steps')}</h2>
                </div>
                
                <button onClick={() => setEditStep({ step_order: ritualSteps.length + 1 })}
                  className="flex items-center gap-2 bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-sm font-medium mb-4 hover:bg-emerald-600">
                  <Plus className="w-4 h-4" />{t('admin.add_step')}
                </button>

                <div className="space-y-3">
                  {ritualSteps.map((s, idx) => (
                    <div key={s.id} className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
                      <div className="flex items-start gap-3">
                        <div className="w-6 h-6 bg-gray-100 rounded-full flex items-center justify-center text-xs font-bold text-gray-500 flex-shrink-0">
                          {idx + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-semibold text-gray-800">{s.title}</p>
                          {s.description && <p className="text-sm text-gray-500 mt-1 line-clamp-2">{s.description}</p>}
                        </div>
                        <div className="flex flex-col gap-1">
                          <div className="flex gap-1">
                            <button onClick={() => moveStep(s, 'up')} disabled={idx === 0}
                              className="p-1 hover:bg-gray-100 rounded disabled:opacity-30">
                              <ArrowUp className="w-4 h-4 text-gray-400" />
                            </button>
                            <button onClick={() => moveStep(s, 'down')} disabled={idx === ritualSteps.length - 1}
                              className="p-1 hover:bg-gray-100 rounded disabled:opacity-30">
                              <ArrowDown className="w-4 h-4 text-gray-400" />
                            </button>
                          </div>
                          <div className="flex gap-1">
                            <button onClick={() => setEditStep(s)} className="p-1.5 hover:bg-gray-100 rounded-lg">
                              <Edit className="w-4 h-4 text-gray-400" />
                            </button>
                            <button onClick={() => deleteStep(s.id)} className="p-1.5 hover:bg-rose-50 rounded-lg">
                              <Trash2 className="w-4 h-4 text-rose-400" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                  {ritualSteps.length === 0 && (
                    <div className="text-center py-8 bg-white rounded-xl border border-dashed border-gray-200 text-gray-500">
                      {t('admin.no_steps')}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MASTERS */}
        {!loading && tab === 'masters' && (
          <AdminMastersTab />
        )}

        {/* SUPPORT & PATRONS CLUB */}
        {!loading && tab === 'support' && !isModerator && (
          <AdminSupportTab userId={user?.id} logAudit={logAudit} />
        )}

        {/* SETTINGS / FEATURE TOGGLES */}
        {!loading && tab === 'settings' && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
              <h2 className="font-semibold text-gray-800 mb-4">{t('admin.feature_toggles')}</h2>
              <p className="text-sm text-gray-500 mb-4">
                {t('admin.feature_toggles_desc')}
              </p>
              <div className="space-y-3">
                {([
                  { id: 'meetings', label: 'Встречи сёл' },
                  { id: 'yardym', label: 'Микро-Ярдым' },
                  { id: 'calendar', label: 'Этно-календарь' },
                  { id: 'rituals', label: 'Обряды' },
                  { id: 'masters', label: 'Мастера сообщества' },
                  { id: 'ramadan', label: 'Рамазан-режим' },
                  { id: 'preModeration', label: 'Премодерация Ярдым' }
                ] as const).map(({ id, label }) => (
                  <div key={id} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                    <span className="text-gray-700 font-medium">{label}</span>
                    <button
                      onClick={() => handleToggleFeature(id)}
                      disabled={savingToggle === id}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-60 ${
                        featureToggles[id] ? 'bg-emerald-500' : 'bg-gray-200'
                      }`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        featureToggles[id] ? 'translate-x-6' : 'translate-x-1'
                      }`} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center modal-overlay" onClick={() => setDeleteConfirm(null)}>
          <div className="bg-white w-[90%] max-w-sm rounded-2xl p-6 shadow-xl animate-scale-in" onClick={e => e.stopPropagation()}>
            <div className="text-center">
              <div className="w-16 h-16 bg-rose-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-8 h-8 text-rose-600" />
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">{t('admin.confirm_delete')}</h3>
              <p className="text-sm text-gray-500 mb-6">
                {t('admin.confirm_delete_desc', { title: deleteConfirm.title })}
              </p>
              <div className="flex gap-3">
                <button 
                  onClick={() => setDeleteConfirm(null)}
                  className="flex-1 py-3 border border-gray-200 rounded-xl text-gray-600 font-medium hover:bg-gray-50"
                >
                  {t('admin.cancel')}
                </button>
                <button 
                  onClick={handleDelete}
                  className="flex-1 bg-rose-500 text-white py-3 rounded-xl font-medium hover:bg-rose-600"
                >
                  {t('admin.delete')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Event Modal */}
      {editEvent && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center modal-overlay" onClick={() => setEditEvent(null)}>
          <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl p-6 animate-slide-up max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-800">{editEvent.id ? t('admin.edit') : t('admin.add')} {t('admin.event')}</h2>
              <button onClick={() => setEditEvent(null)}><X className="w-6 h-6 text-gray-400" /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Дата</label>
                <input type="date" value={editEvent.event_date ?? ''}
                  onChange={e => setEditEvent(v => ({ ...v, event_date: e.target.value }))}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent" />
              </div>
              {([['title','Название (рус)'],['title_crh','Название (крымтат)'],['description','Описание (рус)'],['description_crh','Описание (крымтат)']] as [keyof EventRow, string][]).map(([f, l]) => (
                <div key={f}>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{l}</label>
                  <input value={(editEvent as any)[f] ?? ''}
                    onChange={e => setEditEvent(v => ({ ...v, [f]: e.target.value }))}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent" />
                </div>
              ))}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Тип</label>
                <select value={editEvent.type ?? 'holiday'}
                  onChange={e => setEditEvent(v => ({ ...v, type: e.target.value }))}
                  className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent">
                  <option value="holiday">{t('admin.event_type_holiday')}</option>
                  <option value="memorial">{t('admin.event_type_memorial')}</option>
                  <option value="custom">{t('admin.event_type_other')}</option>
                </select>
              </div>
              <div className="flex gap-3">
                <button onClick={() => setEditEvent(null)} className="flex-1 py-3 border border-gray-200 rounded-xl text-gray-600">{t('admin.cancel')}</button>
                <button onClick={saveEvent} className="flex-1 bg-emerald-500 text-white py-3 rounded-xl font-medium hover:bg-emerald-600 flex items-center justify-center gap-2">
                  <Save className="w-4 h-4" />{t('admin.save')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit User Role Modal */}
      {editUser && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center modal-overlay" onClick={() => setEditUser(null)}>
          <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl p-6 animate-slide-up max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-800">{t('admin.edit_role')}</h2>
              <button onClick={() => setEditUser(null)}><X className="w-6 h-6 text-gray-400" /></button>
            </div>
            <p className="text-gray-600 mb-4">{editUser.name}</p>
            <div className="space-y-2">
              {([['user',t('admin.role_user_full')],['moderator',t('admin.role_moderator_full')],['admin',t('admin.role_admin_full')]] as [string,string][]).map(([role, label]) => (
                <button key={role} onClick={() => updateUserRole(editUser.id, role)}
                  className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border ${
                    editUser.role === role ? 'border-purple-500 bg-purple-50 text-purple-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}>
                  <span>{label}</span>
                  {editUser.role === role && <Check className="w-5 h-5" />}
                </button>
              ))}
            </div>
            <div className="mt-5 pt-4 border-t border-gray-100 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-800">{t('admin.patron_section_title')}</span>
                <label className={`inline-flex items-center gap-2 text-xs text-gray-600 ${patronDataReady ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}>
                  <input
                    type="checkbox"
                    disabled={!patronDataReady || savingPatron}
                    checked={editPatronActive}
                    onChange={(e) => setEditPatronActive(e.target.checked)}
                    className="w-4 h-4 accent-amber-600"
                  />
                  <span>{t('admin.patron_active_label')}</span>
                </label>
              </div>
              {!patronDataReady && (
                <p className="text-xs text-gray-500">Загрузка статуса…</p>
              )}
              <input
                type="number"
                min={50}
                max={1000000}
                disabled={!patronDataReady || savingPatron}
                value={editPatronTier}
                onChange={(e) => setEditPatronTier(e.target.value)}
                placeholder={t('admin.patron_tier_placeholder')}
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 outline-none disabled:bg-gray-50 disabled:opacity-60"
              />
              {patronDataReady && patronMap[editUser.id]?.is_active && !patronMap[editUser.id]?.show_badge && (
                <p className="text-[11px] text-gray-500">
                  Участник скрыл публичный бейдж (анонимная садака).
                </p>
              )}
              <button
                type="button"
                disabled={!patronDataReady || savingPatron}
                onClick={() => savePatronStatus(editUser.id)}
                className="w-full py-2.5 bg-amber-600 text-white rounded-xl text-sm font-semibold hover:bg-amber-700 disabled:opacity-60"
              >
                {!patronDataReady ? 'Загрузка статуса…' : savingPatron ? 'Сохранение...' : t('admin.save')}
              </button>
            </div>
            <div className="mt-5 pt-4 border-t border-gray-100 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-gray-800">{t('admin.verified_org_section')}</span>
                <label className={`inline-flex items-center gap-2 text-xs text-gray-600 ${verifiedDataReady ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}>
                  <input
                    type="checkbox"
                    disabled={!verifiedDataReady || savingOrgVerified}
                    checked={editOrgVerified}
                    onChange={(e) => setEditOrgVerified(e.target.checked)}
                    className="w-4 h-4 accent-sky-600"
                  />
                  <span>{t('admin.verified_org_label')}</span>
                </label>
              </div>
              {!verifiedDataReady && (
                <p className="text-xs text-gray-500">Загрузка статуса…</p>
              )}
              <Textarea
                rows={2}
                maxLength={300}
                disabled={!verifiedDataReady || savingOrgVerified}
                value={editOrgNote}
                onChange={(e) => setEditOrgNote(e.target.value)}
                placeholder={t('admin.verified_org_note_placeholder')}
                className="resize-none text-sm"
              />
              <button
                type="button"
                disabled={!verifiedDataReady || savingOrgVerified}
                onClick={() => saveVerifiedOrganizer(editUser.id)}
                className="w-full py-2.5 bg-sky-600 text-white rounded-xl text-sm font-semibold hover:bg-sky-700 disabled:opacity-60"
              >
                {!verifiedDataReady ? 'Загрузка статуса…' : savingOrgVerified ? 'Сохранение...' : t('admin.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Ritual Modal */}
      {editRitual && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center modal-overlay" onClick={() => { setEditRitual(null); setEditingRitualIsNew(false); }}>
          <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl p-6 animate-slide-up max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-800">{editingRitualIsNew ? t('admin.new_ritual') : t('admin.edit_ritual')}</h2>
              <button onClick={() => { setEditRitual(null); setEditingRitualIsNew(false); }}><X className="w-6 h-6 text-gray-400" /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.ritual_id_label')}</label>
                <input
                  type="text"
                  value={editRitual.id || ''}
                  readOnly={!editingRitualIsNew}
                  placeholder="beshik-toy"
                  onChange={e => setEditRitual({ ...editRitual, id: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })}
                  className={`w-full border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono text-sm ${
                    editingRitualIsNew ? 'bg-gray-50' : 'bg-gray-100 text-gray-500 cursor-not-allowed'
                  }`}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Название (RU)</label>
                <input type="text" value={editRitual.title || ''} onChange={e => setEditRitual({...editRitual, title: e.target.value})}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Название (CRH)</label>
                <input type="text" value={editRitual.title_crh || ''} onChange={e => setEditRitual({...editRitual, title_crh: e.target.value})}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Подзаголовок (RU)</label>
                <input type="text" value={editRitual.subtitle || ''} onChange={e => setEditRitual({...editRitual, subtitle: e.target.value})}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Подзаголовок (CRH)</label>
                <input type="text" value={editRitual.subtitle_crh || ''} onChange={e => setEditRitual({...editRitual, subtitle_crh: e.target.value})}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">{t('admin.ritual_icon_label')}</label>
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-center flex-shrink-0">
                      <RitualIcon iconName={editRitual.icon} className="w-5 h-5" />
                    </div>
                    <select
                      value={editRitual.icon || 'book'}
                      onChange={e => setEditRitual({ ...editRitual, icon: e.target.value })}
                      className="flex-1 min-w-0 bg-gray-50 border border-gray-200 rounded-xl px-2 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {RITUAL_ICON_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Порядок сортировки</label>
                  <input type="number" min={0} value={editRitual.sort_order ?? 0} onChange={e => setEditRitual({...editRitual, sort_order: safeParseInt(e.target.value, 0)})}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => { setEditRitual(null); setEditingRitualIsNew(false); }} className="flex-1 py-3 border border-gray-200 rounded-xl text-gray-600">{t('admin.cancel')}</button>
                <button onClick={saveRitual} className="flex-1 bg-emerald-500 text-white rounded-xl py-3 font-semibold hover:bg-emerald-600 flex items-center justify-center gap-2">
                  <Save className="w-5 h-5" /> {t('admin.save')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Step Modal */}
      {editStep && (
        <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center modal-overlay" onClick={() => setEditStep(null)}>
          <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl p-6 animate-slide-up max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-gray-800">{editStep.id ? t('admin.edit_step') : t('admin.new_step')}</h2>
              <button onClick={() => setEditStep(null)}><X className="w-6 h-6 text-gray-400" /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Заголовок (RU)</label>
                <input type="text" value={editStep.title || ''} onChange={e => setEditStep({...editStep, title: e.target.value})}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Заголовок (CRH)</label>
                <input type="text" value={editStep.title_crh || ''} onChange={e => setEditStep({...editStep, title_crh: e.target.value})}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Описание (RU)</label>
                <textarea value={editStep.description || ''} onChange={e => setEditStep({...editStep, description: e.target.value})} rows={3}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Описание (CRH)</label>
                <textarea value={editStep.description_crh || ''} onChange={e => setEditStep({...editStep, description_crh: e.target.value})} rows={3}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Порядок (step_order)</label>
                <input type="number" min={1} value={editStep.step_order ?? 1} onChange={e => setEditStep({...editStep, step_order: safeParseInt(e.target.value, 1)})}
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </div>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setEditStep(null)} className="flex-1 py-3 border border-gray-200 rounded-xl text-gray-600">{t('admin.cancel')}</button>
                <button onClick={saveStep} className="flex-1 bg-emerald-500 text-white rounded-xl py-3 font-semibold hover:bg-emerald-600 flex items-center justify-center gap-2">
                  <Save className="w-5 h-5" /> {t('admin.save')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Verify Fundraiser Dialog */}
      <Dialog open={Boolean(verifyFundTarget)} onOpenChange={(open) => !open && setVerifyFundTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('admin.verify_fund_title')}</DialogTitle>
          </DialogHeader>
          {verifyFundTarget && (
            <div className="space-y-4 py-1">
              <p className="text-sm font-medium text-gray-800">{verifyFundTarget.title}</p>
              <label className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifyFundTarget.verified}
                  onChange={(e) =>
                    setVerifyFundTarget((prev) =>
                      prev ? { ...prev, verified: e.target.checked } : prev
                    )
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
                <span>{t('admin.verify_fund_label')}</span>
              </label>
              <Textarea
                rows={3}
                maxLength={300}
                value={verifyFundTarget.note}
                onChange={(e) =>
                  setVerifyFundTarget((prev) =>
                    prev ? { ...prev, note: e.target.value } : prev
                  )
                }
                placeholder={t('admin.verify_fund_note_placeholder')}
                className="resize-none text-sm"
              />
              <p className="text-xs text-gray-500">{t('admin.verify_fund_reset_hint')}</p>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setVerifyFundTarget(null)}>
              {t('admin.cancel')}
            </Button>
            <Button type="button" disabled={savingFundVerify} onClick={saveFundVerification}>
              {savingFundVerify ? '...' : t('admin.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
