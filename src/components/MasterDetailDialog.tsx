import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Camera,
  ExternalLink,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react'
import { MASTER_CATEGORIES } from '../hooks/useMasters'
import { MAX_MASTER_PORTFOLIO_PHOTOS, useMasterPhotos, useMasterReviews } from '../hooks/useMasterExtras'
import type { CommunityMasterRow } from '../lib/supabase'
import MasterPortfolioSection from './MasterPortfolioSection'
import MasterReviewsSection from './MasterReviewsSection'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'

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
  const { t } = useTranslation()
  const [tab, setTab] = useState<'portfolio' | 'reviews'>(initialTab)

  const masterId = master?.id ?? null
  const { photos } = useMasterPhotos(masterId)
  const { reviews } = useMasterReviews(masterId)

  useEffect(() => {
    setTab(initialTab)
  }, [masterId, initialTab])

  if (!master) return null

  const getCategoryLabel = (cat: string) => {
    const found = MASTER_CATEGORIES.find((c) => c.id === cat)
    return found ? t(found.labelKey) : cat
  }

  const approvedReviewsCount = reviews.filter((r) => r.status === 'approved').length
  const ratingValue = Number(master.rating_avg ?? 0)
  const reviewsCount = Math.max(approvedReviewsCount, Number(master.reviews_count ?? 0))
  const photosCount = photos.length

  return (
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
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap gap-1.5">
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
            <Link
              to={`/masters/${master.id}`}
              onClick={onClose}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
            >
              <ExternalLink className="w-3 h-3" />
              {t('masters.open_profile_btn')}
            </Link>
          </div>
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
            {t('masters.tab_portfolio')} ({photosCount}/{MAX_MASTER_PORTFOLIO_PHOTOS})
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
            {t('masters.tab_reviews')} ({approvedReviewsCount})
          </button>
        </div>

        {tab === 'portfolio' ? (
          <MasterPortfolioSection master={master} />
        ) : (
          <MasterReviewsSection master={master} onBeforeLoginNavigate={onClose} />
        )}
      </DialogContent>
    </Dialog>
  )
}
