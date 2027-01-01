import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, Calendar, Plus, Edit, Bell, Users, ChevronRight, Search, Heart, Map, List, ExternalLink, Check, X, ShieldCheck, Camera, Flag } from 'lucide-react';
import { format } from 'date-fns';
import { getDateFnsLocale } from '../lib/dateLocales';
import { pickLocalizedText } from '../lib/crhTranslit';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { mutate } from 'swr';
import { useMeetings } from '../hooks/useMeetings';
import { useAuth } from '../hooks/useAuth';
import { useVillageCounts, VILLAGE_COUNTS_SWR_KEY } from '../hooks/useVillageCounts';
import { useSeoMeta } from '../hooks/useSeoMeta';
import { STATIC_SEO_ROUTES } from '../lib/seo';
import { MeetingRow, supabase } from '../lib/supabase';
import { getSafePaymentUrl, isValidOptionalPaymentUrl, normalizePaymentUrl } from '../lib/urlValidation';
import {
  CRIMEA_DISTRICTS,
  CrimeaDistrictId,
  CrimeanVillage,
  formatDistrictName,
  formatVillageDisplayName,
  getDistrictById,
  getVillageById,
  getYandexMapsVillageUrl,
  matchVillageByText,
  normalizeSearchText,
  searchVillages,
} from '../data/villages';
import CrimeaVillagesMap from '../components/CrimeaVillagesMap';
import VillagePickerDialog, { VillageSelection } from '../components/VillagePickerDialog';
import ReportIssueDialog from '../components/ReportIssueDialog';
import { VerifiedFundBadge, VerifiedOrganizerBadge, PhotoReportBadge } from '../components/TrustBadges';
import { toast } from 'sonner';
import { reachGoal } from '../lib/analytics';
import { Skeleton } from '../components/ui/Skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import { Button } from '../components/ui/button';

type FilterChip = 'all' | 'my_village' | 'verified' | 'with_reports';

function VillageMeetings() {
  const { t, i18n } = useTranslation();
  const seo = STATIC_SEO_ROUTES['/village-meetings'];
  useSeoMeta({ title: seo.title, description: seo.description, canonicalPath: seo.path, ogImage: seo.ogImage });
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, profile, refreshProfile } = useAuth();
  const { meetings, loading, toggleAttend, toggleSubscribe, addMeeting, updateMeeting, isGoing, isSubscribed } = useMeetings(user?.id ?? null);
  const { countsMap: villageCounts } = useVillageCounts();

  const dateLocale = getDateFnsLocale(i18n.language);

  const activeTab: 'list' | 'directory' = searchParams.get('tab') === 'directory' ? 'directory' : 'list';
  const urlVillageFilter = searchParams.get('village');

  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingOriginalUrl, setEditingOriginalUrl] = useState<string>('');
  const [editingWasVerified, setEditingWasVerified] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterChip, setFilterChip] = useState<FilterChip>('all');
  const [homeBannerDismissed, setHomeBannerDismissed] = useState(false);
  const [directoryQuery, setDirectoryQuery] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState<CrimeaDistrictId | 'all'>('all');
  const [visibleDirectoryCount, setVisibleDirectoryCount] = useState(40);
  const [selectedMapVillageId, setSelectedMapVillageId] = useState<string | null>(
    profile?.village_id ?? 'uskut'
  );
  useEffect(() => {
    setVisibleDirectoryCount(40);
  }, [directoryQuery, selectedDistrict]);
  const [showFormVillagePicker, setShowFormVillagePicker] = useState(false);
  const [showHomeVillagePicker, setShowHomeVillagePicker] = useState(false);
  const [showMissingVillageReport, setShowMissingVillageReport] = useState(false);

  const [form, setForm] = useState({
    village: '',
    village_crh: '',
    village_id: null as string | null,
    organizer: '',
    location: '',
    meeting_date: '',
    description: '',
    organizer_phone: '',
    fund_purpose: '',
    fund_goal: '',
    fund_cloudtips_url: '',
  });

  const homeVillage = useMemo(() => {
    if (profile?.village_id) return getVillageById(profile.village_id) ?? null;
    if (profile?.village) return matchVillageByText(profile.village) ?? null;
    return null;
  }, [profile?.village_id, profile?.village]);

  const homeVillageLabel = homeVillage
    ? formatVillageDisplayName(homeVillage, i18n.language)
    : profile?.village || null;

  // Map meeting counts by village_id (falling back to soft text match for older meetings)
  const meetingCountsByVillage = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of meetings) {
      const vid = m.village_id || matchVillageByText(m.village)?.id;
      if (vid) {
        map[vid] = (map[vid] ?? 0) + 1;
      }
    }
    return map;
  }, [meetings]);

  const homeMeetingsCount = useMemo(() => {
    if (!profile?.village_id && !profile?.village) return 0;
    const targetId = homeVillage?.id || profile?.village_id || null;
    const targetNameNorm = normalizeSearchText(profile?.village || '');
    return meetings.filter((m) => {
      if (targetId && (m.village_id === targetId || matchVillageByText(m.village)?.id === targetId)) {
        return true;
      }
      if (targetNameNorm && normalizeSearchText(m.village).includes(targetNameNorm)) {
        return true;
      }
      return false;
    }).length;
  }, [meetings, homeVillage, profile?.village_id, profile?.village]);

  const filteredDirectory = useMemo(
    () => searchVillages(directoryQuery, selectedDistrict),
    [directoryQuery, selectedDistrict]
  );

  const activeUrlVillage = urlVillageFilter ? getVillageById(urlVillageFilter) ?? null : null;

  const filteredMeetings = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    const homeId = homeVillage?.id || profile?.village_id || null;
    const homeNameNorm = normalizeSearchText(profile?.village || '');

    return meetings.filter((m) => {
      const linked = m.village_id ? getVillageById(m.village_id) : matchVillageByText(m.village);

      if (urlVillageFilter) {
        const matchesUrl =
          m.village_id === urlVillageFilter ||
          linked?.id === urlVillageFilter;
        if (!matchesUrl) return false;
      }

      if (filterChip === 'my_village') {
        const matchesHome =
          (homeId && (m.village_id === homeId || linked?.id === homeId)) ||
          (homeNameNorm && normalizeSearchText(m.village).includes(homeNameNorm));
        if (!matchesHome) return false;
      } else if (filterChip === 'verified') {
        if (!m.fund_verified) return false;
      } else if (filterChip === 'with_reports') {
        if (!m.photo_reports_count || m.photo_reports_count <= 0) return false;
      }

      if (!q) return true;
      const haystack = [
        m.village,
        m.village_crh ?? '',
        linked?.historicalRu ?? '',
        linked?.historicalCrh ?? '',
        linked?.nameRu ?? '',
        m.description ?? '',
        m.location ?? '',
        m.organizer,
      ]
        .map(normalizeSearchText)
        .join(' ');
      return haystack.includes(q);
    });
  }, [meetings, searchQuery, filterChip, urlVillageFilter, homeVillage, profile?.village_id, profile?.village]);

  const switchTab = (tab: 'list' | 'directory') => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'directory') {
      next.set('tab', 'directory');
      reachGoal('village_directory_opened');
    } else {
      next.delete('tab');
    }
    setSearchParams(next, { replace: true });
  };

  const setVillageFilter = (villageId: string | null) => {
    const next = new URLSearchParams(searchParams);
    next.delete('tab');
    if (villageId) {
      next.set('village', villageId);
    } else {
      next.delete('village');
    }
    setFilterChip('all');
    setSearchParams(next, { replace: true });
  };

  const handleSaveHomeVillage = async (selection: VillageSelection) => {
    if (!user) {
      navigate('/login');
      return;
    }
    const { error } = await supabase
      .from('profiles')
      .update({
        village: selection.villageRu,
        village_id: selection.villageId,
      })
      .eq('id', user.id);
    if (error) {
      toast.error(t('meetings.my_village_error'));
      return;
    }
    reachGoal('profile_village_set', { from_directory: Boolean(selection.villageId) });
    await Promise.all([
      refreshProfile(),
      mutate(VILLAGE_COUNTS_SWR_KEY),
      mutate((key) => typeof key === 'string' && key.startsWith('village_member_count:')),
    ]);
    toast.success(t('meetings.my_village_saved'));
  };

  const parseDateOnly = (dateStr: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
    return new Date(dateStr);
  };

  const handleCreateForVillage = (village: CrimeanVillage) => {
    if (!user) {
      navigate('/login');
      return;
    }
    setEditingId(null);
    setEditingOriginalUrl('');
    setEditingWasVerified(false);
    setForm({
      village: formatVillageDisplayName(village, 'ru'),
      village_crh: village.historicalCrh,
      village_id: village.id,
      organizer: '',
      location: '',
      meeting_date: '',
      description: '',
      organizer_phone: '',
      fund_purpose: '',
      fund_goal: '',
      fund_cloudtips_url: '',
    });
    setShowAdd(true);
  };

  const handleOpenNewMeeting = () => {
    if (!user) {
      navigate('/login');
      return;
    }
    setEditingId(null);
    setEditingOriginalUrl('');
    setEditingWasVerified(false);
    setForm({
      village: homeVillage ? formatVillageDisplayName(homeVillage, 'ru') : (profile?.village || ''),
      village_crh: homeVillage ? homeVillage.historicalCrh : (profile?.village || ''),
      village_id: homeVillage?.id ?? profile?.village_id ?? null,
      organizer: '',
      location: '',
      meeting_date: '',
      description: '',
      organizer_phone: '',
      fund_purpose: '',
      fund_goal: '',
      fund_cloudtips_url: '',
    });
    setShowAdd(true);
  };

  const handleAdd = async () => {
    if (!form.village || !form.meeting_date || !user) return;
    if (!isValidOptionalPaymentUrl(form.fund_cloudtips_url)) {
      toast.error(t('common.invalid_payment_url'));
      return;
    }
    const parsedGoal = form.fund_goal.trim() === '' ? null : Number(form.fund_goal);
    if (parsedGoal !== null && (!Number.isFinite(parsedGoal) || parsedGoal < 0)) {
      toast.error(t('meetings.save_error'));
      return;
    }
    setSubmitting(true);

    const data = {
      village: form.village,
      village_crh: form.village_crh || form.village,
      village_id: form.village_id,
      organizer: form.organizer || t('meetings.organizer_default'),
      location: form.location.trim() || null,
      meeting_date: form.meeting_date,
      description: form.description.trim() || null,
      organizer_phone: form.organizer_phone.trim() || null,
      fund_purpose: form.fund_purpose.trim() || null,
      fund_goal: parsedGoal,
      fund_cloudtips_url: normalizePaymentUrl(form.fund_cloudtips_url) || null,
      status: 'upcoming',
    };

    const result = editingId
      ? await updateMeeting(editingId, data)
      : await addMeeting(data as any, user.id);

    if (result?.error) {
      if (!editingId) toast.error(result.error.message);
      setSubmitting(false);
      return;
    }

    if (editingId) {
      toast.success(t('meetings.saved'));
    } else {
      reachGoal('meeting_created');
    }

    setSubmitting(false);
    setShowAdd(false);
    setEditingId(null);
    setEditingOriginalUrl('');
    setEditingWasVerified(false);
    setForm({
      village: '',
      village_crh: '',
      village_id: null,
      organizer: '',
      location: '',
      meeting_date: '',
      description: '',
      organizer_phone: '',
      fund_purpose: '',
      fund_goal: '',
      fund_cloudtips_url: '',
    });
  };

  const MeetingCard = ({ m }: { m: MeetingRow }) => {
    const going = isGoing(m.id);
    const subbed = isSubscribed(m.id);
    const safeFundUrl = getSafePaymentUrl(m.fund_cloudtips_url);
    const progress = m.fund_progress ?? (m.fund_goal && m.fund_current != null ? Math.round((m.fund_current / m.fund_goal) * 100) : null);
    const linked = getVillageById(m.village_id);
    const title = linked
      ? formatVillageDisplayName(linked, i18n.language)
      : pickLocalizedText(m.village, m.village_crh, i18n.language);

    return (
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <button onClick={() => navigate(`/meetings/${m.id}`)} className="w-full text-left p-4 hover:bg-gray-50 transition-colors">
          <div className="flex items-start justify-between mb-1.5 gap-2">
            <h3 className="font-semibold text-gray-800 flex-1 min-w-0">{title}</h3>
            <span className="bg-amber-100 text-amber-700 text-xs font-medium px-2 py-1 rounded whitespace-nowrap flex-shrink-0">
              {format(parseDateOnly(m.meeting_date), 'd MMMM', { locale: dateLocale })}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
            <span className="text-sm text-gray-500">{t('meetings.organizer')}: {m.organizer}</span>
            <VerifiedOrganizerBadge verified={m.organizer_verified} />
          </div>
          {m.location && (
            <div className="flex items-center gap-1 text-rose-500 text-sm mb-1">
              <MapPin className="w-3.5 h-3.5 flex-shrink-0" /><span>{m.location}</span>
            </div>
          )}
          {m.description && <p className="text-sm text-gray-500 line-clamp-2">{m.description}</p>}

          {(safeFundUrl || m.fund_verified || (m.photo_reports_count ?? 0) > 0) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {safeFundUrl && (
                <div className="flex items-center gap-1 text-[11px] font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                  <Heart className="w-3 h-3 text-rose-500 fill-rose-500" />
                  <span>{t('meetings.fund_active')}</span>
                </div>
              )}
              <VerifiedFundBadge verified={m.fund_verified} />
              <PhotoReportBadge count={m.photo_reports_count} />
            </div>
          )}

          {progress != null && (
            <div className="mt-2">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-gray-500">{m.fund_purpose}</span>
                <span className="font-semibold text-emerald-600">{progress}%</span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${Math.min(progress, 100)}%` }} />
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 mt-2 text-xs text-gray-400">
            <Users className="w-3.5 h-3.5" /><span>{t('meetings.attendees_count', { count: m.attendees_count ?? 0 })}</span>
            <ChevronRight className="w-3.5 h-3.5 ml-auto" />
          </div>
        </button>

        {/* Action bar */}
        <div className="px-4 pb-4 flex gap-2">
          {user?.id === m.author_id && (
            <button
              onClick={() => {
                setForm({
                  village: m.village,
                  village_crh: m.village_crh || m.village,
                  village_id: m.village_id ?? null,
                  organizer: m.organizer,
                  location: m.location || '',
                  meeting_date: m.meeting_date.split('T')[0],
                  description: m.description || '',
                  organizer_phone: m.organizer_phone || '',
                  fund_purpose: m.fund_purpose || '',
                  fund_goal: m.fund_goal?.toString() || '',
                  fund_cloudtips_url: m.fund_cloudtips_url || '',
                });
                setEditingId(m.id);
                setEditingOriginalUrl((m.fund_cloudtips_url || '').trim());
                setEditingWasVerified(Boolean(m.fund_verified));
                setShowAdd(true);
              }}
              title={t('common.edit')}
              aria-label={t('common.edit')}
              className="p-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition-colors"
            >
              <Edit className="w-4 h-4" />
            </button>
          )}
          {!m.meeting_time && user && (
            <button onClick={() => toggleSubscribe(m.id)}
              title={subbed ? t('meetings.unsubscribe') : t('meetings.subscribe')}
              className={`p-2.5 rounded-lg border transition-colors ${subbed ? 'bg-amber-50 border-amber-300 text-amber-600' : 'border-gray-200 text-gray-400 hover:bg-gray-50'}`}>
              <Bell className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={async () => {
              if (!user) {
                navigate('/login');
                return;
              }
              const ok = await toggleAttend(m.id);
              if (ok && !going) {
                reachGoal('meeting_attend_confirmed');
              }
            }}
            className={`flex-1 py-2.5 rounded-lg font-semibold text-sm transition-colors ${
              going ? 'bg-emerald-500 text-white' : user ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-gray-100 text-gray-400'
            }`}>
            {going ? t('meetings.i_am_going') : t('meetings.i_will_go')}
          </button>
          {safeFundUrl && (
            <a
              href={safeFundUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation();
                reachGoal('meeting_fund_click');
              }}
              className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-rose-500 text-white rounded-lg font-semibold text-sm hover:bg-rose-600 transition-colors"
            >
              <Heart className="w-4 h-4 fill-white" />
              {t('meetings.help')}
            </a>
          )}
        </div>
      </div>
    );
  };

  const showResetWarning =
    Boolean(editingId) &&
    editingWasVerified &&
    form.fund_cloudtips_url.trim() !== editingOriginalUrl;

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      {/* Sub-navigation: Meetings vs Villages Directory & Map */}
      <div className="px-4 pt-3">
        <div
          data-testid="koydeshler-subtabs"
          className="grid grid-cols-2 bg-white p-1 rounded-xl border border-gray-200 shadow-sm gap-1"
        >
          <button
            type="button"
            data-testid="koydeshler-tab-list"
            onClick={() => switchTab('list')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'list' ? 'bg-emerald-600 text-white' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <List className="w-4 h-4" />
            <span>{t('meetings.tab_list')}</span>
          </button>
          <button
            type="button"
            data-testid="koydeshler-tab-directory"
            onClick={() => switchTab('directory')}
            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
              activeTab === 'directory' ? 'bg-emerald-600 text-white' : 'text-gray-600 hover:bg-gray-50'
            }`}
          >
            <Map className="w-4 h-4" />
            <span>{t('meetings.tab_directory')}</span>
          </button>
        </div>
      </div>

      {activeTab === 'list' ? (
        <>
          {/* My village prompt card — hidden once the user already picked a homeland village */}
          {user && !homeVillageLabel && !homeBannerDismissed && (
            <div className="px-4 pt-3">
              <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3.5 flex items-start justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
                    <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{t('meetings.my_village_title')}</span>
                  </div>
                  <p className="text-xs text-emerald-900/80 mt-1">{t('meetings.my_village_empty')}</p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setShowHomeVillagePicker(true)}
                    className="bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-100 text-xs"
                  >
                    {t('meetings.my_village_choose')}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setHomeBannerDismissed(true)}
                    aria-label={t('common.close')}
                    title={t('common.close')}
                    className="p-1.5 rounded-lg text-emerald-600/70 hover:text-emerald-800 hover:bg-emerald-100 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Search & add */}
          <div className="p-4 pb-2 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder={t('meetings.search_placeholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              {user && (
                <button
                  onClick={handleOpenNewMeeting}
                  className="flex items-center justify-center gap-1 bg-emerald-500 text-white px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap hover:bg-emerald-600 transition-colors"
                >
                  <Plus className="w-4 h-4" />{t('meetings.add')}
                </button>
              )}
            </div>

            {activeUrlVillage && (
              <div className="inline-flex items-center gap-2 bg-emerald-600 text-white text-xs font-medium px-3 py-1.5 rounded-full">
                <span>
                  {t('meetings.active_village_filter', {
                    name: formatVillageDisplayName(activeUrlVillage, i18n.language),
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => setVillageFilter(null)}
                  className="hover:opacity-80"
                  aria-label={t('meetings.clear_filter')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Filter chips */}
            <div className="flex gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
              {([
                { id: 'all' as FilterChip, label: t('meetings.filter_all'), icon: null, show: true },
                {
                  id: 'my_village' as FilterChip,
                  label: homeVillage
                    ? `${formatVillageDisplayName(homeVillage, i18n.language).split(' (')[0]} (${homeMeetingsCount})`
                    : `${t('meetings.filter_my_village')} (${homeMeetingsCount})`,
                  icon: MapPin,
                  show: Boolean(homeVillageLabel),
                },
                { id: 'verified' as FilterChip, label: t('meetings.filter_verified'), icon: ShieldCheck, show: true },
                { id: 'with_reports' as FilterChip, label: t('meetings.filter_with_reports'), icon: Camera, show: true },
              ] as const)
                .filter((c) => c.show)
                .map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      if (urlVillageFilter) setVillageFilter(null);
                      setFilterChip(id);
                    }}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                      filterChip === id && !urlVillageFilter
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    {Icon && <Icon className="w-3.5 h-3.5" />}
                    <span>{label}</span>
                  </button>
                ))}
            </div>
          </div>

          <div className="p-4 pt-2 pb-24">
            <h2 className="text-lg font-bold text-gray-800 mb-3">{t('meetings.upcoming')}</h2>
            {loading ? (
              <div className="space-y-4">
                {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-48 w-full rounded-xl" />)}
              </div>
            ) : filteredMeetings.length === 0 ? (
              <div className="bg-white border border-dashed border-gray-200 rounded-xl p-12 text-center">
                <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Calendar className="w-8 h-8 text-gray-300" />
                </div>
                <p className="text-gray-800 font-semibold text-lg">{t('meetings.no_upcoming')}</p>
                <p className="text-gray-500 mt-2 max-w-[240px] mx-auto">
                  {t('meetings.no_upcoming_desc')}
                </p>
              </div>
            ) : (
              <div className="space-y-4">{filteredMeetings.map((m) => <MeetingCard key={m.id} m={m} />)}</div>
            )}

            {!user && (
              <div className="mt-4 bg-amber-50 border border-amber-200 rounded-xl p-4">
                <p className="text-sm text-amber-700">{t('meetings.login_prompt')}</p>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Directory & Interactive SVG Map */
        <div className="p-4 pb-24 space-y-4">
          <CrimeaVillagesMap
            selectedDistrict={selectedDistrict}
            selectedVillageId={selectedMapVillageId}
            homeVillageId={homeVillage?.id ?? profile?.village_id ?? null}
            villageCounts={villageCounts}
            meetingCounts={meetingCountsByVillage}
            canSetHomeVillage={Boolean(user)}
            onSelectVillage={(v) => {
              setSelectedMapVillageId(v.id);
              reachGoal('village_map_selected', { village_id: v.id });
            }}
            onSelectDistrict={setSelectedDistrict}
            onFilterMeetings={(v) => setVillageFilter(v.id)}
            onCreateMeeting={handleCreateForVillage}
            onSetHomeVillage={(v) =>
              handleSaveHomeVillage({
                villageId: v.id,
                villageRu: formatVillageDisplayName(v, 'ru'),
                villageCrh: v.historicalCrh,
              })
            }
          />

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-base font-bold text-gray-800">{t('meetings.directory_title')}</h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShowMissingVillageReport(true)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:text-amber-800 hover:underline"
                >
                  <Flag className="w-3.5 h-3.5" />
                  {t('villages.report_missing_btn')}
                </button>
                <span className="text-xs text-gray-500">
                  {t('meetings.directory_count', { count: filteredDirectory.length })}
                </span>
              </div>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <Input
                value={directoryQuery}
                onChange={(e) => setDirectoryQuery(e.target.value)}
                placeholder={t('villages.search_placeholder')}
                className="pl-9 pr-8 bg-white"
              />
              {directoryQuery && (
                <button
                  type="button"
                  onClick={() => setDirectoryQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  aria-label={t('common.close')}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1 hide-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedDistrict('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                  selectedDistrict === 'all'
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {t('villages.all_districts')}
              </button>
              {CRIMEA_DISTRICTS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDistrict(d.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border transition-colors ${
                    selectedDistrict === d.id
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {formatDistrictName(d, i18n.language)}
                </button>
              ))}
            </div>

            {filteredDirectory.length === 0 ? (
              <div className="bg-white rounded-xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500 space-y-3">
                <p>{t('meetings.directory_empty')}</p>
                <button
                  type="button"
                  onClick={() => setShowMissingVillageReport(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold hover:bg-amber-100 transition-colors"
                >
                  <Flag className="w-3.5 h-3.5" />
                  {t('villages.report_missing_btn')}
                </button>
              </div>
            ) : (
              <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {filteredDirectory.slice(0, visibleDirectoryCount).map((village) => {
                  const district = getDistrictById(village.districtId);
                  const members = villageCounts[village.id] ?? 0;
                  const mCount = meetingCountsByVillage[village.id] ?? 0;
                  const isHome = village.id === (homeVillage?.id ?? profile?.village_id);
                  return (
                    <div
                      key={village.id}
                      className={`bg-white rounded-xl border p-3.5 shadow-sm space-y-2 ${
                        selectedMapVillageId === village.id ? 'border-emerald-400 ring-1 ring-emerald-200' : 'border-gray-100'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMapVillageId(village.id);
                          reachGoal('village_map_selected', { village_id: village.id });
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="w-full text-left"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-gray-900">
                              {formatVillageDisplayName(village, i18n.language)}
                            </p>
                            {district && (
                              <p className="text-xs text-gray-500 mt-0.5">
                                {formatDistrictName(district, i18n.language)}
                              </p>
                            )}
                          </div>
                          {isHome && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 flex-shrink-0">
                              {t('meetings.my_village_badge')}
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3 h-3 text-emerald-600" />
                          {members}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-amber-600" />
                          {mCount}
                        </span>
                        <a
                          href={getYandexMapsVillageUrl(village)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-auto inline-flex items-center gap-1 text-emerald-700 hover:underline font-medium"
                        >
                          {t('meetings.yandex_maps_short')}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setVillageFilter(village.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-medium hover:bg-emerald-100"
                        >
                          {t('meetings.show_village_meetings')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCreateForVillage(village)}
                          className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-gray-700 text-xs font-medium hover:bg-gray-50"
                        >
                          {t('meetings.create_for_village')}
                        </button>
                        {user && !isHome && (
                          <button
                            type="button"
                            onClick={() =>
                              handleSaveHomeVillage({
                                villageId: village.id,
                                villageRu: formatVillageDisplayName(village, 'ru'),
                                villageCrh: village.historicalCrh,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 text-amber-800 text-xs font-medium hover:bg-amber-100"
                          >
                            <Check className="w-3 h-3" />
                            {t('meetings.make_my_village')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {filteredDirectory.length > visibleDirectoryCount && (
                <button
                  type="button"
                  onClick={() => setVisibleDirectoryCount((prev) => prev + 60)}
                  className="w-full py-2.5 px-4 rounded-xl bg-white border border-gray-200 hover:bg-emerald-50 hover:border-emerald-200 text-sm font-medium text-emerald-700 transition-colors"
                >
                  {t('meetings.show_more_villages', {
                    count: filteredDirectory.length - visibleDirectoryCount,
                  })}
                </button>
              )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Add/Edit Meeting Modal */}
      <Dialog
        open={showAdd}
        onOpenChange={(open) => {
          if (!open) {
            setShowAdd(false);
            setEditingId(null);
            setEditingOriginalUrl('');
            setEditingWasVerified(false);
          }
        }}
      >
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? t('meetings.edit_title') : t('meetings.new_title')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <Label>{t('meetings.village_label')}</Label>
              <button
                type="button"
                onClick={() => setShowFormVillagePicker(true)}
                className="w-full px-3 py-2.5 border border-gray-200 rounded-lg text-sm text-left flex items-center justify-between gap-2 hover:bg-gray-50"
              >
                <span className={form.village ? 'text-gray-900 font-medium truncate' : 'text-gray-400'}>
                  {(() => {
                    const v = getVillageById(form.village_id);
                    return v ? formatVillageDisplayName(v, i18n.language) : (form.village || t('meetings.pick_village_button'));
                  })()}
                </span>
                <MapPin className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              </button>
            </div>

            {[
              ['organizer', t('meetings.organizer_label'), t('meetings.organizer_default'), 'text'],
              ['organizer_phone', t('meetings.phone_label'), '+7 (978) 000-00-00', 'tel'],
              ['location', t('meetings.location_label'), t('meetings.location_placeholder'), 'text'],
              ['meeting_date', t('meetings.date_label'), '', 'date'],
              ['fund_purpose', t('meetings.fund_purpose_label'), t('meetings.fund_purpose_placeholder'), 'text'],
              ['fund_goal', t('meetings.fund_goal_label'), '500000', 'number'],
              ['fund_cloudtips_url', t('meetings.fund_cloudtips_label'), 'https://pay.cloudtips.ru/...', 'url'],
            ].map(([f, l, ph, t_field]) => (
              <div key={f} className="space-y-1">
                <Label>{l}</Label>
                <Input
                  type={t_field as string}
                  value={(form as any)[f]}
                  placeholder={ph as string}
                  className={f === 'organizer_phone' ? 'ym-disable-keys' : undefined}
                  onChange={(e) => {
                    let val = e.target.value;
                    if (f === 'organizer_phone') {
                      const x = val.replace(/\D/g, '').match(/(\d{0,1})(\d{0,3})(\d{0,3})(\d{0,2})(\d{0,2})/);
                      if (!x) return;
                      if (!x[2]) val = x[1] ? `+${x[1]}` : '';
                      else val = `+${x[1] || '7'} (${x[2]}${x[3] ? `) ${x[3]}` : ''}${x[4] ? `-${x[4]}` : ''}${x[5] ? `-${x[5]}` : ''}`;
                      if (val.length > 18) val = val.substring(0, 18);
                    }
                    setForm((prev: any) => ({ ...prev, [f]: val }));
                  }}
                />
                {f === 'fund_cloudtips_url' && showResetWarning && (
                  <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
                    {t('meetings.url_reset_warning')}
                  </p>
                )}
              </div>
            ))}
            <div className="space-y-1">
              <Label>{t('meetings.description_label')}</Label>
              <Textarea
                value={form.description}
                rows={3}
                onChange={(e) => setForm((prev: any) => ({ ...prev, description: e.target.value }))}
                className="resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleAdd} disabled={!form.village || !form.meeting_date || submitting} className="w-full">
              {submitting ? t('meetings.saving') : (editingId ? t('meetings.save_changes') : t('meetings.create_meeting'))}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <VillagePickerDialog
        open={showFormVillagePicker}
        onOpenChange={setShowFormVillagePicker}
        selectedVillageId={form.village_id}
        villageCounts={villageCounts}
        onSelect={(selection) =>
          setForm((prev) => ({
            ...prev,
            village: selection.villageRu,
            village_crh: selection.villageCrh,
            village_id: selection.villageId,
          }))
        }
      />

      <VillagePickerDialog
        open={showHomeVillagePicker}
        onOpenChange={setShowHomeVillagePicker}
        selectedVillageId={homeVillage?.id ?? profile?.village_id ?? null}
        villageCounts={villageCounts}
        onSelect={(selection) => handleSaveHomeVillage(selection)}
      />

      <ReportIssueDialog
        open={showMissingVillageReport}
        onOpenChange={setShowMissingVillageReport}
        targetType="village_data"
        targetId="directory_missing"
        targetLabel={directoryQuery.trim() || t('meetings.directory_title')}
      />
    </div>
  );
}

export default VillageMeetings;
