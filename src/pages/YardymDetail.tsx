import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { format } from 'date-fns'
import {
  AlertCircle,
  Banknote,
  ChevronLeft,
  Droplets,
  Flag,
  HelpCircle,
  MapPin,
  MessageCircle,
  Phone,
  Share2,
} from 'lucide-react'
import useSWR, { mutate } from 'swr'
import { toast } from 'sonner'
import { HelpRequestRow, supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useHelpRequests } from '../hooks/useHelpRequests'
import { useSeoMeta } from '../hooks/useSeoMeta'
import { SITE_ORIGIN } from '../lib/seo'
import { getSafePaymentUrl } from '../lib/urlValidation'
import { reachGoal } from '../lib/analytics'
import CommentsThread from '../components/CommentsThread'
import { VerifiedFundBadge, VerifiedOrganizerBadge } from '../components/TrustBadges'
import FundPhotoReportsSection from '../components/FundPhotoReportsSection'
import { Skeleton } from '../components/ui/Skeleton'
import { Button } from '../components/ui/button'
import { Textarea } from '../components/ui/textarea'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog'

export default function YardymDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const { respond, closeRequest } = useHelpRequests()

  const { data: request, isLoading } = useSWR<HelpRequestRow | null>(
    id ? `yardym_detail_${id}` : null,
    async () => {
      if (!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
        return null
      }
      const { data, error } = await supabase
        .from('help_requests_with_count')
        .select('*')
        .eq('id', id)
        .maybeSingle()
      if (error) throw error
      return (data as HelpRequestRow | null) ?? null
    }
  )

  const yardymSeo = useMemo(() => {
    if (!request) return null
    const prefix = request.urgency === 'urgent' ? 'СРОЧНО: ' : ''
    return {
      title: `${prefix}${request.title} | Микро-Ярдым · ORAZA`,
      description: [request.location, request.description].filter(Boolean).join(' · ') || 'Взаимопомощь сообщества на ORAZA.',
      canonicalPath: `/yardym/${request.id}`,
      ogImage: `${SITE_ORIGIN}/api/og?type=yardym&id=${encodeURIComponent(request.id)}`,
      ogType: 'article' as const,
    }
  }, [request])
  useSeoMeta(yardymSeo)

  const [hasResponded, setHasResponded] = useState(false)
  const [showRespondDialog, setShowRespondDialog] = useState(false)
  const [showCloseDialog, setShowCloseDialog] = useState(false)
  const [reportTarget, setReportTarget] = useState<{
    type: 'help_request' | 'comment'
    id: string
  } | null>(null)
  const [reportReason, setReportReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!user || !id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      setHasResponded(false)
      return
    }
    let cancelled = false
    supabase
      .from('help_responses')
      .select('id')
      .eq('request_id', id)
      .eq('user_id', user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setHasResponded(Boolean(data))
      })
    return () => {
      cancelled = true
    }
  }, [user, id])

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'blood':
        return <Droplets className="w-5 h-5" />
      case 'money':
        return <Banknote className="w-5 h-5" />
      default:
        return <HelpCircle className="w-5 h-5" />
    }
  }

  const handleShare = async () => {
    if (!request) return
    const url = `${window.location.origin}/yardym/${request.id}`
    if (navigator.share) {
      try {
        await navigator.share({ title: request.title, text: request.description, url })
        return
      } catch {
        // User canceled share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.success(t('yardym.link_copied'))
    } catch {
      toast.error(t('common.error'))
    }
  }

  const handleConfirmRespond = async () => {
    if (!request || !user) return
    setSubmitting(true)
    const { error } = await respond(request.id, user.id)
    setSubmitting(false)
    setShowRespondDialog(false)
    if (!error) {
      setHasResponded(true)
      reachGoal('yardym_responded')
      mutate(`yardym_detail_${request.id}`)
      toast.success(t('yardym.responded'))
    } else {
      toast.error(error.message)
    }
  }

  const handleConfirmClose = async () => {
    if (!request) return
    setSubmitting(true)
    const { error } = await closeRequest(request.id)
    setSubmitting(false)
    setShowCloseDialog(false)
    if (!error) {
      mutate(`yardym_detail_${request.id}`)
      toast.success(t('common.success'))
    } else {
      toast.error(error.message || t('common.error'))
    }
  }

  const handleSendReport = async () => {
    if (!reportTarget || !user || !reportReason.trim()) return
    setSubmitting(true)
    const { error } = await supabase.from('reports').insert({
      reporter_id: user.id,
      target_type: reportTarget.type,
      target_id: reportTarget.id,
      reason: reportReason.trim(),
      status: 'pending',
    })
    setSubmitting(false)
    if (!error) {
      toast.success(t('yardym.report_success'))
      setReportTarget(null)
      setReportReason('')
    } else {
      toast.error(t('yardym.report_error'))
    }
  }

  if (isLoading) {
    return (
      <div className="p-4 space-y-4">
        <Skeleton className="h-8 w-36" />
        <Skeleton className="h-48 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    )
  }

  if (!request) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6 text-center">
        <div className="space-y-4 max-w-sm">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto">
            <HelpCircle className="w-8 h-8 text-gray-400" />
          </div>
          <h2 className="text-lg font-bold text-gray-800">{t('yardym.not_found')}</h2>
          <Button onClick={() => navigate('/micro-yardym')} className="w-full sm:w-auto">
            {t('yardym.back_to_list')}
          </Button>
        </div>
      </div>
    )
  }

  const isUrgent = request.urgency === 'urgent'
  const isAuthor = user?.id === request.author_id
  const isActive = request.status === 'active'
  const safePaymentUrl = getSafePaymentUrl(request.cloudtips_url)

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50 pb-24">
      <div className="bg-white px-4 py-3 border-b border-gray-200 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('/micro-yardym')}
          className="flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>{t('yardym.back_to_list')}</span>
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleShare}
            className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-emerald-600 transition-colors"
            title={t('yardym.share')}
            aria-label={t('yardym.share')}
          >
            <Share2 className="w-4 h-4" />
          </button>
          {user && (
            <button
              type="button"
              onClick={() => setReportTarget({ type: 'help_request', id: request.id })}
              className="p-2 rounded-lg text-gray-400 hover:bg-rose-50 hover:text-rose-500 transition-colors"
              aria-label={t('yardym.report_title')}
            >
              <Flag className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="p-4 space-y-4">
        <div
          className={`rounded-2xl p-5 border shadow-sm space-y-4 ${
            isUrgent ? 'bg-rose-50 border-rose-200' : 'bg-white border-gray-100'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 ${
                  isUrgent ? 'bg-rose-500 text-white' : 'bg-emerald-100 text-emerald-600'
                }`}
              >
                {isUrgent ? <AlertCircle className="w-5 h-5" /> : getTypeIcon(request.type)}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-0.5">
                  {isUrgent && (
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-rose-500 text-white">
                      {t('yardym.urgent_label')}
                    </span>
                  )}
                  {!isActive && (
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-gray-200 text-gray-700">
                      {request.status}
                    </span>
                  )}
                </div>
                <h1 className="text-lg font-bold text-gray-900 leading-snug">{request.title}</h1>
              </div>
            </div>
            <span className="text-xs text-gray-400 flex-shrink-0">
              {format(new Date(request.created_at), 'dd.MM.yyyy')}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-sm text-gray-600">
              <MapPin className="w-4 h-4 text-rose-400 flex-shrink-0" />
              <span>{request.location}</span>
            </div>
            <VerifiedOrganizerBadge verified={request.organizer_verified} />
          </div>

          <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
            {request.description}
          </p>

          {(request.fund_verified || safePaymentUrl) && (
            <VerifiedFundBadge
              variant="detail"
              verified={request.fund_verified}
              hasPaymentUrl={Boolean(safePaymentUrl)}
              verifiedAt={request.fund_verified_at}
              note={request.fund_verification_note}
            />
          )}

          <div className="space-y-2 pt-1">
            {request.contact_phone && (
              <a
                href={`tel:${request.contact_phone}`}
                className="flex items-center gap-2 text-sm font-medium text-emerald-700 hover:underline"
              >
                <Phone className="w-4 h-4" />
                <span>{request.contact_phone}</span>
              </a>
            )}
            {safePaymentUrl && (
              <a
                href={safePaymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:underline"
              >
                <Banknote className="w-4 h-4" />
                <span>{t('yardym.financial_help')}</span>
              </a>
            )}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-gray-200/70">
            <span className="text-xs text-gray-500">
              {t('yardym.responses_count', { count: request.responses_count ?? 0 })}
            </span>
          </div>

          {isActive && (
            <div className="pt-1">
              {isAuthor ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCloseDialog(true)}
                  className="w-full"
                >
                  {t('yardym.close')}
                </Button>
              ) : user ? (
                <Button
                  type="button"
                  onClick={() => !hasResponded && setShowRespondDialog(true)}
                  disabled={hasResponded}
                  className={`w-full ${
                    hasResponded
                      ? 'bg-gray-200 text-gray-500 hover:bg-gray-200'
                      : isUrgent
                        ? 'bg-rose-500 hover:bg-rose-600 text-white'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {hasResponded
                    ? t('yardym.responded')
                    : isUrgent
                      ? t('yardym.i_can_help')
                      : t('yardym.respond')}
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  {t('yardym.login_to_respond')}
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Photo reports & receipts */}
        {(request.type === 'money' || safePaymentUrl || isAuthor || profile?.role === 'admin' || profile?.role === 'moderator' || (request.photo_reports_count ?? 0) > 0) && (
          <FundPhotoReportsSection
            targetType="help_request"
            targetId={request.id}
            userId={user?.id}
            canUpload={Boolean(user && (isAuthor || profile?.role === 'admin' || profile?.role === 'moderator'))}
            isStaff={profile?.role === 'admin' || profile?.role === 'moderator'}
          />
        )}

        {/* Inline discussion thread */}
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-emerald-600" />
            <h2 className="font-semibold text-gray-800">{t('yardym.comments_title')}</h2>
          </div>
          <CommentsThread
            table="help_request_comments"
            foreignKey="request_id"
            targetId={request.id}
            targetTitle={request.title}
            targetAuthorId={request.author_id}
            notificationLink={`/yardym/${request.id}`}
            notificationType="help_response"
            i18nPrefix="yardym"
            scrollContainerClassName="max-h-[420px] overflow-y-auto"
            onReportComment={(commentId) => setReportTarget({ type: 'comment', id: commentId })}
          />
        </div>
      </div>

      {/* Respond Dialog */}
      <Dialog open={showRespondDialog} onOpenChange={setShowRespondDialog}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('yardym.respond_confirm_title')}</DialogTitle>
            <DialogDescription>{t('yardym.respond_confirm_desc')}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2 sm:justify-end">
            <Button variant="outline" onClick={() => setShowRespondDialog(false)} className="flex-1 sm:flex-none">
              {t('common.cancel')}
            </Button>
            <Button onClick={handleConfirmRespond} disabled={submitting} className="flex-1 sm:flex-none">
              {t('common.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Close Dialog */}
      <Dialog open={showCloseDialog} onOpenChange={setShowCloseDialog}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('yardym.close_confirm_title')}</DialogTitle>
            <DialogDescription>{t('yardym.close_confirm_desc')}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2 sm:justify-end">
            <Button variant="outline" onClick={() => setShowCloseDialog(false)} className="flex-1 sm:flex-none">
              {t('common.cancel')}
            </Button>
            <Button onClick={handleConfirmClose} disabled={submitting} className="flex-1 sm:flex-none">
              {t('yardym.close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Report Dialog */}
      <Dialog open={Boolean(reportTarget)} onOpenChange={(open) => !open && setReportTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('yardym.report_title')}</DialogTitle>
            <DialogDescription>{t('yardym.report_desc')}</DialogDescription>
          </DialogHeader>
          <Textarea
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            placeholder={t('yardym.report_placeholder')}
            rows={4}
            className="resize-none"
          />
          <Button
            variant="destructive"
            onClick={handleSendReport}
            disabled={submitting || !reportReason.trim()}
            className="w-full"
          >
            {submitting ? t('yardym.report_sending') : t('yardym.report_send')}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  )
}
