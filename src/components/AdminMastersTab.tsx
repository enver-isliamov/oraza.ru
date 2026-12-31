import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Award, Check, X, ShieldCheck, Sparkles, Star, Trash2, MapPin, MessageSquare, Store } from 'lucide-react'
import { toast } from 'sonner'
import {
  MASTER_CATEGORIES,
  deleteMaster,
  moderateMaster,
  useAdminMasters,
} from '../hooks/useMasters'
import {
  deleteMasterReview,
  drainMasterPortfolioCleanupQueue,
  moderateMasterReview,
  useAdminMasterReviews,
} from '../hooks/useMasterExtras'
import { formatShortDate } from '../lib/dateLocales'
import type { CommunityMasterRow, MasterReviewRow } from '../lib/supabase'
import { Button } from './ui/button'
import { Textarea } from './ui/textarea'

type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected'
type AdminSubTab = 'listings' | 'reviews'

export default function AdminMastersTab() {
  const { t, i18n } = useTranslation()
  const { masters, loading } = useAdminMasters(true)
  const { reviews, loading: reviewsLoading } = useAdminMasterReviews(true)

  useEffect(() => {
    void drainMasterPortfolioCleanupQueue()
  }, [])

  const [subTab, setSubTab] = useState<AdminSubTab>('listings')
  const [filter, setFilter] = useState<StatusFilter>('pending')
  const [reviewFilter, setReviewFilter] = useState<StatusFilter>('pending')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({})

  const visible = masters.filter((m) => (filter === 'all' ? true : m.status === filter))
  const visibleReviews = reviews.filter((r) => (reviewFilter === 'all' ? true : r.status === reviewFilter))

  const getCategoryLabel = (cat: string) => {
    const found = MASTER_CATEGORIES.find((c) => c.id === cat)
    return found ? t(found.labelKey) : cat
  }

  const runModeration = async (
    m: CommunityMasterRow,
    patch: Partial<{
      status: 'pending' | 'approved' | 'rejected'
      is_verified: boolean
      halal_verified: boolean
      is_featured: boolean
      is_founder: boolean
    }>
  ) => {
    setBusyId(m.id)
    try {
      const { error } = await moderateMaster({
        id: m.id,
        status: patch.status ?? m.status,
        is_verified: patch.is_verified ?? m.is_verified,
        halal_verified: patch.halal_verified ?? m.halal_verified,
        is_featured: patch.is_featured ?? m.is_featured,
        is_founder: patch.is_founder ?? Boolean(m.is_founder),
        note: notes[m.id] ?? m.verification_note ?? '',
      })
      if (error) toast.error(error.message)
      else toast.success(t('common.saved'))
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (m: CommunityMasterRow) => {
    if (!window.confirm(t('masters.admin_delete_confirm', { title: m.title }))) return
    setBusyId(m.id)
    try {
      const { error } = await deleteMaster(m.id, m.author_id)
      if (error) toast.error(error.message)
      else toast.success(t('common.deleted'))
    } finally {
      setBusyId(null)
    }
  }

  const runReviewModeration = async (r: MasterReviewRow, status: 'pending' | 'approved' | 'rejected') => {
    setBusyId(r.id)
    try {
      const { error } = await moderateMasterReview({
        id: r.id,
        masterId: r.master_id,
        status,
        note: reviewNotes[r.id] ?? r.moderator_note ?? '',
      })
      if (error) toast.error(error.message)
      else toast.success(t('common.saved'))
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteReview = async (r: MasterReviewRow) => {
    if (!window.confirm(t('masters.admin_review_delete_confirm'))) return
    setBusyId(r.id)
    try {
      const { error } = await deleteMasterReview(r.id, r.master_id)
      if (error) toast.error(error.message)
      else toast.success(t('common.deleted'))
    } finally {
      setBusyId(null)
    }
  }

  const counts = {
    all: masters.length,
    pending: masters.filter((m) => m.status === 'pending').length,
    approved: masters.filter((m) => m.status === 'approved').length,
    rejected: masters.filter((m) => m.status === 'rejected').length,
  }

  const reviewCounts = {
    all: reviews.length,
    pending: reviews.filter((r) => r.status === 'pending').length,
    approved: reviews.filter((r) => r.status === 'approved').length,
    rejected: reviews.filter((r) => r.status === 'rejected').length,
  }

  return (
    <div className="space-y-4">
      <div className="inline-flex p-1 bg-gray-100 rounded-xl gap-1">
        <button
          type="button"
          onClick={() => setSubTab('listings')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            subTab === 'listings' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <Store className="w-3.5 h-3.5" />
          {t('masters.admin_subtab_listings')}
          {counts.pending > 0 && (
            <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
              {counts.pending}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('reviews')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            subTab === 'reviews' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          {t('masters.admin_subtab_reviews')}
          {reviewCounts.pending > 0 && (
            <span className="bg-amber-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">
              {reviewCounts.pending}
            </span>
          )}
        </button>
      </div>

      {subTab === 'listings' ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {(['pending', 'approved', 'rejected', 'all'] as StatusFilter[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  filter === st
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {t(`masters.admin_filter_${st}`)} ({counts[st]})
              </button>
            ))}
          </div>

          {loading ? (
            <div className="space-y-3">
              {[...Array(2)].map((_, i) => (
                <div key={i} className="h-32 bg-white rounded-xl animate-pulse border border-gray-100" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <div className="bg-white border border-dashed border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
              {t('masters.admin_empty')}
            </div>
          ) : (
            <div className="space-y-3">
              {visible.map((m) => {
                const isBusy = busyId === m.id
                return (
                  <div key={m.id} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-bold text-gray-900">{m.title}</h3>
                        <p className="text-xs text-gray-500 flex flex-wrap items-center gap-x-2 mt-0.5">
                          <span className="text-emerald-700 font-medium">{getCategoryLabel(m.category)}</span>
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="w-3 h-3" />
                            {m.city}
                          </span>
                          {m.price_hint && <span>· {m.price_hint}</span>}
                          {(m.reviews_count ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-amber-700 font-medium">
                              · <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                              {Number(m.rating_avg ?? 0).toFixed(1)} ({m.reviews_count})
                            </span>
                          )}
                          {(m.photos_count ?? 0) > 0 && (
                            <span>· {t('masters.portfolio_btn', { count: m.photos_count })}</span>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(m)}
                        aria-label={t('common.delete')}
                        className="p-2 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-sm text-gray-600 leading-relaxed">{m.description}</p>
                    <div className="flex flex-wrap gap-2 text-xs text-gray-500">
                      {m.contact_phone && <span>📞 {m.contact_phone}</span>}
                      {m.telegram_handle && <span>✈️ {m.telegram_handle}</span>}
                      {m.website_url && <span className="truncate max-w-[200px]">🌐 {m.website_url}</span>}
                    </div>

                    <Textarea
                      rows={2}
                      value={notes[m.id] ?? m.verification_note ?? ''}
                      onChange={(e) => setNotes((prev) => ({ ...prev, [m.id]: e.target.value }))}
                      placeholder={t('masters.admin_note_placeholder')}
                      className="text-xs"
                    />

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => runModeration(m, { status: 'approved' })}
                        className="bg-emerald-600 hover:bg-emerald-700 text-xs"
                      >
                        <Check className="w-3.5 h-3.5 mr-1" />
                        {t('masters.admin_approve')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() =>
                          runModeration(m, {
                            status: 'rejected',
                            is_verified: false,
                            halal_verified: false,
                            is_featured: false,
                          })
                        }
                        className="text-rose-600 border-rose-200 hover:bg-rose-50 text-xs"
                      >
                        <X className="w-3.5 h-3.5 mr-1" />
                        {t('masters.admin_reject')}
                      </Button>

                      {m.status === 'approved' && (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => runModeration(m, { is_verified: !m.is_verified })}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              m.is_verified
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                : 'bg-gray-50 text-gray-600 border-gray-200'
                            }`}
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            {t('masters.badge_verified')}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => runModeration(m, { halal_verified: !m.halal_verified })}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              m.halal_verified
                                ? 'bg-amber-50 text-amber-800 border-amber-300'
                                : 'bg-gray-50 text-gray-600 border-gray-200'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            {t('masters.badge_halal')}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => runModeration(m, { is_featured: !m.is_featured })}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              m.is_featured
                                ? 'bg-purple-50 text-purple-700 border-purple-300'
                                : 'bg-gray-50 text-gray-600 border-gray-200'
                            }`}
                          >
                            <Star className="w-3.5 h-3.5" />
                            {t('masters.admin_featured')}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => runModeration(m, { is_founder: !m.is_founder })}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              m.is_founder
                                ? 'bg-amber-50 text-amber-800 border-amber-300'
                                : 'bg-gray-50 text-gray-600 border-gray-200'
                            }`}
                          >
                            <Award className="w-3.5 h-3.5" />
                            {t('masters.admin_founder')}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {(['pending', 'approved', 'rejected', 'all'] as StatusFilter[]).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setReviewFilter(st)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  reviewFilter === st
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {t(`masters.admin_filter_${st}`)} ({reviewCounts[st]})
              </button>
            ))}
          </div>

          {reviewsLoading ? (
            <div className="space-y-3">
              {[...Array(2)].map((_, i) => (
                <div key={i} className="h-28 bg-white rounded-xl animate-pulse border border-gray-100" />
              ))}
            </div>
          ) : visibleReviews.length === 0 ? (
            <div className="bg-white border border-dashed border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
              {t('masters.admin_reviews_empty')}
            </div>
          ) : (
            <div className="space-y-3">
              {visibleReviews.map((r) => {
                const isBusy = busyId === r.id
                return (
                  <div key={r.id} className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="font-bold text-sm text-gray-900 truncate">
                          {r.master?.title || r.master_id}
                        </h3>
                        <p className="text-xs text-gray-500 flex flex-wrap items-center gap-x-2 mt-0.5">
                          <span>{r.author?.name || t('masters.reviewer_fallback')}</span>
                          <span>· {formatShortDate(r.created_at, i18n.language)}</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-700 font-semibold">
                            · <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {r.rating}/5
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteReview(r)}
                        aria-label={t('common.delete')}
                        className="p-2 rounded-lg text-gray-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{r.comment}</p>

                    <Textarea
                      rows={2}
                      value={reviewNotes[r.id] ?? r.moderator_note ?? ''}
                      onChange={(e) => setReviewNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      placeholder={t('masters.admin_review_note_ph')}
                      className="text-xs"
                    />

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => runReviewModeration(r, 'approved')}
                        className="bg-emerald-600 hover:bg-emerald-700 text-xs"
                      >
                        <Check className="w-3.5 h-3.5 mr-1" />
                        {t('masters.admin_approve')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => runReviewModeration(r, 'rejected')}
                        className="text-rose-600 border-rose-200 hover:bg-rose-50 text-xs"
                      >
                        <X className="w-3.5 h-3.5 mr-1" />
                        {t('masters.admin_reject')}
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
