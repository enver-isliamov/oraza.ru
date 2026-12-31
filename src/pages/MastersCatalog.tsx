import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Store,
  Search,
  Plus,
  ShieldCheck,
  Sparkles,
  MapPin,
  Phone,
  Send,
  Globe,
  X,
  CheckCircle2,
  Clock,
  XCircle,
  Camera,
  Star,
  MessageSquare,
  Pencil,
  Share2,
  ArrowUpDown,
  Award,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  MASTER_CATEGORIES,
  getTelegramUrl,
  normalizeMasterWebsite,
  useApprovedMasters,
  useMyMasters,
} from '../hooks/useMasters'
import { MAX_MASTER_PORTFOLIO_PHOTOS, useBatchMasterPhotos } from '../hooks/useMasterExtras'
import { isSafePortfolioImageUrl } from '../lib/imageCompress'
import { useAuth } from '../hooks/useAuth'
import { useSeoMeta } from '../hooks/useSeoMeta'
import { SITE_ORIGIN, STATIC_SEO_ROUTES } from '../lib/seo'
import { reachGoal } from '../lib/analytics'
import { rituals as allRituals } from '../store/data/rituals'
import { pickLocalizedText } from '../lib/crhTranslit'
import type { CommunityMasterRow, MasterCategory } from '../lib/supabase'
import MasterDetailDialog from '../components/MasterDetailDialog'
import MasterFormDialog from '../components/MasterFormDialog'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'

type MasterSort = 'featured' | 'rating' | 'newest'

export default function MastersCatalog() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user } = useAuth()
  const { masters, loading } = useApprovedMasters()
  const { myMasters } = useMyMasters(user?.id)

  const seo = STATIC_SEO_ROUTES['/masters']
  useSeoMeta({ title: seo.title, description: seo.description, canonicalPath: seo.path, ogImage: seo.ogImage })

  const ritualFilter = searchParams.get('ritual') || ''
  const rawCategoryParam = searchParams.get('category') || 'all'
  const categoryParam: MasterCategory | 'all' = MASTER_CATEGORIES.some((c) => c.id === rawCategoryParam)
    ? (rawCategoryParam as MasterCategory)
    : 'all'

  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<MasterCategory | 'all'>(categoryParam)
  useEffect(() => {
    setSelectedCategory(categoryParam)
  }, [categoryParam])
  const [onlyVerified, setOnlyVerified] = useState(false)
  const [onlyHalal, setOnlyHalal] = useState(false)
  const [onlyWithPhotos, setOnlyWithPhotos] = useState(false)
  const [sortBy, setSortBy] = useState<MasterSort>('featured')
  const [showAllCategories, setShowAllCategories] = useState(false)

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<MasterCategory, number>> = {}
    for (const m of masters) {
      counts[m.category] = (counts[m.category] ?? 0) + 1
    }
    return counts
  }, [masters])

  const [showForm, setShowForm] = useState(false)
  const [editingMaster, setEditingMaster] = useState<CommunityMasterRow | null>(null)
  const [detailMaster, setDetailMaster] = useState<CommunityMasterRow | null>(null)
  const [detailTab, setDetailTab] = useState<'portfolio' | 'reviews'>('portfolio')

  const photoMasterIds = useMemo(() => {
    const ids: string[] = []
    for (const m of masters) {
      if ((m.photos_count ?? 0) > 0) ids.push(m.id)
    }
    for (const m of myMasters) {
      if ((m.photos_count ?? 0) > 0) ids.push(m.id)
    }
    return ids
  }, [masters, myMasters])
  const { photosByMaster } = useBatchMasterPhotos(photoMasterIds)

  const openDetail = (m: CommunityMasterRow, tab: 'portfolio' | 'reviews') => {
    setDetailTab(tab)
    setDetailMaster(m)
  }

  useEffect(() => {
    reachGoal('masters_catalog_opened', {
      ...(ritualFilter ? { ritual: ritualFilter } : {}),
    })
  }, [ritualFilter])

  const activeRitual = useMemo(
    () => (ritualFilter ? allRituals.find((r) => r.id === ritualFilter) ?? null : null),
    [ritualFilter]
  )

  const filteredMasters = useMemo(() => {
    const q = query.trim().toLowerCase()
    const filtered = masters.filter((m) => {
      if (selectedCategory !== 'all' && m.category !== selectedCategory) return false
      if (onlyVerified && !m.is_verified) return false
      if (onlyHalal && !m.halal_verified) return false
      if (onlyWithPhotos && (m.photos_count ?? 0) <= 0) return false
      if (activeRitual) {
        const matchesTag = m.ritual_tags?.includes(activeRitual.id)
        const matchesCat = activeRitual.masterCategories.includes(m.category)
        if (!matchesTag && !matchesCat) return false
      }
      if (!q) return true
      return [m.title, m.city, m.description, m.price_hint ?? ''].join(' ').toLowerCase().includes(q)
    })

    if (sortBy === 'rating') {
      return [...filtered].sort((a, b) => {
        const rDiff = Number(b.rating_avg ?? 0) - Number(a.rating_avg ?? 0)
        if (rDiff !== 0) return rDiff
        const cDiff = Number(b.reviews_count ?? 0) - Number(a.reviews_count ?? 0)
        if (cDiff !== 0) return cDiff
        return Number(b.is_verified) - Number(a.is_verified)
      })
    }

    if (sortBy === 'newest') {
      return [...filtered].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
    }

    return filtered
  }, [masters, selectedCategory, onlyVerified, onlyHalal, onlyWithPhotos, sortBy, activeRitual, query])

  const handleOpenCreate = () => {
    if (!user) {
      navigate('/login')
      return
    }
    setEditingMaster(null)
    setShowForm(true)
  }

  const handleOpenEdit = (m: CommunityMasterRow) => {
    if (!user) {
      navigate('/login')
      return
    }
    setEditingMaster(m)
    setShowForm(true)
  }

  const handleShareMaster = async (m: CommunityMasterRow) => {
    const url = `${SITE_ORIGIN}/masters/${m.id}`
    const text = `${m.title} — ${getCategoryLabel(m.category)}, ${m.city}\n${url}`
    reachGoal('master_profile_shared', { category: m.category })

    if (navigator.share) {
      try {
        await navigator.share({ title: m.title, text, url })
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

  const getCategoryLabel = (cat: MasterCategory) => {
    const found = MASTER_CATEGORIES.find((c) => c.id === cat)
    return found ? t(found.labelKey) : cat
  }

  const clearRitualFilter = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('ritual')
    setSearchParams(next, { replace: true })
  }

  const renderStatusBadge = (status: CommunityMasterRow['status']) => {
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
    <div className="animate-fade-in min-h-screen bg-gray-50 pb-24">
      <div className="bg-white border-b border-gray-200 px-4 py-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <Store className="w-5 h-5 text-emerald-600 flex-shrink-0" />
              <span>{t('masters.title')}</span>
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">{t('masters.subtitle')}</p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={handleOpenCreate}
            className="bg-emerald-600 hover:bg-emerald-700 text-xs flex-shrink-0"
          >
            <Plus className="w-4 h-4 mr-1" />
            {t('masters.add_btn')}
          </Button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('masters.search_placeholder')}
            className="pl-9 pr-8 bg-gray-50"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label={t('common.close')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {activeRitual && (
          <div className="inline-flex items-center gap-2 bg-emerald-600 text-white text-xs font-medium px-3 py-1.5 rounded-full">
            <span>
              {t('masters.for_ritual', {
                name: pickLocalizedText(activeRitual.title, activeRitual.titleCrh, i18n.language),
              })}
            </span>
            <button type="button" onClick={clearRitualFilter} aria-label={t('common.close')}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setOnlyVerified((v) => !v)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                onlyVerified
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {t('masters.filter_verified')}
            </button>
            <button
              type="button"
              onClick={() => setOnlyHalal((v) => !v)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                onlyHalal
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              {t('masters.filter_halal')}
            </button>
            <button
              type="button"
              onClick={() => setOnlyWithPhotos((v) => !v)}
              className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                onlyWithPhotos
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              {t('masters.filter_with_photos')}
            </button>
          </div>

          <label className="inline-flex items-center gap-1 text-xs text-gray-600">
            <ArrowUpDown className="w-3.5 h-3.5 text-gray-400" />
            <select
              aria-label={t('masters.sort_label')}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as MasterSort)}
              className="h-8 pl-2 pr-6 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700"
            >
              <option value="featured">{t('masters.sort_featured')}</option>
              <option value="rating">{t('masters.sort_rating')}</option>
              <option value="newest">{t('masters.sort_newest')}</option>
            </select>
          </label>
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
              selectedCategory === 'all'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
            }`}
          >
            {t('masters.cat_all')}
          </button>
          {(() => {
            const shouldCompact = masters.length > 0 && !showAllCategories
            const visibleCategories = shouldCompact
              ? MASTER_CATEGORIES.filter((c) => (categoryCounts[c.id] ?? 0) > 0 || selectedCategory === c.id)
              : MASTER_CATEGORIES
            const hiddenCount = MASTER_CATEGORIES.length - visibleCategories.length
            return (
              <>
                {visibleCategories.map((c) => {
                  const count = categoryCounts[c.id] ?? 0
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCategory(c.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                        selectedCategory === c.id
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      {t(c.labelKey)}
                      {masters.length > 0 && count > 0 ? ` (${count})` : ''}
                    </button>
                  )
                })}
                {masters.length > 0 && (hiddenCount > 0 || showAllCategories) && (
                  <button
                    type="button"
                    onClick={() => setShowAllCategories((v) => !v)}
                    className="px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border border-dashed border-gray-300 bg-gray-50 text-gray-600 hover:bg-gray-100 transition-colors"
                  >
                    {showAllCategories
                      ? t('masters.hide_empty_categories')
                      : t('masters.all_categories_toggle', { count: hiddenCount })}
                  </button>
                )}
              </>
            )
          })()}
        </div>
      </div>

      <div className="p-4 space-y-4">
        {loading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-36 bg-white rounded-2xl animate-pulse border border-gray-100" />
            ))}
          </div>
        ) : filteredMasters.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-gray-200 p-8 text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-50 flex items-center justify-center">
              <Store className="w-7 h-7 text-emerald-500" />
            </div>
            <div>
              <p className="font-semibold text-gray-900">{t('masters.empty_title')}</p>
              <p className="text-xs text-gray-500 mt-1 max-w-xs mx-auto leading-relaxed">
                {t('masters.empty_desc')}
              </p>
            </div>
            <Button type="button" size="sm" onClick={handleOpenCreate} className="bg-emerald-600 hover:bg-emerald-700">
              <Plus className="w-4 h-4 mr-1" />
              {t('masters.add_btn')}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredMasters.map((m) => {
              const tgUrl = getTelegramUrl(m.telegram_handle)
              const safeWeb = normalizeMasterWebsite(m.website_url)
              const cardPhotos = (photosByMaster[m.id] ?? []).filter((p) =>
                isSafePortfolioImageUrl(p.image_url)
              )
              const ratingAvg = Number(m.rating_avg ?? 0)
              const reviewsCount = Number(m.reviews_count ?? 0)
              return (
                <article
                  key={m.id}
                  className={`bg-white rounded-2xl p-4 shadow-sm border space-y-2.5 ${
                    m.is_featured ? 'border-amber-300 ring-1 ring-amber-100' : 'border-gray-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-bold text-gray-900 leading-snug">
                        <Link
                          to={`/masters/${m.id}`}
                          className="hover:text-emerald-700 transition-colors"
                        >
                          {m.title}
                        </Link>
                      </h2>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-gray-500 mt-0.5">
                        <span className="font-medium text-emerald-700">{getCategoryLabel(m.category)}</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-rose-500" />
                          {m.city}
                        </span>
                        {reviewsCount > 0 && (
                          <button
                            type="button"
                            onClick={() => openDetail(m, 'reviews')}
                            className="inline-flex items-center gap-1 font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full hover:bg-amber-100 transition-colors"
                          >
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {ratingAvg.toFixed(1)} ({reviewsCount})
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {m.price_hint && (
                        <span className="text-xs font-semibold text-gray-800 bg-gray-100 px-2.5 py-1 rounded-lg whitespace-nowrap">
                          {m.price_hint}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleShareMaster(m)}
                        aria-label={t('masters.share_btn')}
                        title={t('masters.share_btn')}
                        className="p-1.5 rounded-lg bg-gray-50 text-gray-500 border border-gray-200 hover:bg-emerald-50 hover:text-emerald-700 transition-colors"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {(m.is_verified || m.halal_verified || m.is_founder || m.is_featured) && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.is_founder && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full">
                          <Award className="w-3 h-3" />
                          {t('masters.badge_founder')}
                        </span>
                      )}
                      {m.is_verified && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                          <ShieldCheck className="w-3 h-3" />
                          {t('masters.badge_verified')}
                        </span>
                      )}
                      {m.halal_verified && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                          <Sparkles className="w-3 h-3" />
                          {t('masters.badge_halal')}
                        </span>
                      )}
                    </div>
                  )}

                  <p className="text-sm text-gray-600 leading-relaxed">{m.description}</p>

                  {cardPhotos.length > 0 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 hide-scrollbar">
                      {cardPhotos.slice(0, 4).map((photo, idx) => {
                        const hasMore = idx === 3 && cardPhotos.length > 4
                        return (
                          <button
                            key={photo.id}
                            type="button"
                            onClick={() => openDetail(m, 'portfolio')}
                            className="relative w-16 h-16 rounded-lg overflow-hidden border border-gray-200 flex-shrink-0 bg-gray-100 hover:opacity-90 transition-opacity"
                          >
                            <img
                              src={photo.image_url}
                              alt={photo.caption || m.title}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                            {hasMore && (
                              <span className="absolute inset-0 bg-black/55 text-white text-xs font-bold flex items-center justify-center">
                                +{cardPhotos.length - 3}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {m.contact_phone && (
                      <a
                        href={`tel:${m.contact_phone.replace(/[^\d+]/g, '')}`}
                        onClick={() => reachGoal('master_contact_click', { method: 'phone', category: m.category })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {m.contact_phone}
                      </a>
                    )}
                    {tgUrl && (
                      <a
                        href={tgUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => reachGoal('master_contact_click', { method: 'telegram', category: m.category })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 text-sky-700 border border-sky-200 text-xs font-semibold hover:bg-sky-100 transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        {m.telegram_handle}
                      </a>
                    )}
                    {safeWeb && (
                      <a
                        href={safeWeb}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => reachGoal('master_contact_click', { method: 'website', category: m.category })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-50 text-gray-700 border border-gray-200 text-xs font-semibold hover:bg-gray-100 transition-colors"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        {t('masters.website_btn')}
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openDetail(m, cardPhotos.length > 0 ? 'portfolio' : 'reviews')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold hover:bg-indigo-100 transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {t('masters.photos_and_reviews')}
                      {(cardPhotos.length > 0 || reviewsCount > 0) && (
                        <span className="text-[10px] font-bold bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded-full">
                          {cardPhotos.length}/{reviewsCount}
                        </span>
                      )}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}

        {/* My submissions */}
        {user && myMasters.length > 0 && (
          <section className="space-y-2.5 pt-2">
            <h2 className="text-sm font-bold text-gray-800">{t('masters.my_submissions')}</h2>
            <div className="space-y-2">
              {myMasters.map((m) => (
                <div key={m.id} className="bg-white rounded-xl p-3.5 border border-gray-100 shadow-sm space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      to={`/masters/${m.id}`}
                      className="font-semibold text-sm text-gray-900 truncate hover:text-emerald-700 transition-colors"
                    >
                      {m.title}
                    </Link>
                    {renderStatusBadge(m.status)}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-gray-500">
                      {getCategoryLabel(m.category)} · {m.city}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(m)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-50 text-gray-700 border border-gray-200 text-[11px] font-semibold hover:bg-gray-100 transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                        {t('masters.edit_btn')}
                      </button>
                      <button
                        type="button"
                        onClick={() => openDetail(m, 'portfolio')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold hover:bg-emerald-100 transition-colors"
                      >
                        <Camera className="w-3 h-3" />
                        {t('masters.portfolio_btn', { count: Math.min(m.photos_count ?? 0, MAX_MASTER_PORTFOLIO_PHOTOS) })}
                      </button>
                    </div>
                  </div>
                  {m.verification_note && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-1.5">
                      {m.verification_note}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {user && (
        <MasterFormDialog
          open={showForm}
          onOpenChange={(open) => {
            setShowForm(open)
            if (!open) setEditingMaster(null)
          }}
          userId={user.id}
          editingMaster={editingMaster}
        />
      )}

      <MasterDetailDialog
        master={
          detailMaster
            ? masters.find((x) => x.id === detailMaster.id) ||
              myMasters.find((x) => x.id === detailMaster.id) ||
              detailMaster
            : null
        }
        initialTab={detailTab}
        onClose={() => setDetailMaster(null)}
      />
    </div>
  )
}
