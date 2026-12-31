import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Heart,
  ExternalLink,
  Copy,
  Check,
  MessageCircle,
  Mail,
  Share2,
  Globe,
  ShieldCheck,
  FileText,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Users,
  Sparkles,
  Info,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  buildSupportPayUrl,
  formatDonorCode,
  isCloudTipsUrl,
  normalizeProofUrl,
  normalizeSupportUrl,
} from '../lib/urlValidation';
import { reachGoal } from '../lib/analytics';
import { AppLanguage, normalizeAppLanguage, pickLocalizedText, toCrhScript } from '../lib/crhTranslit';
import { formatLocalizedNumber } from '../lib/dateLocales';
import { useAuth } from '../hooks/useAuth';
import { useSeoMeta } from '../hooks/useSeoMeta';
import { STATIC_SEO_ROUTES } from '../lib/seo';
import {
  useSupportConfig,
  useSupportReports,
  useActivePatronsCount,
  useOwnSupportStats,
} from '../hooks/useSupportConfig';

function getSafeTelegramChannelUrl(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' || parsed.hostname !== 't.me' || parsed.pathname.length <= 1) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

const TELEGRAM_CHANNEL_URL = getSafeTelegramChannelUrl(import.meta.env.VITE_TELEGRAM_CHANNEL_URL);

function formatRub(amount: number, lang: string): string {
  return formatLocalizedNumber(Math.max(0, Math.round(amount)), lang);
}

const RU_TO_CRH_MONTHS: Array<[RegExp, string]> = [
  [/январь|января/gi, 'Yanvar'],
  [/февраль|февраля/gi, 'Fevral'],
  [/март|марта/gi, 'Mart'],
  [/апрель|апреля/gi, 'Aprel'],
  [/май|мая/gi, 'Mayıs'],
  [/июнь|июня/gi, 'İyün'],
  [/июль|июля/gi, 'İyül'],
  [/август|августа/gi, 'Avgust'],
  [/сентябрь|сентября/gi, 'Sentâbr'],
  [/октябрь|октября/gi, 'Oktâbr'],
  [/ноябрь|ноября/gi, 'Noyabr'],
  [/декабрь|декабря/gi, 'Dekabr'],
];

function localizeMonthLabel(label: string, appLang: AppLanguage): string {
  if (appLang === 'ru') return label;
  if (appLang === 'crh-Cyrl') {
    const withMay = label.replace(/май|мая/gi, 'Майыс');
    return toCrhScript(withMay, 'cyrl');
  }
  let result = label;
  for (const [pattern, crhName] of RU_TO_CRH_MONTHS) {
    result = result.replace(pattern, crhName);
  }
  return toCrhScript(result, 'latn');
}

function Support() {
  const { t, i18n } = useTranslation();
  const seo = STATIC_SEO_ROUTES['/support'];
  useSeoMeta({ title: seo.title, description: seo.description, canonicalPath: seo.path, ogImage: seo.ogImage });
  const navigate = useNavigate();
  const { user, refreshProfile } = useAuth();
  const appLang = normalizeAppLanguage(i18n.language);

  const { config, loading: configLoading } = useSupportConfig();
  const { reports, loading: reportsLoading } = useSupportReports(false);
  const { count: dbPatronsCount } = useActivePatronsCount();
  const { stats: supportStats, toggleBadgeVisibility } = useOwnSupportStats(user?.id);

  const [mode, setMode] = useState<'once' | 'monthly'>('once');
  const [selectedAmount, setSelectedAmount] = useState<number | 'custom'>(300);
  const [copied, setCopied] = useState(false);
  const [donorCodeCopied, setDonorCodeCopied] = useState(false);
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);
  const [savingBadge, setSavingBadge] = useState(false);

  const safeOneTimeUrl =
    normalizeSupportUrl(config.oneTimeUrl) ?? 'https://pay.cloudtips.ru/p/8a27e9ab';
  const safeRecurringUrl = normalizeSupportUrl(config.recurringUrl);
  const safeDiasporaUrl = normalizeSupportUrl(config.diasporaUrl);

  const activePayUrl = mode === 'monthly' && safeRecurringUrl ? safeRecurringUrl : safeOneTimeUrl;
  const activeChannel: 'one_time' | 'recurring' =
    mode === 'monthly' && safeRecurringUrl ? 'recurring' : 'one_time';
  const showRecurringPendingNote = mode === 'monthly' && !safeRecurringUrl;
  const donorCode = supportStats.donor_code || formatDonorCode(user?.id);
  const isCloudTips = isCloudTipsUrl(activePayUrl);
  const checkoutPayUrl = buildSupportPayUrl(activePayUrl, {
    amountRub: selectedAmount === 'custom' ? null : selectedAmount,
    invoiceId: donorCode,
  });

  const progressPercent =
    config.monthlyGoalRub > 0
      ? Math.min(100, Math.round((config.currentMonthRub / config.monthlyGoalRub) * 100))
      : 0;
  const patronsCount = Math.max(config.activePatronsCount, dbPatronsCount);

  const handleModeChange = (nextMode: 'once' | 'monthly') => {
    setMode(nextMode);
    reachGoal('support_mode_switch', { mode: nextMode });
  };

  const handleAmountSelect = (value: number | 'custom') => {
    setSelectedAmount(value);
    reachGoal('support_amount_selected', {
      amount: value === 'custom' ? 'custom' : value,
      mode,
    });
  };

  const handlePayClick = () => {
    reachGoal('support_pay_click', {
      mode,
      amount: selectedAmount === 'custom' ? 0 : selectedAmount,
      channel: activeChannel,
    });
    window.open(checkoutPayUrl, '_blank', 'noopener,noreferrer');
  };

  const handleDiasporaClick = () => {
    if (!safeDiasporaUrl) return;
    reachGoal('support_diaspora_click', {
      mode,
      amount: selectedAmount === 'custom' ? 0 : selectedAmount,
    });
    window.open(safeDiasporaUrl, '_blank', 'noopener,noreferrer');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(checkoutPayUrl);
      reachGoal('support_copy_link');
      setCopied(true);
      toast.success(t('support.link_copied'));
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t('support.copy_error'));
    }
  };

  const handleCopyDonorCode = async () => {
    if (!donorCode) return;
    try {
      await navigator.clipboard.writeText(donorCode);
      reachGoal('support_donor_code_copied');
      setDonorCodeCopied(true);
      toast.success(t('support.donor_code_copied'));
      setTimeout(() => setDonorCodeCopied(false), 2000);
    } catch {
      toast.error(t('support.copy_error'));
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.origin;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'ORAZA',
          text: 'ORAZA — расписание намазов, этно-календарь, взаимопомощь и встречи сёл.',
          url: shareUrl,
        });
        return;
      } catch {
        // User canceled share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success(t('support.share_copied'));
    } catch {
      toast.error(t('support.copy_error'));
    }
  };

  const handleToggleBadge = async () => {
    if (!user || savingBadge) return;
    const nextVisible = !supportStats.show_badge;
    setSavingBadge(true);
    const { error } = await toggleBadgeVisibility(nextVisible);
    setSavingBadge(false);
    if (error) {
      toast.error(t('profile.patron_badge_error'));
      return;
    }
    reachGoal('patron_badge_toggled', { visible: nextVisible });
    await refreshProfile();
    toast.success(t('profile.patron_badge_updated'));
  };

  const handleToggleReport = (reportId: string, periodCode: string) => {
    const next = expandedReportId === reportId ? null : reportId;
    setExpandedReportId(next);
    if (next) {
      reachGoal('support_report_opened', { period: periodCode });
    }
  };

  const presetAmounts = config.presetAmounts.length > 0 ? config.presetAmounts : [150, 300, 500, 1000];
  const ctaLabel =
    mode === 'monthly'
      ? safeRecurringUrl
        ? t('support.pay_cta_monthly')
        : t('support.pay_cta_via_cloudtips')
      : t('support.pay_cta_once');

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      <div className="bg-white px-4 py-4 border-b border-gray-200 sticky top-0 z-10">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="text-sm text-gray-600 hover:text-gray-900 mb-1.5 inline-flex items-center gap-1"
        >
          ← {t('support.back')}
        </button>
        <h1 className="text-xl font-bold text-gray-900">{t('support.title')}</h1>
      </div>

      <div className="p-4 pb-24 space-y-5">
        {/* Hero */}
        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 rounded-2xl p-6 text-white shadow-md relative overflow-hidden">
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm text-xs font-medium text-emerald-50 mb-4">
              <Sparkles className="w-3.5 h-3.5" />
              {t('support.hero_badge')}
            </span>
            <h2 className="text-2xl font-bold mb-2">{t('support.hero_title')}</h2>
            <p className="text-sm text-emerald-50/95 leading-relaxed">{t('support.hero_desc')}</p>
          </div>
          <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-2xl" />
        </div>

        {/* Active patron / confirmed donations control card */}
        {(supportStats.is_patron || supportStats.confirmed_count > 0) && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 shadow-sm">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <Heart className="w-5 h-5 text-amber-700" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-semibold text-amber-950 text-sm">{t('support.patron_active_title')}</h3>
                <p className="text-xs text-amber-800 mt-0.5">{t('support.patron_active_desc')}</p>
                {supportStats.confirmed_count > 0 && (
                  <p className="text-xs font-semibold text-emerald-800 mt-1">
                    {t('support.confirmed_donations_label', { count: supportStats.confirmed_count })}
                  </p>
                )}
                {supportStats.tier_rub && (
                  <p className="text-xs font-medium text-amber-900 mt-1">
                    {t('profile.patron_tier_label', { amount: formatRub(supportStats.tier_rub, appLang) })}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-amber-200/70 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-medium text-amber-950">
                  {supportStats.show_badge ? (
                    <Eye className="w-4 h-4 text-amber-700 flex-shrink-0" />
                  ) : (
                    <EyeOff className="w-4 h-4 text-amber-700 flex-shrink-0" />
                  )}
                  <span>{t('support.patron_badge_toggle')}</span>
                </div>
                <p className="text-xs text-amber-800 mt-0.5">{t('support.patron_badge_hint')}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={supportStats.show_badge}
                onClick={handleToggleBadge}
                disabled={savingBadge}
                className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-60 ${
                  supportStats.show_badge ? 'bg-emerald-600' : 'bg-amber-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    supportStats.show_badge ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>
        )}

        {/* Monthly operational goal + budget */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="font-semibold text-gray-900">{t('support.goal_title')}</h3>
              <p className="text-xs text-gray-500">{localizeMonthLabel(config.currentMonthLabel, appLang)}</p>
            </div>
            {patronsCount > 0 && (
              <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">
                <Users className="w-3.5 h-3.5" />
                {t('support.patrons_count', { count: patronsCount })}
              </span>
            )}
          </div>

          {configLoading ? (
            <div className="space-y-2 animate-pulse">
              <div className="h-7 w-40 bg-gray-100 rounded" />
              <div className="h-3 w-full bg-gray-100 rounded-full" />
            </div>
          ) : (
            <>
              <div className="flex items-baseline justify-between gap-2 mb-2">
                <div className="flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-2xl font-bold text-gray-900">
                    {formatRub(config.currentMonthRub, appLang)} ₽
                  </span>
                  <span className="text-sm text-gray-500">
                    {t('support.goal_of', { goal: formatRub(config.monthlyGoalRub, appLang) })}
                  </span>
                </div>
                <span className="text-xs font-semibold text-emerald-700">
                  {t('support.goal_funded', { percent: progressPercent })}
                </span>
              </div>
              <div className="h-2.5 w-full bg-gray-100 rounded-full overflow-hidden mb-5">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </>
          )}

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2.5">
              {t('support.budget_title')}
            </h4>
            <ul className="space-y-2">
              {config.budgetItems.map((item) => {
                const localizedTitle = pickLocalizedText(item.title, item.title_crh, appLang);
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-2 border-b border-gray-50 last:border-0 text-sm"
                  >
                    <span className="text-gray-700">{localizedTitle}</span>
                    <span className="font-semibold text-gray-900 whitespace-nowrap">
                      {formatRub(item.amountRub, appLang)} ₽
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Interactive Support Card */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
              {t('support.mode_label')}
            </p>
            <div className="grid grid-cols-2 p-1 bg-gray-100 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => handleModeChange('once')}
                className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'once'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {t('support.mode_once')}
              </button>
              <button
                type="button"
                onClick={() => handleModeChange('monthly')}
                className={`py-2.5 px-3 rounded-lg text-sm font-semibold transition-colors ${
                  mode === 'monthly'
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {t('support.mode_monthly')}
              </button>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">
              {t('support.amount_label')}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-2">
              {presetAmounts.map((amount) => {
                const isSelected = selectedAmount === amount;
                const isPopular = amount === 300;
                return (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => handleAmountSelect(amount)}
                    className={`relative py-3 px-2 rounded-xl border text-center transition-colors ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-800 font-bold'
                        : 'border-gray-200 bg-white text-gray-800 hover:border-emerald-200 font-semibold'
                    }`}
                  >
                    {isPopular && (
                      <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 bg-emerald-600 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap">
                        {t('support.popular_badge')}
                      </span>
                    )}
                    <span className="text-sm">{formatRub(amount, appLang)} ₽</span>
                    {mode === 'monthly' && (
                      <span className="block text-[10px] text-gray-500 font-normal">
                        {t('support.per_month_short')}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => handleAmountSelect('custom')}
              className={`w-full py-2.5 px-3 rounded-xl border text-sm font-medium transition-colors ${
                selectedAmount === 'custom'
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                  : 'border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100'
              }`}
            >
              {t('support.custom_amount')}
            </button>
          </div>

          {showRecurringPendingNote && (
            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
              <Info className="w-4 h-4 text-amber-600 mt-0.5 flex-shrink-0" />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold mb-0.5">{t('support.recurring_pending_title')}</p>
                <p>{t('support.recurring_pending_desc')}</p>
              </div>
            </div>
          )}

          <p className="text-xs text-gray-500">
            {selectedAmount === 'custom'
              ? t('support.amount_custom_hint')
              : isCloudTips
                ? t('support.amount_hint_cloudtips', { amount: formatRub(selectedAmount, appLang) })
                : t('support.amount_hint_external', { amount: formatRub(selectedAmount, appLang) })}
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handlePayClick}
              className="flex-1 bg-emerald-600 text-white font-semibold py-3.5 px-4 rounded-xl hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2 shadow-sm active:scale-[0.99]"
            >
              <Heart className="w-5 h-5" />
              <span>{ctaLabel}</span>
              <ExternalLink className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleCopy}
              aria-label={t('support.copy_link')}
              title={t('support.copy_link')}
              className="px-4 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors flex items-center justify-center"
            >
              {copied ? (
                <Check className="w-5 h-5 text-emerald-600" />
              ) : (
                <Copy className="w-5 h-5 text-gray-500" />
              )}
            </button>
          </div>

          {user && donorCode && (
            <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                    {t('support.donor_code_title')}
                  </p>
                  <p className="font-mono text-base font-bold text-gray-900 tracking-wide mt-0.5">
                    {donorCode}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyDonorCode}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 transition-colors flex-shrink-0"
                >
                  {donorCodeCopied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{t('support.donor_code_copy')}</span>
                </button>
              </div>
              <p className="text-[11px] text-gray-600 leading-relaxed">
                {t('support.donor_code_hint')}
              </p>
            </div>
          )}

          <div className="flex items-start gap-2.5 pt-3 border-t border-gray-100 text-xs text-gray-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
            <div>
              <span className="font-medium text-gray-700">{t('support.badge_note_title')}. </span>
              {t('support.badge_note_desc')}
            </div>
          </div>
        </div>

        {/* Diaspora channel (only shown when configured) */}
        {safeDiasporaUrl && (
          <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-5 shadow-sm">
            <div className="flex items-start gap-3 mb-3">
              <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <Globe className="w-5 h-5 text-indigo-700" />
              </div>
              <div>
                <h3 className="font-semibold text-indigo-950">{t('support.diaspora_title')}</h3>
                <p className="text-xs text-indigo-800 mt-0.5">{t('support.diaspora_desc')}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDiasporaClick}
              className="w-full bg-indigo-600 text-white font-semibold py-3 rounded-xl hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2 text-sm"
            >
              <span>{t('support.diaspora_cta')}</span>
              <ExternalLink className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Quarterly reports */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center flex-shrink-0">
              <FileText className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">{t('support.reports_title')}</h3>
              <p className="text-xs text-gray-500 mt-0.5">{t('support.reports_subtitle')}</p>
            </div>
          </div>

          {reportsLoading ? (
            <div className="h-20 bg-gray-100 rounded-xl animate-pulse" />
          ) : reports.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-200 bg-gray-50 p-4 text-center">
              <p className="text-sm font-medium text-gray-800 mb-1">
                {t('support.reports_empty_title')}
              </p>
              <p className="text-xs text-gray-500 leading-relaxed">
                {t('support.reports_empty_desc')}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((report) => {
                const isExpanded = expandedReportId === report.id;
                const title = pickLocalizedText(report.title, report.title_crh, appLang);
                const summary = pickLocalizedText(report.summary, report.summary_crh, appLang);
                const safeProofUrl = normalizeProofUrl(report.proof_url);

                return (
                  <div key={report.id} className="border border-gray-200 rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => handleToggleReport(report.id, report.period_code)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-gray-50 transition-colors"
                    >
                      <div className="min-w-0">
                        <span className="inline-block text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full mb-1">
                          {report.period_code}
                        </span>
                        <p className="font-semibold text-gray-900 text-sm truncate">{title}</p>
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-500 mt-1">
                          <span>
                            {t('support.report_collected')}:{' '}
                            <strong className="text-gray-800">
                              {formatRub(report.collected_rub, appLang)} ₽
                            </strong>
                          </span>
                          <span>
                            {t('support.report_spent')}:{' '}
                            <strong className="text-gray-800">
                              {formatRub(report.spent_rub, appLang)} ₽
                            </strong>
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 text-xs text-gray-500 flex-shrink-0">
                        <span className="hidden sm:inline">
                          {isExpanded ? t('support.report_hide_details') : t('support.report_show_details')}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="px-4 pb-4 pt-2 border-t border-gray-100 bg-gray-50/70 space-y-3">
                        {summary && (
                          <p className="text-xs text-gray-700 leading-relaxed whitespace-pre-line">
                            {summary}
                          </p>
                        )}
                        {report.breakdown.length > 0 && (
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 mb-1.5">
                              {t('support.report_breakdown')}
                            </p>
                            <ul className="space-y-1.5">
                              {report.breakdown.map((entry, idx) => (
                                <li
                                  key={`${report.id}-${idx}`}
                                  className="flex items-center justify-between gap-2 text-xs"
                                >
                                  <span className="text-gray-700">
                                    {pickLocalizedText(entry.label, entry.label_crh, appLang)}
                                  </span>
                                  <span className="font-semibold text-gray-900 whitespace-nowrap">
                                    {formatRub(entry.amountRub, appLang)} ₽
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {safeProofUrl && (
                          <a
                            href={safeProofUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
                          >
                            <span>{t('support.report_proof_link')}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Ethical principles */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <h3 className="font-semibold text-gray-900 mb-3">{t('support.principles_title')}</h3>
          <ul className="space-y-2.5 text-sm text-gray-600">
            {[
              t('support.principle_no_ads'),
              t('support.principle_no_paywall'),
              t('support.principle_zero_fee'),
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Other ways to help */}
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
          <h3 className="font-semibold text-gray-900 mb-3">{t('support.other_ways_title')}</h3>
          <div className="space-y-3">
            {TELEGRAM_CHANNEL_URL && (
              <a
                href={TELEGRAM_CHANNEL_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 p-3 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
              >
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <MessageCircle className="w-5 h-5 text-blue-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-800">{t('support.telegram_channel')}</p>
                  <p className="text-xs text-gray-500">{t('support.telegram_channel_desc')}</p>
                </div>
                <ExternalLink className="w-4 h-4 text-gray-400 flex-shrink-0" />
              </a>
            )}
            <button
              type="button"
              onClick={handleShare}
              className="w-full flex items-center gap-3 p-3 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors text-left"
            >
              <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <Share2 className="w-5 h-5 text-indigo-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-800">{t('support.share')}</p>
                <p className="text-xs text-gray-500">{t('support.share_desc')}</p>
              </div>
            </button>
            <a
              href="mailto:support@oraza.ru"
              className="flex items-center gap-3 p-3 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors"
            >
              <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center flex-shrink-0">
                <Mail className="w-5 h-5 text-amber-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-gray-800">{t('support.contact_us')}</p>
                <p className="text-xs text-gray-500">support@oraza.ru</p>
              </div>
              <ExternalLink className="w-4 h-4 text-gray-400 flex-shrink-0" />
            </a>
          </div>
        </div>

        <div className="pt-2 text-center">
          <p className="text-gray-500 text-sm">{t('support.thanks_ru')} 🙏</p>
          <p className="text-gray-400 text-xs mt-1">{t('support.thanks_crh')} 🙏</p>
        </div>
      </div>
    </div>
  );
}

export default Support;
