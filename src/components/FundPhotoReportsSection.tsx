import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Camera, Plus, Trash2, X, Loader2, Receipt } from 'lucide-react'
import { toast } from 'sonner'
import { FundPhotoReportRow } from '../lib/supabase'
import {
  ALLOWED_REPORT_MIME_TO_EXT,
  MAX_FUND_PHOTO_REPORTS,
  MAX_REPORT_FILE_SIZE_BYTES,
  isSafeReportImageUrl,
  useFundPhotoReports,
} from '../hooks/useFundPhotoReports'
import { formatLocalizedNumber, formatShortDate } from '../lib/dateLocales'
import { reachGoal } from '../lib/analytics'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from './ui/dialog'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { Label } from './ui/label'

interface FundPhotoReportsSectionProps {
  targetType: 'meeting' | 'help_request'
  targetId: string
  userId?: string | null
  canUpload: boolean
  isStaff: boolean
}

export default function FundPhotoReportsSection({
  targetType,
  targetId,
  userId,
  canUpload,
  isStaff,
}: FundPhotoReportsSectionProps) {
  const { t, i18n } = useTranslation()
  const { reports, loading, uploadPhotoReport, deletePhotoReport } = useFundPhotoReports(
    targetType,
    targetId
  )

  const [showAdd, setShowAdd] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const [amountInput, setAmountInput] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [lightboxReport, setLightboxReport] = useState<FundPhotoReportRow | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  const resetForm = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }
    setSelectedFile(null)
    setPreviewUrl(null)
    setCaption('')
    setAmountInput('')
  }

  const handleFileChange = (file: File | undefined) => {
    if (!file) return
    if (!ALLOWED_REPORT_MIME_TO_EXT[file.type]) {
      toast.error(t('reports.invalid_type'))
      return
    }
    if (file.size <= 0 || file.size > MAX_REPORT_FILE_SIZE_BYTES) {
      toast.error(t('reports.too_large'))
      return
    }
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }
    setSelectedFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  const handleUpload = async () => {
    if (!selectedFile || !userId) return
    let parsedAmount: number | null = null
    const trimmedAmount = amountInput.trim()
    if (trimmedAmount !== '') {
      const n = Number(trimmedAmount)
      if (!Number.isFinite(n) || n < 0 || n > 100000000) {
        toast.error(t('reports.invalid_amount'))
        return
      }
      parsedAmount = Math.round(n)
    }

    setSubmitting(true)
    const { error } = await uploadPhotoReport({
      file: selectedFile,
      caption,
      amountRub: parsedAmount,
      authorId: userId,
    })
    setSubmitting(false)

    if (error) {
      if (error.message === 'INVALID_MIME') toast.error(t('reports.invalid_type'))
      else if (error.message === 'FILE_TOO_LARGE') toast.error(t('reports.too_large'))
      else if (error.message === 'LIMIT_REACHED') toast.error(t('reports.limit_reached'))
      else toast.error(t('reports.upload_error'))
      return
    }

    reachGoal('fund_photo_report_uploaded', { target_type: targetType })
    toast.success(t('reports.upload_success'))
    resetForm()
    setShowAdd(false)
  }

  const handleDelete = async (report: FundPhotoReportRow) => {
    if (!confirm(t('reports.delete_confirm'))) return
    setDeletingId(report.id)
    const { error } = await deletePhotoReport(report)
    setDeletingId(null)
    if (error) {
      toast.error(t('reports.delete_error'))
      return
    }
    if (lightboxReport?.id === report.id) {
      setLightboxReport(null)
    }
    toast.success(t('reports.delete_success'))
  }

  const safeReports = reports.filter((r) => isSafeReportImageUrl(r.image_url))
  const totalAmount = safeReports.reduce((sum, r) => sum + (r.amount_rub ?? 0), 0)
  const canAddMore = canUpload && Boolean(userId) && reports.length < MAX_FUND_PHOTO_REPORTS

  if (!loading && safeReports.length === 0 && !canUpload) {
    return null
  }

  return (
    <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold text-gray-800 flex items-center gap-2">
            <Camera className="w-4 h-4 text-indigo-600 flex-shrink-0" />
            <span>{t('reports.title')}</span>
            <span className="text-xs font-normal text-gray-400">
              {reports.length}/{MAX_FUND_PHOTO_REPORTS}
            </span>
          </h3>
          {totalAmount > 0 && (
            <p className="text-xs text-emerald-700 font-medium mt-0.5 flex items-center gap-1">
              <Receipt className="w-3.5 h-3.5 flex-shrink-0" />
              {t('reports.total_spent', {
                amount: formatLocalizedNumber(totalAmount, i18n.language),
              })}
            </p>
          )}
        </div>
        {canAddMore && (
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold hover:bg-indigo-100 transition-colors flex-shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {t('reports.add')}
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {[...Array(2)].map((_, i) => (
            <div key={i} className="aspect-square rounded-xl bg-gray-100 animate-pulse" />
          ))}
        </div>
      ) : safeReports.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-200 p-4 text-center">
          <p className="text-xs text-gray-500">{t('reports.empty_hint')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {safeReports.map((report) => {
            const canDelete = isStaff || (Boolean(userId) && report.author_id === userId)
            return (
              <div
                key={report.id}
                className="group relative rounded-xl overflow-hidden border border-gray-100 bg-gray-50"
              >
                <button
                  type="button"
                  onClick={() => {
                    setLightboxReport(report)
                    reachGoal('fund_photo_report_viewed', { target_type: targetType })
                  }}
                  className="block w-full text-left"
                >
                  <div className="aspect-square bg-gray-100 overflow-hidden">
                    <img
                      src={report.image_url}
                      alt={report.caption || t('reports.photo_alt')}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      loading="lazy"
                    />
                  </div>
                  {(report.caption || report.amount_rub != null) && (
                    <div className="p-2 space-y-0.5 bg-white">
                      {report.amount_rub != null && (
                        <p className="text-[11px] font-bold text-emerald-700">
                          {formatLocalizedNumber(report.amount_rub, i18n.language)} ₽
                        </p>
                      )}
                      {report.caption && (
                        <p className="text-[11px] text-gray-600 line-clamp-2">{report.caption}</p>
                      )}
                    </div>
                  )}
                </button>
                {canDelete && (
                  <button
                    type="button"
                    disabled={deletingId === report.id}
                    onClick={() => handleDelete(report)}
                    aria-label={t('reports.delete')}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/55 text-white flex items-center justify-center hover:bg-rose-600 transition-colors disabled:opacity-50"
                  >
                    {deletingId === report.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* Upload Dialog */}
      <Dialog
        open={showAdd}
        onOpenChange={(open) => {
          if (!open) resetForm()
          setShowAdd(open)
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('reports.add_title')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div>
              {previewUrl ? (
                <div className="relative rounded-xl overflow-hidden border border-gray-200 max-h-56">
                  <img
                    src={previewUrl}
                    alt={t('reports.preview_alt')}
                    className="w-full h-56 object-contain bg-gray-50"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (previewUrl) URL.revokeObjectURL(previewUrl)
                      setSelectedFile(null)
                      setPreviewUrl(null)
                    }}
                    className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/60 text-white flex items-center justify-center"
                    aria-label={t('common.cancel')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-gray-200 rounded-xl p-6 cursor-pointer hover:bg-gray-50 transition-colors">
                  <Camera className="w-8 h-8 text-gray-400" />
                  <span className="text-sm font-medium text-gray-700">
                    {t('reports.pick_file')}
                  </span>
                  <span className="text-xs text-gray-400">{t('reports.file_hint')}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      e.target.value = ''
                      handleFileChange(f)
                    }}
                  />
                </label>
              )}
            </div>

            <div className="space-y-1">
              <Label>{t('reports.caption_label')}</Label>
              <Textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder={t('reports.caption_placeholder')}
                rows={2}
                maxLength={300}
                className="resize-none"
              />
            </div>

            <div className="space-y-1">
              <Label>{t('reports.amount_label')}</Label>
              <Input
                type="number"
                min={0}
                max={100000000}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder={t('reports.amount_placeholder')}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                resetForm()
                setShowAdd(false)
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              disabled={!selectedFile || submitting}
              onClick={handleUpload}
            >
              {submitting ? t('reports.uploading') : t('reports.upload')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lightbox Dialog */}
      <Dialog
        open={Boolean(lightboxReport)}
        onOpenChange={(open) => !open && setLightboxReport(null)}
      >
        <DialogContent className="sm:max-w-lg p-3 [&>button:last-child]:bg-black/50 [&>button:last-child]:text-white [&>button:last-child]:opacity-100 [&>button:last-child]:rounded-full [&>button:last-child]:p-1 [&>button:last-child]:hover:bg-black/75">
          <DialogTitle className="sr-only">
            {lightboxReport?.caption || t('reports.photo_alt')}
          </DialogTitle>
          {lightboxReport && (
            <div className="space-y-3">
              <div className="rounded-xl overflow-hidden bg-gray-950 flex items-center justify-center max-h-[65vh]">
                <img
                  src={lightboxReport.image_url}
                  alt={lightboxReport.caption || t('reports.photo_alt')}
                  className="max-h-[65vh] w-auto object-contain"
                />
              </div>
              <div className="px-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  {lightboxReport.amount_rub != null ? (
                    <span className="text-sm font-bold text-emerald-700">
                      {t('reports.spent_item', {
                        amount: formatLocalizedNumber(lightboxReport.amount_rub, i18n.language),
                      })}
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className="text-xs text-gray-400">
                    {formatShortDate(lightboxReport.created_at, i18n.language)}
                  </span>
                </div>
                {lightboxReport.caption && (
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">
                    {lightboxReport.caption}
                  </p>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
