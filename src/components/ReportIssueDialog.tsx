import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Flag, Mail, Send } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { reachGoal } from '../lib/analytics'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog'

interface ReportIssueDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  targetType: 'village_data' | 'prayer_time'
  targetId: string
  targetLabel: string
}

export default function ReportIssueDialog({
  open,
  onOpenChange,
  targetType,
  targetId,
  targetLabel,
}: ReportIssueDialogProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const mailtoSubject = encodeURIComponent(
    `${targetType === 'village_data' ? 'ORAZA: Неточность в селе' : 'ORAZA: Неточность во времени намаза'} — ${targetLabel}`
  )
  const mailtoBody = encodeURIComponent(`Объект: ${targetLabel} (${targetId})\n\nОписание:\n${reason.trim()}`)
  const mailtoHref = `mailto:support@oraza.ru?subject=${mailtoSubject}&body=${mailtoBody}`

  const handleSubmit = async () => {
    if (!user || submitting) return
    const clean = reason.trim()
    if (clean.length < 5) {
      toast.error(t('report_issue.validation_short'))
      return
    }
    setSubmitting(true)
    try {
      const { error } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_type: targetType,
        target_id: targetId.slice(0, 120),
        reason: targetType === 'village_data' ? 'Неточность в данных села' : 'Неточность во времени намаза',
        description: `${targetLabel}: ${clean}`.slice(0, 600),
      })
      if (error) {
        toast.error(error.message || t('common.error'))
        return
      }
      reachGoal('inaccuracy_reported', { target_type: targetType })
      toast.success(t('report_issue.success'))
      setReason('')
      onOpenChange(false)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2 text-base">
            <Flag className="w-4 h-4 text-amber-600" />
            <span>{t('report_issue.title')}</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            {targetLabel}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <p className="text-xs text-gray-600 leading-relaxed">
            {targetType === 'village_data'
              ? t('report_issue.hint_village')
              : t('report_issue.hint_prayer')}
          </p>

          <Textarea
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              targetType === 'village_data'
                ? t('report_issue.placeholder_village')
                : t('report_issue.placeholder_prayer')
            }
            className="text-sm resize-none"
          />

          {!user && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 space-y-2">
              <p>{t('report_issue.guest_hint')}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    onOpenChange(false)
                    navigate('/login')
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-xs h-8"
                >
                  {t('report_issue.login_btn')}
                </Button>
                <a
                  href={mailtoHref}
                  className="inline-flex items-center gap-1.5 px-3 h-8 rounded-md border border-amber-300 bg-white text-amber-900 text-xs font-medium hover:bg-amber-100 transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>support@oraza.ru</span>
                </a>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          {user && (
            <Button
              type="button"
              size="sm"
              disabled={submitting}
              onClick={handleSubmit}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <Send className="w-3.5 h-3.5 mr-1" />
              {submitting ? t('common.loading') : t('report_issue.send_btn')}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
