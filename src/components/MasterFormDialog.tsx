import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import { MASTER_CATEGORIES, submitMaster, updateMaster } from '../hooks/useMasters'
import { reachGoal } from '../lib/analytics'
import { rituals as allRituals } from '../store/data/rituals'
import { pickLocalizedText } from '../lib/crhTranslit'
import type { CommunityMasterRow, MasterCategory } from '../lib/supabase'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { Label } from './ui/label'

interface MasterFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  userId: string
  editingMaster?: CommunityMasterRow | null
  onSuccess?: (master: CommunityMasterRow) => void
}

const EMPTY_FORM = {
  title: '',
  category: 'catering' as MasterCategory,
  city: '',
  village_id: null as string | null,
  description: '',
  price_hint: '',
  contact_phone: '',
  telegram_handle: '',
  website_url: '',
  ritual_tags: [] as string[],
}

export default function MasterFormDialog({
  open,
  onOpenChange,
  userId,
  editingMaster = null,
  onSuccess,
}: MasterFormDialogProps) {
  const { t, i18n } = useTranslation()
  const [form, setForm] = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)

  const isEditing = Boolean(editingMaster)

  useEffect(() => {
    if (!open) return
    if (editingMaster) {
      setForm({
        title: editingMaster.title || '',
        category: editingMaster.category || 'catering',
        city: editingMaster.city || '',
        village_id: editingMaster.village_id ?? null,
        description: editingMaster.description || '',
        price_hint: editingMaster.price_hint || '',
        contact_phone: editingMaster.contact_phone || '',
        telegram_handle: editingMaster.telegram_handle || '',
        website_url: editingMaster.website_url || '',
        ritual_tags: Array.isArray(editingMaster.ritual_tags) ? editingMaster.ritual_tags : [],
      })
    } else {
      setForm(EMPTY_FORM)
    }
  }, [open, editingMaster])

  const toggleRitualTag = (ritualId: string) => {
    setForm((prev) => ({
      ...prev,
      ritual_tags: prev.ritual_tags.includes(ritualId)
        ? prev.ritual_tags.filter((x) => x !== ritualId)
        : [...prev.ritual_tags, ritualId],
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (form.title.trim().length < 2 || form.city.trim().length < 2 || form.description.trim().length < 10) {
      toast.error(t('masters.form_validation_error'))
      return
    }
    if (!form.contact_phone.trim() && !form.telegram_handle.trim() && !form.website_url.trim()) {
      toast.error(t('masters.form_contact_required'))
      return
    }

    setSubmitting(true)
    const result = editingMaster
      ? await updateMaster(editingMaster.id, form, editingMaster.author_id ?? userId)
      : await submitMaster(form, userId)
    setSubmitting(false)

    if (result.error) {
      if (result.error.message === 'INVALID_WEBSITE') toast.error(t('masters.invalid_website'))
      else if (result.error.message === 'INVALID_TELEGRAM') toast.error(t('masters.invalid_telegram'))
      else toast.error(result.error.message)
      return
    }

    if (isEditing) {
      reachGoal('master_updated', { category: form.category })
      toast.success(t('masters.edit_success'))
    } else {
      reachGoal('master_submitted', { category: form.category })
      toast.success(t('masters.submit_success'))
    }

    if (result.data && onSuccess) {
      onSuccess(result.data)
    }
    onOpenChange(false)
    setForm(EMPTY_FORM)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? t('masters.edit_modal_title') : t('masters.modal_title')}</DialogTitle>
          <DialogDescription>
            {isEditing ? t('masters.edit_modal_desc') : t('masters.modal_desc')}
          </DialogDescription>
        </DialogHeader>

        {isEditing && editingMaster && editingMaster.status !== 'pending' && (
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-3 text-xs leading-relaxed">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{t('masters.edit_remoderation_notice')}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <Label htmlFor="master-title">{t('masters.field_title')}</Label>
            <Input
              id="master-title"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder={t('masters.field_title_ph')}
              className="mt-1"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="master-cat">{t('masters.field_category')}</Label>
              <select
                id="master-cat"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as MasterCategory })}
                className="mt-1 w-full h-10 px-3 rounded-md border border-input bg-background text-sm"
              >
                {MASTER_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {t(c.labelKey)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="master-city">{t('masters.field_city')}</Label>
              <Input
                id="master-city"
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                placeholder={t('masters.field_city_ph')}
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="master-desc">{t('masters.field_desc')}</Label>
            <Textarea
              id="master-desc"
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder={t('masters.field_desc_ph')}
              className="mt-1"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="master-price">{t('masters.field_price')}</Label>
              <Input
                id="master-price"
                value={form.price_hint}
                onChange={(e) => setForm({ ...form, price_hint: e.target.value })}
                placeholder={t('masters.field_price_ph')}
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="master-phone">{t('masters.field_phone')}</Label>
              <Input
                id="master-phone"
                type="tel"
                value={form.contact_phone}
                onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
                placeholder="+7 (978) 000-00-00"
                className="mt-1 ym-disable-keys"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="master-tg">Telegram</Label>
              <Input
                id="master-tg"
                value={form.telegram_handle}
                onChange={(e) => setForm({ ...form, telegram_handle: e.target.value })}
                placeholder="@username"
                className="mt-1"
              />
            </div>
            <div>
              <Label htmlFor="master-web">{t('masters.field_website')}</Label>
              <Input
                id="master-web"
                type="url"
                value={form.website_url}
                onChange={(e) => setForm({ ...form, website_url: e.target.value })}
                placeholder="https://..."
                className="mt-1"
              />
            </div>
          </div>

          <div>
            <Label>{t('masters.field_rituals')}</Label>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {allRituals.map((r) => {
                const selected = form.ritual_tags.includes(r.id)
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleRitualTag(r.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                      selected
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {pickLocalizedText(r.title, r.titleCrh, i18n.language)}
                  </button>
                )
              })}
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={submitting} className="bg-emerald-600 hover:bg-emerald-700">
              {submitting
                ? t('common.saving')
                : isEditing
                  ? t('masters.edit_submit_btn')
                  : t('masters.submit_btn')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
