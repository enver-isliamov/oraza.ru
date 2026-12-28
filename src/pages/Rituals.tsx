import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  BookOpen,
  Search,
  CheckCircle2,
  Heart,
  Users,
  Baby,
  Gift,
  Flame,
  Moon,
  Sunset,
  Home as HomeIcon,
  Sun,
  Wheat,
  Sparkles,
  X,
} from 'lucide-react';
import { readRitualChecklistProgress, useRituals } from '../hooks/useRituals';
import { useSeoMeta } from '../hooks/useSeoMeta';
import { STATIC_SEO_ROUTES } from '../lib/seo';
import { pickLocalizedText } from '../lib/crhTranslit';
import type { RitualCategory } from '../types';
import SectionTabs from '../components/SectionTabs';

type CategoryFilter = 'all' | RitualCategory;

function RitualIcon({ iconName }: { iconName?: string }) {
  switch (iconName) {
    case 'ring':
      return <Sparkles className="w-6 h-6 text-rose-500" />;
    case 'users':
      return <Users className="w-6 h-6 text-slate-600" />;
    case 'heart':
      return <Heart className="w-6 h-6 text-emerald-600" />;
    case 'baby':
      return <Baby className="w-6 h-6 text-sky-600" />;
    case 'gift':
      return <Gift className="w-6 h-6 text-amber-600" />;
    case 'flame':
      return <Flame className="w-6 h-6 text-amber-700" />;
    case 'moon':
      return <Moon className="w-6 h-6 text-indigo-600" />;
    case 'sunset':
      return <Sunset className="w-6 h-6 text-orange-500" />;
    case 'book':
      return <BookOpen className="w-6 h-6 text-emerald-700" />;
    case 'home':
      return <HomeIcon className="w-6 h-6 text-teal-600" />;
    case 'sun':
      return <Sun className="w-6 h-6 text-amber-500" />;
    case 'wheat':
      return <Wheat className="w-6 h-6 text-amber-700" />;
    default:
      return <BookOpen className="w-6 h-6 text-emerald-600" />;
  }
}

function Rituals() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { rituals, loading } = useRituals();
  const seo = STATIC_SEO_ROUTES['/rituals'];
  useSeoMeta({ title: seo.title, description: seo.description, canonicalPath: seo.path, ogImage: seo.ogImage });

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');

  const categories: Array<{ id: CategoryFilter; label: string }> = [
    { id: 'all', label: t('rituals.cat_all') },
    { id: 'family', label: t('rituals.cat_family') },
    { id: 'wedding', label: t('rituals.cat_wedding') },
    { id: 'memorial', label: t('rituals.cat_memorial') },
    { id: 'holidays', label: t('rituals.cat_holidays') },
  ];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rituals.filter((r) => {
      if (category !== 'all' && r.meta?.category !== category) return false;
      if (!q) return true;
      const hay = [
        r.title,
        r.title_crh ?? '',
        r.subtitle ?? '',
        r.subtitle_crh ?? '',
        pickLocalizedText(r.title, r.title_crh, i18n.language),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [rituals, query, category, i18n.language]);

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      <SectionTabs />

      <div className="p-4 pb-24 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-gray-800">{t('rituals.protocols')}</h2>
          <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
            {filtered.length}
          </span>
        </div>

        {/* Search & categories */}
        <div className="space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('rituals.search_placeholder')}
              className="w-full pl-9 pr-8 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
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

          <div className="flex gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                  category === c.id
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-32 bg-white rounded-xl animate-pulse border border-gray-100" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white border border-dashed border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
            {t('rituals.empty_search')}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filtered.map((ritual) => {
              const totalChecks = ritual.meta?.checklist?.length ?? 0;
              const doneChecks =
                totalChecks > 0
                  ? readRitualChecklistProgress(ritual.id).filter((id) =>
                      ritual.meta!.checklist.some((item) => item.id === id)
                    ).length
                  : 0;
              const duasCount = ritual.meta?.duas?.length ?? 0;

              return (
                <button
                  key={ritual.id}
                  type="button"
                  onClick={() => navigate(`/rituals/${ritual.id}`)}
                  className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 text-left touch-feedback hover:border-emerald-200 transition-colors flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-11 h-11 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center flex-shrink-0">
                      <RitualIcon iconName={ritual.icon} />
                    </div>
                    {doneChecks > 0 && totalChecks > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="w-3 h-3" />
                        {doneChecks}/{totalChecks}
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900 leading-snug">
                      {pickLocalizedText(ritual.title, ritual.title_crh, i18n.language)}
                    </h3>
                    <p className="text-xs text-gray-500 mt-0.5 leading-snug">
                      {pickLocalizedText(ritual.subtitle || '', ritual.subtitle_crh, i18n.language)}
                    </p>
                  </div>
                  {(totalChecks > 0 || duasCount > 0) && (
                    <div className="flex flex-wrap gap-1.5 mt-auto pt-1 text-[10px] font-medium text-gray-500">
                      {totalChecks > 0 && (
                        <span className="bg-gray-50 border border-gray-100 px-2 py-0.5 rounded-md">
                          {t('rituals.checklist_count', { count: totalChecks })}
                        </span>
                      )}
                      {duasCount > 0 && (
                        <span className="bg-amber-50 border border-amber-100 text-amber-800 px-2 py-0.5 rounded-md">
                          {t('rituals.duas_count', { count: duasCount })}
                        </span>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 bg-emerald-100 rounded-lg flex items-center justify-center flex-shrink-0">
              <BookOpen className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <h3 className="font-semibold text-emerald-800 mb-1">{t('rituals.about_title')}</h3>
              <p className="text-sm text-emerald-700 leading-relaxed">
                {t('rituals.about_desc')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Rituals;
