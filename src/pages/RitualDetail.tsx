import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ChevronLeft,
  BookOpen,
  CheckSquare,
  Square,
  Copy,
  Volume2,
  VolumeX,
  RotateCcw,
  Share2,
  ShieldCheck,
  Clock,
  Store,
  ChevronRight,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  getRitualChecklistStorageKey,
  readRitualChecklistProgress,
  useRitualDetail,
} from '../hooks/useRituals';
import { useFeatureToggles } from '../hooks/useFeatureToggles';
import { useSeoMeta } from '../hooks/useSeoMeta';
import { SITE_ORIGIN, STATIC_SEO_ROUTES } from '../lib/seo';
import { pickLocalizedText } from '../lib/crhTranslit';
import { reachGoal } from '../lib/analytics';

type DetailTab = 'steps' | 'checklist' | 'duas';

function RitualDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { featureToggles } = useFeatureToggles();
  const { ritual, steps, loading } = useRitualDetail(id ?? '');

  const [tab, setTab] = useState<DetailTab>('steps');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setCheckedIds(readRitualChecklistProgress(id));
    setTab('steps');
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [id]);

  const ritualSeo = useMemo(
    () =>
      ritual
        ? {
            title: `${ritual.title} — Обрядовый гид | ORAZA`,
            description: ritual.subtitle || STATIC_SEO_ROUTES['/rituals'].description,
            canonicalPath: `/rituals/${ritual.id}`,
            ogImage: STATIC_SEO_ROUTES['/rituals'].ogImage,
            ogType: 'article' as const,
          }
        : null,
    [ritual]
  );
  useSeoMeta(ritualSeo);

  const checklist = ritual?.meta?.checklist ?? [];
  const duas = ritual?.meta?.duas ?? [];
  const masterCategories = ritual?.meta?.masterCategories ?? [];

  const toggleCheck = (itemId: string) => {
    if (!id) return;
    setCheckedIds((prev) => {
      const next = prev.includes(itemId) ? prev.filter((x) => x !== itemId) : [...prev, itemId];
      try {
        window.localStorage.setItem(getRitualChecklistStorageKey(id), JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      reachGoal('ritual_checklist_toggled', { ritual_id: id, completed: next.length });
      return next;
    });
  };

  const resetChecklist = () => {
    if (!id) return;
    setCheckedIds([]);
    try {
      window.localStorage.removeItem(getRitualChecklistStorageKey(id));
    } catch {
      // Ignore storage errors
    }
    toast.success(t('rituals.checklist_reset_done'));
  };

  const handleCopyDua = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t('rituals.dua_copied'));
    } catch {
      toast.error(t('common.error'));
    }
  };

  const handleSpeakDua = (duaId: string, textToSpeak: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      toast.info(t('rituals.audio_unsupported'));
      return;
    }
    const synth = window.speechSynthesis;
    if (speakingId === duaId) {
      synth.cancel();
      setSpeakingId(null);
      return;
    }
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = 'ar-SA';
    utterance.rate = 0.85;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(duaId);
    reachGoal('ritual_dua_played', { ritual_id: id ?? '', dua_id: duaId });
    synth.speak(utterance);
  };

  const handleShare = async () => {
    if (!ritual) return;
    const url = `${SITE_ORIGIN}/rituals/${ritual.id}`;
    const title = pickLocalizedText(ritual.title, ritual.title_crh, i18n.language);
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        // Canceled
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t('rituals.link_copied'));
    } catch {
      toast.error(t('common.error'));
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-4">
        <div className="space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-24 bg-white rounded-xl animate-pulse border border-gray-100" />
          ))}
        </div>
      </div>
    );
  }

  if (!ritual) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-600">{t('rituals.not_found')}</h2>
          <button onClick={() => navigate('/rituals')} className="mt-4 text-emerald-600 font-medium">
            {t('rituals.back_to_list')}
          </button>
        </div>
      </div>
    );
  }

  const completedCount = checklist.filter((item) => checkedIds.includes(item.id)).length;
  const progressPct = checklist.length > 0 ? Math.round((completedCount / checklist.length) * 100) : 0;

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      <div className="bg-white px-4 py-4 border-b border-gray-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button onClick={() => navigate('/rituals')} className="flex items-center gap-1.5 text-gray-600 text-sm">
            <ChevronLeft className="w-5 h-5" />
            <span>{t('common.back')}</span>
          </button>
          <button
            type="button"
            onClick={handleShare}
            aria-label={t('yardym.share')}
            title={t('yardym.share')}
            className="p-2 rounded-lg border border-gray-200 text-gray-600 hover:bg-emerald-50 hover:text-emerald-700 transition-colors"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>

        <div>
          <h1 className="text-xl font-bold text-gray-900">
            {pickLocalizedText(ritual.title, ritual.title_crh, i18n.language)}
          </h1>
          {(ritual.subtitle || ritual.subtitle_crh) && (
            <p className="text-sm text-gray-500 mt-0.5">
              {pickLocalizedText(ritual.subtitle || '', ritual.subtitle_crh, i18n.language)}
            </p>
          )}
          {ritual.meta?.durationRu && (
            <p className="inline-flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-0.5 rounded-full mt-2">
              <Clock className="w-3.5 h-3.5" />
              {pickLocalizedText(ritual.meta.durationRu, ritual.meta.durationCrh, i18n.language)}
            </p>
          )}
        </div>

        {(checklist.length > 0 || duas.length > 0) && (
          <div className="grid grid-cols-3 gap-1 p-1 bg-gray-100 rounded-xl">
            <button
              type="button"
              onClick={() => setTab('steps')}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'steps' ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t('rituals.tab_steps')}
            </button>
            <button
              type="button"
              onClick={() => setTab('checklist')}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'checklist' ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t('rituals.tab_checklist')} {checklist.length > 0 ? `(${completedCount}/${checklist.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setTab('duas')}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'duas' ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {t('rituals.tab_duas')}
            </button>
          </div>
        )}
      </div>

      <div className="p-4 pb-24 space-y-4">
        {tab === 'steps' && (
          <div className="space-y-3">
            {steps.map((step, index) => {
              const stepTitle = pickLocalizedText(step.title, step.title_crh, i18n.language);
              const stepDesc = pickLocalizedText(step.description || '', step.description_crh, i18n.language);
              return (
                <div key={step.id} className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
                  <div className="flex items-start gap-3.5">
                    <div className="flex-shrink-0 w-8 h-8 bg-emerald-500 text-white rounded-full flex items-center justify-center font-bold text-sm">
                      {index + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-gray-900 mb-1">{stepTitle}</h3>
                      {stepDesc && <p className="text-sm text-gray-600 leading-relaxed">{stepDesc}</p>}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'checklist' && (
          <div className="space-y-3">
            <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-gray-900">
                  {t('rituals.checklist_progress', { done: completedCount, total: checklist.length })}
                </span>
                {completedCount > 0 && (
                  <button
                    type="button"
                    onClick={resetChecklist}
                    className="inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-rose-600"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {t('rituals.checklist_reset')}
                  </button>
                )}
              </div>
              <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <div className="space-y-2">
              {checklist.map((item) => {
                const done = checkedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleCheck(item.id)}
                    className={`w-full text-left flex items-start gap-3 p-3.5 rounded-xl border transition-colors ${
                      done
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-white border-gray-100 text-gray-800 hover:bg-gray-50'
                    }`}
                  >
                    {done ? (
                      <CheckSquare className="w-5 h-5 text-emerald-600 flex-shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-5 h-5 text-gray-400 flex-shrink-0 mt-0.5" />
                    )}
                    <span className={`text-sm leading-snug ${done ? 'line-through opacity-75' : ''}`}>
                      {pickLocalizedText(item.textRu, item.textCrh, i18n.language)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'duas' && (
          <div className="space-y-3">
            {duas.length === 0 ? (
              <div className="bg-white rounded-2xl p-6 border border-gray-100 text-center text-sm text-gray-500">
                {t('rituals.duas_empty')}
              </div>
            ) : (
              duas.map((dua) => {
                const title = pickLocalizedText(dua.titleRu, dua.titleCrh, i18n.language);
                const translit = pickLocalizedText(dua.translitRu, dua.translitCrh, i18n.language);
                const translation = pickLocalizedText(dua.translationRu, dua.translationCrh, i18n.language);
                const isSpeaking = speakingId === dua.id;
                const copyPayload = `${title}\n\n${dua.arabic}\n${translit}\n\n${translation}`;

                return (
                  <div key={dua.id} className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-gray-900">{title}</h3>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSpeakDua(dua.id, dua.arabic)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            isSpeaking
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-emerald-50 hover:text-emerald-700'
                          }`}
                          title={isSpeaking ? t('rituals.audio_stop') : t('rituals.audio_play')}
                        >
                          {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                          <span>{isSpeaking ? t('rituals.audio_stop') : t('rituals.audio_play')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyDua(copyPayload)}
                          aria-label={t('rituals.dua_copy')}
                          title={t('rituals.dua_copy')}
                          className="p-1.5 rounded-lg bg-gray-50 text-gray-700 border border-gray-200 hover:bg-emerald-50 hover:text-emerald-700 transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p
                      dir="rtl"
                      lang="ar"
                      className="text-2xl leading-loose text-right font-serif text-emerald-950 bg-emerald-50/70 rounded-xl p-3 border border-emerald-100"
                    >
                      {dua.arabic}
                    </p>
                    <p className="text-sm font-medium text-emerald-800 italic leading-relaxed">{translit}</p>
                    <p className="text-sm text-gray-700 leading-relaxed">{translation}</p>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Contextual link to Community Masters (PUB-15) */}
        {featureToggles.masters && masterCategories.length > 0 && (
          <Link
            to={`/masters?ritual=${encodeURIComponent(ritual.id)}`}
            className="flex items-center justify-between gap-3 bg-white rounded-2xl p-4 border border-emerald-200 shadow-sm hover:bg-emerald-50 transition-colors"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center flex-shrink-0">
                <Store className="w-5 h-5 text-emerald-700" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-sm text-gray-900">{t('rituals.masters_cta_title')}</p>
                <p className="text-xs text-gray-500">{t('rituals.masters_cta_desc')}</p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-emerald-600 flex-shrink-0" />
          </Link>
        )}

        {/* Review disclaimer */}
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="font-semibold text-amber-900 text-sm mb-1">{t('rituals.review_title')}</h3>
              <p className="text-xs text-amber-800 leading-relaxed">
                {ritual.meta
                  ? pickLocalizedText(ritual.meta.reviewedNoteRu, ritual.meta.reviewedNoteCrh, i18n.language)
                  : t('rituals.note_desc')}
              </p>
              <a
                href="mailto:support@oraza.ru"
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-900 underline mt-1.5"
              >
                <BookOpen className="w-3.5 h-3.5" />
                support@oraza.ru
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default RitualDetail;
