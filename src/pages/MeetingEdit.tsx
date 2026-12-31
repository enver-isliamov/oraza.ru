import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronLeft, Save, Trash2, MapPin } from 'lucide-react'
import { mutate } from 'swr'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useVillageCounts } from '../hooks/useVillageCounts'
import { cleanupFundReportFiles } from '../hooks/useFundPhotoReports'
import { isValidOptionalPaymentUrl, normalizePaymentUrl } from '../lib/urlValidation'
import { formatVillageDisplayName, getVillageById } from '../data/villages'
import VillagePickerDialog from '../components/VillagePickerDialog'
import { toast } from 'sonner'

export default function MeetingEdit() {
  const { t, i18n } = useTranslation()
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user, profile, loading: authLoading } = useAuth()
  const { countsMap: villageCounts } = useVillageCounts()
  const [loading, setLoading] = useState(true)
  const [authorized, setAuthorized] = useState(false)
  const [saving, setSaving] = useState(false)
  const [showVillagePicker, setShowVillagePicker] = useState(false)
  const [originalCloudtipsUrl, setOriginalCloudtipsUrl] = useState('')
  const [wasFundVerified, setWasFundVerified] = useState(false)

  const [form, setForm] = useState({
    village: '',
    village_crh: '',
    village_id: null as string | null,
    organizer: '',
    organizer_phone: '',
    organizer_email: '',
    location: '',
    meeting_date: '',
    meeting_time: '',
    description: '',
    fund_purpose: '',
    fund_goal: '',
    fund_current: '',
    fund_cloudtips_url: '',
    fund_instructions: '',
    status: 'upcoming',
  })

  useEffect(() => {
    if (authLoading || !id || !user) return
    let cancelled = false
    setLoading(true)
    setAuthorized(false)
    supabase.from('meetings').select('*').eq('id', id).single().then(({ data, error }) => {
      if (cancelled) return
      if (error || !data) {
        toast.error(t('meetings.not_found'))
        navigate('/village-meetings', { replace: true })
        return
      }
      const isOwner = data.author_id === user.id
      const isStaff = profile?.role === 'admin' || profile?.role === 'moderator'
      if (!isOwner && !isStaff) {
        toast.error(t('meetings.no_permission'))
        navigate(`/meetings/${id}`, { replace: true })
        return
      }
      setOriginalCloudtipsUrl((data.fund_cloudtips_url ?? '').trim())
      setWasFundVerified(Boolean(data.fund_verified))
      setForm({
        village: data.village ?? '',
        village_crh: data.village_crh ?? data.village ?? '',
        village_id: data.village_id ?? null,
        organizer: data.organizer ?? '',
        organizer_phone: data.organizer_phone ?? '',
        organizer_email: data.organizer_email ?? '',
        location: data.location ?? '',
        meeting_date: data.meeting_date ?? '',
        meeting_time: data.meeting_time ? String(data.meeting_time).slice(0, 5) : '',
        description: data.description ?? '',
        fund_purpose: data.fund_purpose ?? '',
        fund_goal: data.fund_goal ? String(data.fund_goal) : '',
        fund_current: data.fund_current ? String(data.fund_current) : '',
        fund_cloudtips_url: data.fund_cloudtips_url ?? '',
        fund_instructions: data.fund_instructions ?? '',
        status: data.status ?? 'upcoming',
      })
      setAuthorized(true)
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [id, user?.id, profile?.role, authLoading, navigate, t])

  const handleSave = async () => {
    if (!id || !form.village || !form.meeting_date) return
    if (!isValidOptionalPaymentUrl(form.fund_cloudtips_url)) {
      toast.error(t('meetings.invalid_cloudtips_url'))
      return
    }
    const parsedGoal = form.fund_goal.trim() === '' ? null : Number(form.fund_goal)
    const parsedCurrent = form.fund_current.trim() === '' ? 0 : Number(form.fund_current)
    if (
      (parsedGoal !== null && (!Number.isFinite(parsedGoal) || parsedGoal < 0)) ||
      !Number.isFinite(parsedCurrent) ||
      parsedCurrent < 0
    ) {
      toast.error(t('meetings.save_error'))
      return
    }
    setSaving(true)
    const { data: updatedRows, error } = await supabase.from('meetings').update({
      village: form.village,
      village_crh: form.village_crh || form.village,
      village_id: form.village_id,
      organizer: form.organizer || t('meetings.organizer_default'),
      organizer_phone: form.organizer_phone.trim() || null,
      organizer_email: form.organizer_email.trim() || null,
      location: form.location.trim() || null,
      meeting_date: form.meeting_date,
      meeting_time: form.meeting_time || null,
      description: form.description.trim() || null,
      fund_purpose: form.fund_purpose.trim() || null,
      fund_goal: parsedGoal,
      fund_current: parsedCurrent,
      fund_cloudtips_url: normalizePaymentUrl(form.fund_cloudtips_url) || null,
      fund_instructions: form.fund_instructions.trim() || null,
      status: form.status,
    }).eq('id', id).select('id')
    setSaving(false)
    if (!error && updatedRows && updatedRows.length > 0) {
      await Promise.all([mutate('meetings'), mutate(`meeting_${id}`)])
      toast.success(t('meetings.saved'))
      setTimeout(() => navigate(`/meetings/${id}`), 800)
    } else if (!error) {
      toast.error(t('meetings.no_permission'))
    } else {
      toast.error(t('meetings.save_error'))
    }
  }

  const handleDelete = async () => {
    if (!confirm(t('meetings.delete_confirm'))) return
    await cleanupFundReportFiles('meeting', id!)
    const { error } = await supabase.from('meetings').delete().eq('id', id!)
    if (error) {
      toast.error(t('meetings.delete_error'))
      return
    }
    await Promise.all([mutate('meetings'), mutate(`meeting_${id}`, undefined, false)])
    navigate('/village-meetings')
  }

  if (loading || authLoading || !authorized) return (
    <div className="min-h-screen bg-gray-50 p-4">
      <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="h-14 bg-white rounded-xl animate-pulse border border-gray-100" />)}</div>
    </div>
  )

  const fields: [Exclude<keyof typeof form, 'village' | 'village_crh' | 'village_id' | 'description' | 'fund_instructions' | 'status'>, string, string, string][] = [
    ['organizer',          t('meetings.organizer_label'),      t('meetings.organizer_default'),     'text'],
    ['organizer_phone',    t('meetings.phone_label'),          '+7 (978) 000-00-00',                'tel'],
    ['organizer_email',    t('meetings.organizer_email_label'), 'email@example.com',                'email'],
    ['location',           t('meetings.location_label'),       t('meetings.location_placeholder'),  'text'],
    ['meeting_date',       t('meetings.date_label'),           '',                                  'date'],
    ['meeting_time',       t('meetings.time_label'),           '12:00',                             'time'],
    ['fund_purpose',       t('meetings.fund_purpose_label'),   t('meetings.fund_purpose_placeholder'), 'text'],
    ['fund_goal',          t('meetings.fund_goal_label'),      '500000',                            'number'],
    ['fund_current',       t('meetings.fund_current_label'),   '0',                                 'number'],
    ['fund_cloudtips_url', t('meetings.fund_cloudtips_label'), 'https://pay.cloudtips.ru/p/...',    'url'],
  ]

  const isStaff = profile?.role === 'admin' || profile?.role === 'moderator'
  const showResetWarning =
    !isStaff &&
    wasFundVerified &&
    form.fund_cloudtips_url.trim() !== originalCloudtipsUrl

  const linkedVillage = getVillageById(form.village_id)
  const villageButtonText = linkedVillage
    ? formatVillageDisplayName(linkedVillage, i18n.language)
    : (form.village || t('meetings.pick_village_button'))

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      <div className="bg-white px-4 py-4 border-b border-gray-200">
        <button onClick={() => navigate(`/meetings/${id}`)} className="flex items-center gap-2 text-gray-600 mb-2">
          <ChevronLeft className="w-5 h-5" /><span>{t('common.back')}</span>
        </button>
        <h1 className="text-xl font-bold text-gray-800">{t('meetings.edit_meeting_title')}</h1>
      </div>

      <div className="p-4 pb-24 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('meetings.village_label')}</label>
          <button
            type="button"
            onClick={() => setShowVillagePicker(true)}
            className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-left flex items-center justify-between gap-2 hover:bg-gray-50"
          >
            <span className={form.village ? 'text-gray-900 font-medium truncate' : 'text-gray-400'}>
              {villageButtonText}
            </span>
            <MapPin className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          </button>
        </div>

        {fields.map(([f, label, placeholder, type]) => (
          <div key={f}>
            <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
            <input
              type={type}
              value={form[f]}
              placeholder={placeholder}
              onChange={(e) => setForm((prev) => ({ ...prev, [f]: e.target.value }))}
              className={`w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent ${f === 'organizer_phone' || f === 'organizer_email' ? 'ym-disable-keys' : ''}`}
            />
            {f === 'fund_cloudtips_url' && showResetWarning && (
              <p className="mt-1.5 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                {t('meetings.url_reset_warning')}
              </p>
            )}
          </div>
        ))}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('meetings.fund_instructions_label')}</label>
          <textarea
            value={form.fund_instructions}
            rows={3}
            onChange={(e) => setForm((prev) => ({ ...prev, fund_instructions: e.target.value }))}
            placeholder={t('meetings.fund_instructions_placeholder')}
            className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent resize-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('meetings.description_label')}</label>
          <textarea
            value={form.description}
            rows={4}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent resize-none"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">{t('meetings.status_label')}</label>
          <select
            value={form.status}
            onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value }))}
            className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-transparent bg-white"
          >
            <option value="upcoming">{t('meetings.status_upcoming')}</option>
            <option value="completed">{t('meetings.status_completed')}</option>
            <option value="cancelled">{t('meetings.status_cancelled')}</option>
          </select>
        </div>

        <button
          onClick={handleSave}
          disabled={!form.village || !form.meeting_date || saving}
          className="w-full bg-emerald-500 text-white font-semibold py-4 rounded-xl hover:bg-emerald-600 transition-colors disabled:bg-gray-300 flex items-center justify-center gap-2"
        >
          <Save className="w-5 h-5" />
          {saving ? t('meetings.saving') : t('meetings.save_changes')}
        </button>

        {profile?.role === 'admin' && (
          <button
            onClick={handleDelete}
            className="w-full bg-rose-50 text-rose-600 font-medium py-4 rounded-xl hover:bg-rose-100 transition-colors flex items-center justify-center gap-2 border border-rose-200"
          >
            <Trash2 className="w-5 h-5" />{t('meetings.delete_meeting')}
          </button>
        )}
      </div>

      <VillagePickerDialog
        open={showVillagePicker}
        onOpenChange={setShowVillagePicker}
        selectedVillageId={form.village_id}
        villageCounts={villageCounts}
        onSelect={(selection) =>
          setForm((prev) => ({
            ...prev,
            village: selection.villageRu,
            village_crh: selection.villageCrh,
            village_id: selection.villageId,
          }))
        }
      />
    </div>
  )
}
