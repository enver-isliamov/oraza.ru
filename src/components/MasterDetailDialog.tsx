import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Camera,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  X,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../hooks/useAuth'
import { MASTER_CATEGORIES } from '../hooks/useMasters'
import {
  MAX_MASTER_PORTFOLIO_PHOTOS,
  deleteMasterPortfolioPhoto,
  deleteMasterReview,
  submitMasterReview,
  uploadMasterPortfolioPhoto,
  useMasterPhotos,
  useMasterReviews,
} from '../hooks/useMasterExtras'
import {
  ALLOWED_PORTFOLIO_MIME_TYPES,
  isSafePortfolioImageUrl,
  validatePortfolioFileMeta,
} from '../lib/imageCompress'
import { formatShortDate } from '../lib/dateLocales'
import { reachGoal } from '../lib/analytics'
import type { CommunityMasterRow, MasterPortfolioPhotoRow, MasterReviewRow } from '../lib/supabase'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { Label } from './ui/label'

interface MasterDetailDialogProps {
  master: CommunityMasterRow | null
  initialTab?: 'portfolio' | 'reviews'
  onClose: () => void
}

export default function MasterDetailDialog({
  master,
  initialTab = 'portfolio',
  onClose,
}: MasterDetailDialogProps) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [tab, setTab] = useState<'portfolio' | 'reviews'>(initialTab)
  const [caption, setCaption] = useState('')
  const [uploading, setUploading] = useState(false)
  const [deletingPhotoId, setDeletingPhotoId] = useState<string | null>(null)
  const [lightboxPhoto, setLightboxPhoto] = useState<MasterPortfolioPhotoRow | null>(null)

  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [savingReview, setSavingReview] = useState(false)
  const [deletingReview, setDeletingReview] = useState(false)

  const masterId = master?.id ?? null
  const { photos, loading: photosLoading } = useMasterPhotos(masterId)
  const { reviews, loading: reviewsLoading } = useMasterReviews(masterId)

  useEffect(() => {
    setTab(initialTab)
    setLightboxPhoto(null)
    setCaption('')
  }, [masterId, initialTab])

  const myReview = user ? reviews.find((r) => r.author_id === user.id) ?? null : null
  const approvedReviews = reviews.filter((r) => r.status === 'approved')

  useEffect(() => {
    if (myReview) {
      setRating(myReview.rating)
      setComment(myReview.comment)
    } else {
      setRating(5)
      setComment('')
    }
  }, [myReview?.id, myReview?.rating, myReview?.comment, masterId])

  if (!master) return null

  const isStaff = profile?.role === 'admin' || profile?.role === 'moderator'
  const isOwner = Boolean(user && master.author_id && user.id === master.author_id)
  const canManagePhotos = Boolean(user && (isOwner || isStaff))
  const safePhotos = photos.filter((p) => isSafePortfolioImageUrl(p.image_url))

  const getCategoryLabel = (cat: string) => {
    const found = MASTER_CATEGORIES.find((c) => c.id === cat)
    return found ? t(found.labelKey) : cat
  }

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !user) return

    const metaCheck = validatePortfolioFileMeta(file.type, file.size)
    if (!metaCheck.ok) {
      toast.error(
        metaCheck.code === 'INVALID_MIME'
          ? t('masters.portfolio_invalid_type')
          : t('masters.portfolio_too_large')
      )
      return
    }
    if (photos.length >= MAX_MASTER_PORTFOLIO_PHOTOS) {
      toast.error(t('masters.portfolio_limit_reached'))
      return
    }

    setUploading(true)
    const { error } = await uploadMasterPortfolioPhoto({
      masterId: master.id,
      authorId: user.id,
      masterOwnerId: master.author_id,
      file,
      caption,
      existingCount: photos.length,
    })
    setUploading(false)

    if (error) {
      if (error.message === 'INVALID_MIME') toast.error(t('masters.portfolio_invalid_type'))
      else if (error.message === 'FILE_TOO_LARGE') toast.error(t('masters.portfolio_too_large'))
      else if (error.message === 'LIMIT_REACHED') toast.error(t('masters.portfolio_limit_reached'))
      else toast.error(t('masters.portfolio_upload_error'))
      return
    }

    reachGoal('master_photo_uploaded', { category: master.category })
    setCaption('')
    toast.success(t('masters.portfolio_upload_success'))
  }

  const handleDeletePhoto = async (photo: MasterPortfolioPhotoRow) => {
    if (!window.confirm(t('masters.portfolio_delete_confirm'))) return
    setDeletingPhotoId(photo.id)
    const { error } = await deleteMasterPortfolioPhoto(photo, master.author_id)
    setDeletingPhotoId(null)
    if (error) {
      toast.error(error.message)
      return
    }
    if (lightboxPhoto?.id === photo.id) setLightboxPhoto(null)
    toast.success(t('masters.portfolio_deleted'))
  }

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    setSavingReview(true)
    const { error } = await submitMasterReview({
      masterId: master.id,
      authorId: user.id,
      masterAuthorId: master.author_id,
      rating,
      comment,
      existingReviewId: myReview?.id ?? null,
    })
    setSavingReview(false)

    if (error) {
      if (error.message === 'SELF_REVIEW') toast.error(t('masters.reviews_err_self'))
      else if (error.message === 'INVALID_RATING') toast.error(t('masters.reviews_err_rating'))
      else if (error.message === 'COMMENT_TOO_SHORT') toast.error(t('masters.reviews_err_short'))
      else if (error.message === 'COMMENT_TOO_LONG') toast.error(t('masters.reviews_err_long'))
      else toast.error(error.message)
      return
    }

    reachGoal('master_review_submitted', { category: master.category, rating })
    toast.success(t('masters.reviews_submit_success'))
  }

  const handleDeleteMyReview = async () => {
    if (!myReview) return
    if (!window.confirm(t('masters.reviews_delete_confirm'))) return
    setDeletingReview(true)
    const { error } = await deleteMasterReview(myReview.id, master.id)
    setDeletingReview(false)
    if (error) {
      toast.error(error.message)
      return
    }
    setRating(5)
    setComment('')
    toast.success(t('masters.reviews_deleted'))
  }

  const renderReviewStatusBadge = (status: MasterReviewRow['status']) => {
    if (status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
          <CheckCircle2 className="w-3 h-3" />
          {t('masters.status_approved')}
        </span>
      )
    }
    if (status === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded-full">
          <XCircle className="w-3 h-3" />
          {t('masters.status_rejected')}
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
        <Clock className="w-3 h-3" />
        {t('masters.status_pending')}
      </span>
    )
  }

  const ratingValue = Number(master.rating_avg ?? 0)
  const reviewsCount = Number(master.reviews_count ?? approvedReviews.length)

  return (
    <>
      <Dialog open={Boolean(master)} onOpenChange={(open) => { if (!open) onClose() }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader className="text-left space-y-1.5">
            <DialogTitle className="pr-6 leading-snug">{master.title}</DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gray-500">
              <span className="font-medium text-emerald-700">{getCategoryLabel(master.category)}</span>
              <span className="inline-flex items-center gap-0.5">
                <MapPin className="w-3.5 h-3.5 text-rose-500" />
                {master.city}
              </span>
              {reviewsCount > 0 && (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                  {ratingValue.toFixed(1)} ({reviewsCount})
                </span>
              )}
            </DialogDescription>
            {(master.is_verified || master.halal_verified) && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {master.is_verified && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                    <ShieldCheck className="w-3 h-3" />
                    {t('masters.badge_verified')}
                  </span>
                )}
                {master.halal_verified && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                    <Sparkles className="w-3 h-3" />
                    {t('masters.badge_halal')}
                  </span>
                )}
              </div>
            )}
          </DialogHeader>

          <div className="grid grid-cols-2 gap-1 p-1 bg-gray-100 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('portfolio')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'portfolio'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              {t('masters.tab_portfolio')} ({safePhotos.length}/{MAX_MASTER_PORTFOLIO_PHOTOS})
            </button>
            <button
              type="button"
              onClick={() => setTab('reviews')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'reviews'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              {t('masters.tab_reviews')} ({approvedReviews.length})
            </button>
          </div>

          {tab === 'portfolio' ? (
            <div className="space-y-3">
              {canManagePhotos && photos.length < MAX_MASTER_PORTFOLIO_PHOTOS && (
                <div className="bg-emerald-50/60 border border-emerald-200 border-dashed rounded-xl p-3 space-y-2.5">
                  <Input
                    value={caption}
                    maxLength={200}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder={t('masters.portfolio_caption_ph')}
                    className="bg-white text-xs h-9"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept={ALLOWED_PORTFOLIO_MIME_TYPES.join(',')}
                    className="hidden"
                    onChange={handleFileSelected}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="bg-emerald-600 hover:bg-emerald-700 text-xs"
                    >
                      {uploading ? (
                        <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5 mr-1" />
                      )}
                      {t('masters.portfolio_add_photo')}
                    </Button>
                    <span className="text-[11px] text-gray-500">
                      {photos.length}/{MAX_MASTER_PORTFOLIO_PHOTOS}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-500 leading-relaxed">
                    {t('masters.portfolio_compress_hint')}
                  </p>
                </div>
              )}

              {photosLoading ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[...Array(3)].map((_, idx) => (
                    <div key={idx} className="aspect-square rounded-xl bg-gray-100 animate-pulse" />
                  ))}
                </div>
              ) : safePhotos.length === 0 ? (
                <div className="bg-gray-50 border border-dashed border-gray-200 rounded-xl p-6 text-center text-xs text-gray-500">
                  {t('masters.portfolio_empty')}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {safePhotos.map((photo) => (
                    <div
                      key={photo.id}
                      className="group relative aspect-square rounded-xl overflow-hidden bg-gray-100 border border-gray-200"
                    >
                      <button
                        type="button"
                        onClick={() => setLightboxPhoto(photo)}
                        className="block w-full h-full"
                      >
                        <img
                          src={photo.image_url}
                          alt={photo.caption || master.title}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </button>
                      {photo.caption && (
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-1.5">
                          <p className="text-[10px] text-white line-clamp-1">{photo.caption}</p>
                        </div>
                      )}
                      {canManagePhotos && (
                        <button
                          type="button"
                          disabled={deletingPhotoId === photo.id}
                          onClick={() => handleDeletePhoto(photo)}
                          aria-label={t('common.delete')}
                          className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-black/60 text-white hover:bg-rose-600 transition-colors"
                        >
                          {deletingPhotoId === photo.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {master.status !== 'approved' ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-800">
                  {t('masters.reviews_pending_master')}
                </div>
              ) : !user ? (
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 flex items-center justify-between gap-3">
                  <p className="text-xs text-gray-600">{t('masters.reviews_login_prompt')}</p>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      onClose()
                      navigate('/login')
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-xs flex-shrink-0"
                  >
                    {t('masters.reviews_login_btn')}
                  </Button>
                </div>
              ) : isOwner ? (
                <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 text-xs text-sky-800">
                  {t('masters.reviews_self_ban')}
                </div>
              ) : (
                <form
                  onSubmit={handleReviewSubmit}
                  className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-gray-800">
                      {myReview ? t('masters.reviews_my_heading') : t('masters.reviews_rating_label')}
                    </span>
                    {myReview && renderReviewStatusBadge(myReview.status)}
                  </div>

                  {myReview?.moderator_note && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1.5">
                      {myReview.moderator_note}
                    </p>
                  )}

                  <div className="flex items-center gap-1" role="radiogroup" aria-label={t('masters.reviews_rating_label')}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        aria-label={t('masters.rating_star_aria', { n: star })}
                        aria-pressed={rating === star}
                        className="p-1 rounded-md hover:bg-amber-50 transition-colors"
                      >
                        <Star
                          className={`w-6 h-6 ${
                            star <= rating
                              ? 'fill-amber-400 text-amber-500'
                              : 'text-gray-300'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-semibold text-gray-700 ml-1.5">{rating}/5</span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <Label htmlFor="master-review-comment" className="text-xs">
                        {t('masters.reviews_comment_label')}
                      </Label>
                      <span className="text-[11px] text-gray-400">{comment.trim().length}/800</span>
                    </div>
                    <Textarea
                      id="master-review-comment"
                      rows={3}
                      maxLength={800}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      placeholder={t('masters.reviews_comment_ph')}
                      className="mt-1 bg-white text-xs"
                    />
                    {myReview && (
                      <p className="text-[11px] text-gray-500 mt-1">
                        {t('masters.reviews_edit_hint')}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="submit"
                      size="sm"
                      disabled={savingReview || deletingReview}
                      className="bg-emerald-600 hover:bg-emerald-700 text-xs"
                    >
                      {savingReview
                        ? t('common.saving')
                        : myReview
                        ? t('masters.reviews_update_btn')
                        : t('masters.reviews_submit_btn')}
                    </Button>
                    {myReview && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={savingReview || deletingReview}
                        onClick={handleDeleteMyReview}
                        className="text-rose-600 border-rose-200 hover:bg-rose-50 text-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5 mr-1" />
                        {t('common.delete')}
                      </Button>
                    )}
                  </div>
                </form>
              )}

              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-gray-700">
                  {t('masters.reviews_count_label', { count: approvedReviews.length })}
                </p>

                {reviewsLoading ? (
                  <div className="space-y-2">
                    {[...Array(2)].map((_, idx) => (
                      <div key={idx} className="h-20 rounded-xl bg-gray-100 animate-pulse" />
                    ))}
                  </div>
                ) : approvedReviews.length === 0 ? (
                  <div className="bg-gray-50 border border-dashed border-gray-200 rounded-xl p-5 text-center text-xs text-gray-500">
                    {t('masters.reviews_empty')}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {approvedReviews.map((review) => {
                      const authorName = review.author?.name || 'Участник'
                      const initial = authorName.trim().slice(0, 1).toUpperCase() || 'U'
                      return (
                        <div
                          key={review.id}
                          className="bg-white border border-gray-100 rounded-xl p-3 space-y-1.5 shadow-sm"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {review.author?.avatar_url && isSafePortfolioImageUrl(review.author.avatar_url) ? (
                                <img
                                  src={review.author.avatar_url}
                                  alt={authorName}
                                  className="w-7 h-7 rounded-full object-cover flex-shrink-0"
                                />
                              ) : (
                                <span className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center justify-center flex-shrink-0">
                                  {initial}
                                </span>
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-gray-900 truncate">{authorName}</p>
                                <p className="text-[10px] text-gray-400">
                                  {formatShortDate(review.created_at, i18n.language)}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-0.5 flex-shrink-0">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3.5 h-3.5 ${
                                    s <= review.rating
                                      ? 'fill-amber-400 text-amber-500'
                                      : 'text-gray-200'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          <p className="text-xs text-gray-700 leading-relaxed whitespace-pre-wrap">
                            {review.comment}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            aria-label={t('common.close')}
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="max-w-3xl max-h-[85vh] flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <img
              src={lightboxPhoto.image_url}
              alt={lightboxPhoto.caption || master.title}
              className="max-w-full max-h-[75vh] object-contain rounded-xl"
            />
            {lightboxPhoto.caption && (
              <p className="text-sm text-white/90 text-center max-w-lg">{lightboxPhoto.caption}</p>
            )}
          </div>
        </div>
      )}
    </>
  )
}
