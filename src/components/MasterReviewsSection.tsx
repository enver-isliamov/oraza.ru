import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CheckCircle2, Clock, Star, Trash2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../hooks/useAuth'
import { deleteMasterReview, submitMasterReview, useMasterReviews } from '../hooks/useMasterExtras'
import { isSafePortfolioImageUrl } from '../lib/imageCompress'
import { formatShortDate } from '../lib/dateLocales'
import { reachGoal } from '../lib/analytics'
import type { CommunityMasterRow, MasterReviewRow } from '../lib/supabase'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'
import { Label } from './ui/label'

interface MasterReviewsSectionProps {
  master: CommunityMasterRow
  onBeforeLoginNavigate?: () => void
}

export default function MasterReviewsSection({
  master,
  onBeforeLoginNavigate,
}: MasterReviewsSectionProps) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()

  const { reviews, loading: reviewsLoading } = useMasterReviews(master.id)
  const myReview = user ? reviews.find((r) => r.author_id === user.id) ?? null : null
  const approvedReviews = reviews.filter((r) => r.status === 'approved')
  const isOwner = Boolean(user && master.author_id && user.id === master.author_id)

  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [savingReview, setSavingReview] = useState(false)
  const [deletingReview, setDeletingReview] = useState(false)

  useEffect(() => {
    if (myReview) {
      setRating(myReview.rating)
      setComment(myReview.comment)
    } else {
      setRating(5)
      setComment('')
    }
  }, [myReview?.id, myReview?.rating, myReview?.comment, master.id])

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

  return (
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
              onBeforeLoginNavigate?.()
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

          <div
            className="flex items-center gap-1"
            role="radiogroup"
            aria-label={t('masters.reviews_rating_label')}
          >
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
                    star <= rating ? 'fill-amber-400 text-amber-500' : 'text-gray-300'
                  }`}
                />
              </button>
            ))}
            <span className="text-xs font-semibold text-gray-700 ml-1.5">{rating}/5</span>
          </div>

          <div>
            <div className="flex items-center justify-between">
              <Label htmlFor={`master-review-comment-${master.id}`} className="text-xs">
                {t('masters.reviews_comment_label')}
              </Label>
              <span className="text-[11px] text-gray-400">{comment.trim().length}/800</span>
            </div>
            <Textarea
              id={`master-review-comment-${master.id}`}
              rows={3}
              maxLength={800}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t('masters.reviews_comment_ph')}
              className="mt-1 bg-white text-xs"
            />
            {myReview && (
              <p className="text-[11px] text-gray-500 mt-1">{t('masters.reviews_edit_hint')}</p>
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
              const authorName = review.author?.name || t('masters.reviewer_fallback')
              const initial = authorName.trim().slice(0, 1).toUpperCase() || 'U'
              return (
                <div
                  key={review.id}
                  className="bg-white border border-gray-100 rounded-xl p-3 space-y-1.5 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {review.author?.avatar_url &&
                      isSafePortfolioImageUrl(review.author.avatar_url) ? (
                        <img
                          src={review.author.avatar_url}
                          alt={authorName}
                          referrerPolicy="no-referrer"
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
                            s <= review.rating ? 'fill-amber-400 text-amber-500' : 'text-gray-200'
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
  )
}
