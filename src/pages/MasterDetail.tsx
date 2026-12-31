import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  ArrowLeft,
  Award,
  Camera,
  CheckCircle2,
  Clock,
  Globe,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  QrCode,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  MASTER_CATEGORIES,
  getTelegramUrl,
  normalizeMasterWebsite,
  useMasterById,
} from '../hooks/useMasters'
import { useAuth } from '../hooks/useAuth'
import { useSeoMeta } from '../hooks/useSeoMeta'
import { SITE_ORIGIN } from '../lib/seo'
import { reachGoal } from '../lib/analytics'
import { rituals as allRituals } from '../store/data/rituals'
import { pickLocalizedText } from '../lib/crhTranslit'
import MasterFormDialog from '../components/MasterFormDialog'
import MasterPortfolioSection from '../components/MasterPortfolioSection'
import MasterQrStickerDialog from '../components/MasterQrStickerDialog'
import MasterReviewsSection from '../components/MasterReviewsSection'
import { Button } from '../components/ui/button'

export default function MasterDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()
  const { user, profile } = useAuth()
  const { master, loading, notFound } = useMasterById(id)
  const [editOpen, setEditOpen] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)

  useSeoMeta(
    master
      ? {
          title: `${master.title} — ${master.city} | ORAZA`,
          description: master.description.slice(0, 160),
          canonicalPath: `/masters/${master.id}`,
          ogImage: `${SITE_ORIGIN}/api/og?type=master&id=${encodeURIComponent(master.id)}`,
        }
      : {
          title: `${t('masters.title')} | ORAZA`,
          description: t('masters.subtitle'),
          canonicalPath: '/masters',
          ogImage: `${SITE_ORIGIN}/api/og?type=default&section=masters`,
        }
  )

  const getCategoryLabel = (cat: string) => {
    const found = MASTER_CATEGORIES.find((c) => c.id === cat)
    return found ? t(found.labelKey) : cat
  }

  const handleShare = async () => {
    if (!master) return
    const url = `${SITE_ORIGIN}/masters/${master.id}`
    const text = `${master.title} — ${getCategoryLabel(master.category)}, ${master.city}\n${url}`
    reachGoal('master_profile_shared', { category: master.category })

    if (navigator.share) {
      try {
        await navigator.share({ title: master.title, text, url })
        return
      } catch {
        // User canceled share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.success(t('masters.share_copied'))
    } catch {
      toast.error(t('common.error'))
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-4 space-y-4">
        <div className="h-10 w-32 bg-white rounded-xl animate-pulse border border-gray-100" />
        <div className="h-56 bg-white rounded-2xl animate-pulse border border-gray-100" />
        <div className="h-44 bg-white rounded-2xl animate-pulse border border-gray-100" />
      </div>
    )
  }

  if (notFound || !master) {
    return (
      <div className="animate-fade-in min-h-[70vh] bg-gray-50 p-4 flex items-center justify-center">
        <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-3 max-w-sm w-full shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-full bg-gray-100 flex items-center justify-center">
            <Store className="w-7 h-7 text-gray-400" />
          </div>
          <h1 className="font-bold text-gray-900">{t('masters.not_found_title')}</h1>
          <p className="text-xs text-gray-500 leading-relaxed">{t('masters.not_found_desc')}</p>
          <Button
            type="button"
            size="sm"
            onClick={() => navigate('/masters')}
            className="bg-emerald-600 hover:bg-emerald-700"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            {t('masters.back_to_catalog')}
          </Button>
        </div>
      </div>
    )
  }

  const isStaff = profile?.role === 'admin' || profile?.role === 'moderator'
  const isOwner = Boolean(user && master.author_id && user.id === master.author_id)
  const tgUrl = getTelegramUrl(master.telegram_handle)
  const safeWeb = normalizeMasterWebsite(master.website_url)
  const ratingAvg = Number(master.rating_avg ?? 0)
  const reviewsCount = Number(master.reviews_count ?? 0)
  const taggedRituals = (master.ritual_tags ?? [])
    .map((rid) => allRituals.find((r) => r.id === rid))
    .filter((r): r is NonNullable<typeof r> => Boolean(r))

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50 pb-24">
      <div className="bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => navigate('/masters')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-700 hover:text-emerald-700 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('masters.back_to_catalog')}</span>
        </button>

        <div className="flex items-center gap-1.5">
          {isOwner && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setEditOpen(true)}
              className="text-xs h-8 px-2.5"
            >
              <Pencil className="w-3.5 h-3.5 mr-1" />
              {t('masters.edit_btn')}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              reachGoal('master_qr_opened', { category: master.category })
              setQrOpen(true)
            }}
            aria-label={t('masters.qr_btn')}
            className="text-xs h-8 px-2.5"
          >
            <QrCode className="w-3.5 h-3.5 mr-1" />
            {t('masters.qr_btn')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleShare}
            aria-label={t('masters.share_btn')}
            className="text-xs h-8 px-2.5"
          >
            <Share2 className="w-3.5 h-3.5 mr-1" />
            {t('masters.share_btn')}
          </Button>
        </div>
      </div>

      <div className="p-4 space-y-4">
        {(isOwner || isStaff) && master.status !== 'approved' && (
          <div
            className={`rounded-2xl border p-3.5 text-xs space-y-1 ${
              master.status === 'rejected'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <p className="font-semibold flex items-center gap-1.5">
              {master.status === 'rejected' ? (
                <XCircle className="w-4 h-4 flex-shrink-0" />
              ) : (
                <Clock className="w-4 h-4 flex-shrink-0" />
              )}
              {master.status === 'rejected'
                ? t('masters.status_rejected')
                : t('masters.status_pending')}
            </p>
            {master.verification_note && <p>{master.verification_note}</p>}
          </div>
        )}

        <section
          className={`bg-white rounded-2xl p-4 shadow-sm border space-y-3 ${
            master.is_featured ? 'border-amber-300 ring-1 ring-amber-100' : 'border-gray-100'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-gray-900 leading-snug">{master.title}</h1>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gray-500 mt-1">
                <span className="font-medium text-emerald-700">
                  {getCategoryLabel(master.category)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-rose-500" />
                  {master.city}
                </span>
                {reviewsCount > 0 && (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                    {ratingAvg.toFixed(1)} ({reviewsCount})
                  </span>
                )}
              </div>
            </div>
            {master.price_hint && (
              <span className="text-xs font-semibold text-gray-800 bg-gray-100 px-2.5 py-1 rounded-lg whitespace-nowrap flex-shrink-0">
                {master.price_hint}
              </span>
            )}
          </div>

          {(master.is_verified || master.halal_verified || master.is_founder || master.status === 'approved') && (
            <div className="flex flex-wrap gap-1.5">
              {master.status === 'approved' && isOwner && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <CheckCircle2 className="w-3 h-3" />
                  {t('masters.status_approved')}
                </span>
              )}
              {master.is_founder && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full">
                  <Award className="w-3 h-3" />
                  {t('masters.badge_founder')}
                </span>
              )}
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

          <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
            {master.description}
          </p>

          {taggedRituals.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {taggedRituals.map((r) => (
                <Link
                  key={r.id}
                  to={`/rituals/${r.id}`}
                  className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-gray-50 text-gray-700 border border-gray-200 hover:border-emerald-300 hover:text-emerald-700 transition-colors"
                >
                  {pickLocalizedText(r.title, r.titleCrh, i18n.language)}
                </Link>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            {master.contact_phone && (
              <a
                href={`tel:${master.contact_phone.replace(/[^\d+]/g, '')}`}
                onClick={() => reachGoal('master_contact_click', { method: 'phone', category: master.category })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
              >
                <Phone className="w-3.5 h-3.5" />
                {master.contact_phone}
              </a>
            )}
            {tgUrl && (
              <a
                href={tgUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => reachGoal('master_contact_click', { method: 'telegram', category: master.category })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold hover:bg-sky-100 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                {master.telegram_handle}
              </a>
            )}
            {safeWeb && (
              <a
                href={safeWeb}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => reachGoal('master_contact_click', { method: 'website', category: master.category })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gray-50 text-gray-700 border border-gray-200 text-xs font-semibold hover:bg-gray-100 transition-colors"
              >
                <Globe className="w-3.5 h-3.5" />
                {t('masters.website_btn')}
              </a>
            )}
          </div>
        </section>

        <section className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-3">
          <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <Camera className="w-4 h-4 text-emerald-600" />
            {t('masters.tab_portfolio')}
          </h2>
          <MasterPortfolioSection master={master} />
        </section>

        <section className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-3">
          <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-600" />
            {t('masters.tab_reviews')}
          </h2>
          <MasterReviewsSection master={master} />
        </section>
      </div>

      {user && isOwner && (
        <MasterFormDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          userId={user.id}
          editingMaster={master}
        />
      )}

      <MasterQrStickerDialog
        open={qrOpen}
        onOpenChange={setQrOpen}
        masterId={master.id}
        title={master.title}
        categoryLabel={getCategoryLabel(master.category)}
        city={master.city}
      />
    </div>
  )
}
