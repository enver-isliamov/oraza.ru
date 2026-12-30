import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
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
} from 'lucide-react'
import { toast } from 'sonner'
import {
  MASTER_CATEGORIES,
  getTelegramUrl,
  normalizeMasterWebsite,
  submitMaster,
  useApprovedMasters,
  useMyMasters,
} from '../hooks/useMasters'
import { MAX_MASTER_PORTFOLIO_PHOTOS, useBatchMasterPhotos } from '../hooks/useMasterExtras'
import { isSafePortfolioImageUrl } from '../lib/imageCompress'
import { useAuth } from '../hooks/useAuth'
import { useSeoMeta } from '../hooks/useSeoMeta'
import { STATIC_SEO_ROUTES } from '../lib/seo'
import { reachGoal } from '../lib/analytics'
import { rituals as allRituals } from '../store/data/rituals'
import { pickLocalizedText } from '../lib/crhTranslit'
import type { CommunityMasterRow, MasterCategory } from '../lib/supabase'
import MasterDetailDialog from '../components/MasterDetailDialog'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { Textarea } from '../components/ui/textarea'
import { Label } from '../components/ui/label'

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
  const categoryParam = (searchParams.get('category') || 'all') as MasterCategory | 'all'

  const [query, setQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<MasterCategory | 'all'>(categoryParam)
  const [onlyVerified, setOnlyVerified] = useState(false)
  const [onlyHalal, setOnlyHalal] = useState(false)
  const [showSubmit, setShowSubmit] = useState(false)
  const [submitting, setSubmitting] = useState(false)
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

  const [form, setForm] = useState({
    title: '',
    category: 'catering' as MasterCategory,
    city: '',
    description: '',
    price_hint: '',
    contact_phone: '',
    telegram_handle: '',
    website_url: '',
    ritual_tags: [] as string[],
  })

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
    return masters.filter((m) => {
      if (selectedCategory !== 'all' && m.category !== selectedCategory) return false
      if (onlyVerified && !m.is_verified) return false
      if (onlyHalal && !m.halal_verified) return false
      if (activeRitual) {
        const matchesTag = m.ritual_tags?.includes(activeRitual.id)
        const matchesCat = activeRitual.masterCategories.includes(m.category)
        if (!matchesTag && !matchesCat) return false
      }
      if (!q) return true
      return [m.title, m.city, m.description, m.price_hint ?? ''].join(' ').toLowerCase().includes(q)
    })
  }, [masters, selectedCategory, onlyVerified, onlyHalal, activeRitual, query])

  const toggleRitualTag = (ritualId: string) => {
    setForm((prev) => ({
      ...prev,
      ritual_tags: prev.ritual_tags.includes(ritualId)
        ? prev.ritual_tags.filter((x) => x !== ritualId)
        : [...prev.ritual_tags, ritualId],
    }))
  }

  const handleOpenSubmit = () => {
    if (!user) {
      navigate('/login')
      return
    }
    setShowSubmit(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    if (form.title.trim().length < 2 || form.city.trim().length < 2 || form.description.trim().length < 10) {
      toast.error(t('masters.form_validation_error'))
      return
    }
    if (!form.contact_phone.trim() && !form.telegram_handle.trim() && !form.website_url.trim()) {
      toast.error(t('masters.form_contact_required'))
      return
    }
    setSubmitting(true)
    const { error } = await submitMaster(form, user.id)
    setSubmitting(false)
    if (error) {
      if (error.message === 'INVALID_WEBSITE') toast.error(t('masters.invalid_website'))
      else if (error.message === 'INVALID_TELEGRAM') toast.error(t('masters.invalid_telegram'))
      else toast.error(error.message)
      return
    }
    reachGoal('master_submitted', { category: form.category })
    toast.success(t('masters.submit_success'))
    setShowSubmit(false)
    setForm({
      title: '',
      category: 'catering',
      city: '',
      description: '',
      price_hint: '',
      contact_phone: '',
      telegram_handle: '',
      website_url: '',
      ritual_tags: [],
    })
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
            onClick={handleOpenSubmit}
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
          {MASTER_CATEGORIES.map((c) => (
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
            </button>
          ))}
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
            <Button type="button" size="sm" onClick={handleOpenSubmit} className="bg-emerald-600 hover:bg-emerald-700">
              <Plus className="w-4 h-4 mr-1" />
              {t('masters.add_btn')}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredMasters.map((m) => {
              const tgUrl = getTelegramUrl(m.telegram_handle)
              const safeWeb = normalizeMasterWebsite(m.website_url)
              const cardPhotos = (photosByMaster[m.id] ?? []).filter((p) => isSafePortfolioImageUrl(p.image_url))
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
                      <h2 className="font-bold text-gray-900 leading-snug">{m.title}</h2>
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
                    {m.price_hint && (
                      <span className="text-xs font-semibold text-gray-800 bg-gray-100 px-2.5 py-1 rounded-lg whitespace-nowrap flex-shrink-0">
                        {m.price_hint}
                      </span>
                    )}
                  </div>

                  {(m.is_verified || m.halal_verified || m.is_featured) && (
                    <div className="flex flex-wrap gap-1.5">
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
                    <span className="font-semibold text-sm text-gray-900 truncate">{m.title}</span>
                    {renderStatusBadge(m.status)}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-gray-500">
                      {getCategoryLabel(m.category)} · {m.city}
                    </p>
                    <button
                      type="button"
                      onClick={() => openDetail(m, 'portfolio')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold hover:bg-emerald-100 transition-colors"
                    >
                      <Camera className="w-3 h-3" />
                      {t('masters.portfolio_btn', { count: Math.min(m.photos_count ?? 0, MAX_MASTER_PORTFOLIO_PHOTOS) })}
                    </button>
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

      {/* Submit dialog */}
      <Dialog open={showSubmit} onOpenChange={setShowSubmit}>
        <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('masters.modal_title')}</DialogTitle>
            <DialogDescription>{t('masters.modal_desc')}</DialogDescription>
          </DialogHeader>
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
                  className="mt-1"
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
              <Button type="button" variant="outline" onClick={() => setShowSubmit(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={submitting} className="bg-emerald-600 hover:bg-emerald-700">
                {submitting ? t('common.saving') : t('masters.submit_btn')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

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
