import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Settings, Bell, Shield, LogOut, ChevronRight, Globe, Heart, Star, Activity, Camera, CheckCheck, Loader2, Eye, EyeOff, MapPin, ImageDown } from 'lucide-react';
import { mutate } from 'swr';
import { useAuth } from '../hooks/useAuth';
import { useOwnSupportStats } from '../hooks/useSupportConfig';
import { useVillageCounts, useVillageMemberCount, VILLAGE_COUNTS_SWR_KEY } from '../hooks/useVillageCounts';
import { supabase } from '../lib/supabase';
import { useTranslation } from 'react-i18next';
import { Skeleton } from '../components/ui/Skeleton';
import { toast } from 'sonner';
import { reachGoal } from '../lib/analytics';
import { AppLanguage, normalizeAppLanguage } from '../lib/crhTranslit';
import { formatLocalizedNumber, formatShortDate } from '../lib/dateLocales';
import { formatVillageDisplayName, getVillageById } from '../data/villages';
import VillagePickerDialog, { VillageSelection } from '../components/VillagePickerDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../components/ui/dialog';
import { Button } from '../components/ui/button';

import { ICON_MAP, BADGE_COLORS } from '../lib/constants';

const ALLOWED_AVATAR_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024;

function Profile() {
  const navigate = useNavigate();
  const { user, profile, profileError, loading: authLoading, signOut, refreshProfile } = useAuth();
  const { stats: supportStats, toggleBadgeVisibility } = useOwnSupportStats(user?.id);
  const { countsMap: villageCounts } = useVillageCounts();
  const { count: homeVillageMembers } = useVillageMemberCount(profile?.village_id, profile?.village);
  const [savingPatronBadge, setSavingPatronBadge] = useState(false);
  const [showVillagePicker, setShowVillagePicker] = useState(false);
  const [savingVillage, setSavingVillage] = useState(false);
  const [showLogout, setShowLogout] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showNotifSettings, setShowNotifSettings] = useState(false);
  const [showSecurity, setShowSecurity] = useState(false);
  const { t, i18n } = useTranslation();
  const language = normalizeAppLanguage(i18n.language);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [newName, setNewName] = useState(profile?.name || '');
  const [newUsername, setNewUsername] = useState(profile?.username || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [telegramCode, setTelegramCode] = useState<string | null>(null);
  const [telegramLoading, setTelegramLoading] = useState(false);
  const [telegramLinked, setTelegramLinked] = useState(false);

  useEffect(() => {
    if (!isEditingName && profile) {
      setNewName(profile.name || '');
      setNewUsername(profile.username || '');
    }
  }, [profile, isEditingName]);

  useEffect(() => {
    if (!user) return;
    // Check if telegram is already linked
    supabase.from('telegram_users').select('telegram_id').eq('user_id', user.id).maybeSingle()
      .then(({ data }) => {
        setTelegramLinked(Boolean(data?.telegram_id));
      });
  }, [user]);

  const handleUnlinkTelegram = async () => {
    if (!user) return;
    if (!confirm(t('profile.telegram_unlink_confirm'))) return;
    
    setTelegramLoading(true);
    try {
      const { error } = await supabase
        .from('telegram_users')
        .delete()
        .eq('user_id', user.id);
      
      if (error) throw error;
      setTelegramLinked(false);
      setTelegramCode(null);
      toast.success(t('profile.telegram_unlinked'));
    } catch (error) {
      console.error('Error unlinking telegram:', error);
      toast.error(t('profile.error_unlink'));
    } finally {
      setTelegramLoading(false);
    }
  };

  const handleGenerateTelegramCode = async () => {
    if (!user) return;
    setTelegramLoading(true);
    try {
      const { data, error } = await supabase.rpc('generate_telegram_auth_code');
      if (error) throw error;
      setTelegramCode(data);
      reachGoal('telegram_code_generated');
    } catch (error) {
      console.error('Error generating telegram code:', error);
      toast.error(t('profile.error_generate'));
    } finally {
      setTelegramLoading(false);
    }
  };

  const handleUpdateProfile = async () => {
    if (!user) return;
    setSavingProfile(true);
    try {
      const trimmedUsername = newUsername.trim();
      // Validate username: only letters, numbers and underscores, 3-20 chars
      if (trimmedUsername && !/^[a-zA-Z0-9_]{3,20}$/.test(trimmedUsername)) {
        toast.error(t('profile.username_error'));
        return;
      }

      const { error } = await supabase
        .from('profiles')
        .update({ 
          name: newName.trim(),
          username: trimmedUsername.toLowerCase() || null
        })
        .eq('id', user.id);

      if (error) {
        if (error.code === '23505') {
          toast.error(t('profile.username_taken'));
        } else {
          throw error;
        }
      } else {
        setIsEditingName(false);
        await refreshProfile();
        toast.success(t('common.saved'));
      }
    } catch (error) {
      console.error('Error updating profile:', error);
      toast.error(t('profile.error_update'));
    } finally {
      setSavingProfile(false);
    }
  };

  const setLanguageState = async (lang: AppLanguage) => {
    await i18n.changeLanguage(lang);
    reachGoal('language_changed', { lang, source: 'profile' });
    if (user) {
      if (profile) {
        void mutate(`profile_${user.id}`, { ...profile, language: lang }, false);
      }
      try {
        const { error } = await supabase
          .from('profiles')
          .update({ language: lang })
          .eq('id', user.id);
        if (error) {
          console.error('Error updating language:', error);
        }
      } catch (error) {
        console.error('Error updating language:', error);
      }
    }
  };

  const handleSaveVillage = async (selection: VillageSelection | null) => {
    if (!user) return;
    setSavingVillage(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          village: selection ? selection.villageRu : null,
          village_id: selection ? selection.villageId : null,
        })
        .eq('id', user.id);
      if (error) throw error;
      reachGoal('profile_village_set', { from_directory: Boolean(selection?.villageId) });
      await Promise.all([
        refreshProfile(),
        mutate(VILLAGE_COUNTS_SWR_KEY),
        mutate((key) => typeof key === 'string' && key.startsWith('village_member_count:')),
      ]);
      toast.success(t('profile.home_village_saved'));
    } catch (error) {
      console.error('Error updating home village:', error);
      toast.error(t('profile.home_village_error'));
    } finally {
      setSavingVillage(false);
    }
  };
  
  const [stats, setStats] = useState({
    helpResponses: 0,
    helpRequests: 0,
    meetingsOrganized: 0,
    trustScore: 0,
    badges: [] as { id: string, name: string, icon: any, color: string, description: string }[]
  });

  useEffect(() => {
    if (!user) return;

    const fetchStats = async () => {
      try {
        // Fetch help responses
        const { count: responsesCount } = await supabase
          .from('help_responses')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', user.id);

        // Fetch help requests
        const { count: requestsCount } = await supabase
          .from('help_requests')
          .select('*', { count: 'exact', head: true })
          .eq('author_id', user.id);

        // Fetch meetings organized
        const { count: meetingsCount } = await supabase
          .from('meetings')
          .select('*', { count: 'exact', head: true })
          .eq('author_id', user.id);

        const rCount = responsesCount || 0;
        const reqCount = requestsCount || 0;
        const mCount = meetingsCount || 0;

        // Calculate Trust Score
        // Base score: 100
        // +10 for each response
        // +5 for each request created (active community member)
        // +20 for each meeting organized
        const calculatedTrustScore = 100 + (rCount * 10) + (reqCount * 5) + (mCount * 20);

        // Determine Badges: merge DB-persisted badges with calculated activity badges (dedup by id)
        const badgeMap = new Map<string, { id: string; name: string; icon: any; color: string; description: string }>();

        if (profile?.badges && Array.isArray(profile.badges)) {
          for (const b of profile.badges) {
            if (!b || !b.id) continue;
            badgeMap.set(b.id, {
              id: b.id,
              name:
                b.id === 'patron'
                  ? (typeof b.count === 'number' && b.count > 0
                      ? t('profile.badges_list.patron.name_with_count', { count: b.count })
                      : t('profile.badges_list.patron.name'))
                  : b.id === 'verified_organizer'
                    ? t('profile.badges_list.verified_organizer.name')
                    : (b.name || b.id),
              icon: ICON_MAP[b.icon || ''] || Shield,
              color: BADGE_COLORS[b.id] || 'text-gray-500 bg-gray-50 border-gray-200',
              description:
                b.id === 'patron'
                  ? t('profile.badges_list.patron.desc')
                  : b.id === 'verified_organizer'
                    ? t('profile.badges_list.verified_organizer.desc')
                    : (b.desc || b.description || '')
            });
          }
        }

        const activityBadges = [
          rCount >= 1
            ? {
                id: 'helper_1',
                name: t('profile.badges_list.helper_1.name'),
                icon: Heart,
                color: BADGE_COLORS['helper_1'],
                description: t('profile.badges_list.helper_1.desc')
              }
            : null,
          rCount >= 5
            ? {
                id: 'helper_5',
                name: t('profile.badges_list.helper_5.name'),
                icon: Shield,
                color: BADGE_COLORS['helper_5'],
                description: t('profile.badges_list.helper_5.desc')
              }
            : null,
          mCount >= 1
            ? {
                id: 'organizer',
                name: t('profile.badges_list.organizer.name'),
                icon: Star,
                color: BADGE_COLORS['organizer'],
                description: t('profile.badges_list.organizer.desc')
              }
            : null,
          reqCount >= 1
            ? {
                id: 'active',
                name: t('profile.badges_list.active.name'),
                icon: Activity,
                color: BADGE_COLORS['active'],
                description: t('profile.badges_list.active.desc')
              }
            : null,
        ];

        for (const ab of activityBadges) {
          if (ab && !badgeMap.has(ab.id)) {
            badgeMap.set(ab.id, ab);
          }
        }

        const finalBadges = Array.from(badgeMap.values());

        setStats({
          helpResponses: rCount,
          helpRequests: reqCount,
          meetingsOrganized: mCount,
          trustScore: profile?.trust_score || calculatedTrustScore,
          badges: finalBadges
        });
        setLoading(false);
      } catch (error) {
        console.error('Error fetching stats:', error);
        setLoading(false);
      }
    };

    fetchStats();
  }, [user, profile, t]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center px-4">
          <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <User className="w-8 h-8 text-emerald-600" />
          </div>
          <h2 className="text-xl font-bold text-gray-800 mb-2">{t('profile.not_logged_in')}</h2>
          <p className="text-gray-500 mb-6">{t('profile.login_prompt')}</p>
          <button onClick={() => navigate('/login')}
            className="bg-emerald-500 text-white px-6 py-3 rounded-xl font-medium hover:bg-emerald-600 transition-colors">
            {t('profile.login_button')}
          </button>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center px-4 space-y-4 max-w-sm">
          <div className="w-16 h-16 bg-rose-100 rounded-full flex items-center justify-center mx-auto">
            <User className="w-8 h-8 text-rose-600" />
          </div>
          <h2 className="text-xl font-bold text-gray-800">{t('profile.load_error')}</h2>
          {profileError && (
            <p className="text-xs text-gray-500 font-mono break-all bg-white border border-gray-200 rounded-lg px-3 py-2">
              {profileError}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
            <Button onClick={() => refreshProfile()} className="bg-emerald-500 hover:bg-emerald-600 text-white">
              {t('profile.retry')}
            </Button>
            <Button variant="outline" onClick={async () => { await signOut(); navigate('/'); }}>
              {t('profile.logout')}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const menuItems = [
    { icon: Settings, label: t('profile.settings'), action: () => setShowSettings(true) },
    { icon: Bell, label: t('profile.notifications'), action: () => setShowNotifSettings(true) },
    { icon: Shield, label: t('profile.security'), action: () => setShowSecurity(true) },
    { icon: Heart, label: t('profile.support'), action: () => navigate('/support') },
  ];

  const handleLogout = async () => {
    await signOut();
    navigate('/');
  };

  const handleAvatarUpload = async (file: File) => {
    if (!user) return;
    const fileExt = ALLOWED_AVATAR_MIME_TO_EXT[file.type];
    if (!fileExt) {
      toast.error(t('profile.avatar_invalid_type'));
      return;
    }
    if (file.size <= 0 || file.size > MAX_AVATAR_SIZE_BYTES) {
      toast.error(t('profile.avatar_too_large'));
      return;
    }
    setUploading(true);
    try {
      const fileName = `${user.id}-${crypto.randomUUID()}.${fileExt}`;
      const filePath = `avatars/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, file, { contentType: file.type, upsert: false });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl })
        .eq('id', user.id);

      if (updateError) throw updateError;

      await refreshProfile();
      toast.success(t('profile.avatar_updated'));
    } catch (error) {
      console.error('Error uploading avatar:', error);
      toast.error(t('profile.avatar_error'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      <div className="bg-white px-4 py-4 border-b border-gray-200">
        <h1 className="text-xl font-bold text-gray-800">{t('profile.title')}</h1>
      </div>

      {/* User Card */}
      <div className="p-4">
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <div className="flex items-center gap-4">
            <div className="relative group">
              <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center overflow-hidden">
                {loading ? <Skeleton className="w-full h-full" /> : profile.avatar_url ? (
                  <img src={profile.avatar_url} alt={profile.name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                ) : (
                  <User className="w-10 h-10 text-emerald-600" />
                )}
              </div>
              <label className="absolute bottom-0 right-0 w-7 h-7 bg-white border border-gray-200 rounded-full flex items-center justify-center cursor-pointer shadow-sm hover:bg-gray-50 transition-colors">
                <Camera className="w-4 h-4 text-gray-500" />
                <input type="file" className="hidden" accept="image/jpeg,image/png,image/webp" onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) handleAvatarUpload(file);
                }} disabled={uploading} />
              </label>
            </div>
            <div className="flex-1">
              {loading ? (
                <div className="space-y-2">
                  <Skeleton className="h-6 w-32" />
                  <Skeleton className="h-4 w-48" />
                </div>
              ) : isEditingName ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={t('profile.edit_name_placeholder')}
                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                  <div className="relative">
                    <span className="absolute left-3 top-2 text-gray-400 text-sm">@</span>
                    <input
                      type="text"
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder="username"
                      className="w-full pl-7 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={handleUpdateProfile}
                      disabled={savingProfile}
                      className="flex-1 bg-emerald-500 text-white py-1.5 rounded-lg text-xs font-medium disabled:opacity-50"
                    >
                      {savingProfile ? t('profile.saving') : t('common.save')}
                    </button>
                    <button
                      onClick={() => {
                        setIsEditingName(false);
                        setNewName(profile?.name || '');
                        setNewUsername(profile?.username || '');
                      }}
                      className="flex-1 bg-gray-100 text-gray-600 py-1.5 rounded-lg text-xs font-medium"
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-gray-800">{profile?.name || t('auth.user')}</h2>
                    <button onClick={() => setIsEditingName(true)} className="p-1 hover:bg-gray-100 rounded-full transition-colors">
                      <Settings className="w-4 h-4 text-gray-400" />
                    </button>
                  </div>
                  {profile?.username && (
                    <p className="text-emerald-600 text-sm font-medium">@{profile.username}</p>
                  )}
                  <p className="text-gray-500 text-xs">{user.email}</p>
                </>
              )}
              <span className={`inline-block mt-2 text-xs px-2 py-1 rounded ${
                profile?.role === 'admin' ? 'bg-purple-100 text-purple-700' : 'bg-emerald-100 text-emerald-700'
              }`}>
                {profile?.role === 'admin' ? t('profile.role_admin') : profile?.role === 'moderator' ? t('profile.role_moderator') : t('profile.role_user')}
              </span>
            </div>
          </div>

          <div className="mt-4 pt-4 border-t border-gray-100 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500">{t('profile.login_method')}</span>
              {loading ? <Skeleton className="h-4 w-16" /> : <span className="text-gray-700 capitalize">{profile?.provider}</span>}
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500">{t('profile.member_since')}</span>
              {loading || !profile ? <Skeleton className="h-4 w-24" /> : <span className="text-gray-700">{formatShortDate(profile.created_at, i18n.language)}</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Stats & Trust Score */}
      <div className="px-4 pb-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-gray-800">{t('profile.trust_score')}</h3>
            {loading ? <Skeleton className="h-6 w-12" /> : (
              <div className="flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2 py-1 rounded-lg font-bold">
                <Shield className="w-4 h-4" />
                {stats.trustScore}
              </div>
            )}
          </div>
          
          <div className="grid grid-cols-3 gap-3 mb-4">
            {[
              { label: t('admin.responses'), value: stats.helpResponses },
              { label: t('admin.stats_requests'), value: stats.helpRequests },
              { label: t('admin.stats_meetings'), value: stats.meetingsOrganized }
            ].map((s, i) => (
              <div key={i} className="bg-gray-50 rounded-lg p-3 text-center">
                {loading ? <Skeleton className="h-6 w-8 mx-auto mb-1" /> : <div className="text-xl font-bold text-gray-800">{s.value}</div>}
                <div className="text-xs text-gray-500">{s.label}</div>
              </div>
            ))}
          </div>

          {loading ? (
            <div className="flex gap-2">
              <Skeleton className="h-8 w-24 rounded-lg" />
              <Skeleton className="h-8 w-24 rounded-lg" />
            </div>
          ) : stats.badges.length > 0 && (
            <div>
              <h3 className="font-bold text-gray-800 mb-3 text-sm">{t('profile.badges')}</h3>
              <div className="flex flex-wrap gap-2">
                {stats.badges.map(badge => (
                  <div key={badge.id} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${badge.color}`} title={badge.description}>
                    <badge.icon className="w-4 h-4" />
                    <span className="text-xs font-medium">{badge.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Patrons Club Card (for active patrons or confirmed supporters) */}
      {(supportStats.is_patron || supportStats.confirmed_count > 0) && (
        <div className="px-4 pb-4">
          <div className="bg-amber-50 rounded-xl shadow-sm border border-amber-200 p-4">
            <div className="flex items-start gap-3 mb-3">
              <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <Heart className="w-5 h-5 text-amber-700" />
              </div>
              <div className="min-w-0">
                <h3 className="font-bold text-amber-950 text-sm">{t('profile.patron_club_title')}</h3>
                <p className="text-xs text-amber-800 mt-0.5">{t('profile.patron_club_desc')}</p>
                {supportStats.confirmed_count > 0 && (
                  <p className="text-xs font-semibold text-emerald-800 mt-1">
                    {t('support.confirmed_donations_label', { count: supportStats.confirmed_count })}
                  </p>
                )}
                {supportStats.tier_rub && (
                  <p className="text-xs font-medium text-amber-900 mt-1">
                    {t('profile.patron_tier_label', {
                      amount: formatLocalizedNumber(supportStats.tier_rub, i18n.language),
                    })}
                  </p>
                )}
              </div>
            </div>
            <div className="pt-3 border-t border-amber-200/70 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-medium text-amber-950">
                  {supportStats.show_badge ? (
                    <Eye className="w-4 h-4 text-amber-700 flex-shrink-0" />
                  ) : (
                    <EyeOff className="w-4 h-4 text-amber-700 flex-shrink-0" />
                  )}
                  <span>{t('profile.patron_badge_show')}</span>
                </div>
                <p className="text-xs text-amber-800 mt-0.5">{t('profile.patron_badge_hide_hint')}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={supportStats.show_badge}
                disabled={savingPatronBadge}
                onClick={async () => {
                  if (savingPatronBadge) return;
                  const nextVisible = !supportStats.show_badge;
                  setSavingPatronBadge(true);
                  const { error } = await toggleBadgeVisibility(nextVisible);
                  setSavingPatronBadge(false);
                  if (error) {
                    toast.error(t('profile.patron_badge_error'));
                    return;
                  }
                  reachGoal('patron_badge_toggled', { visible: nextVisible });
                  await refreshProfile();
                  toast.success(t('profile.patron_badge_updated'));
                }}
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
        </div>
      )}

      {/* Home Village (Koydeshler) */}
      <div className="px-4 pb-4">
        <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
          {(() => {
            const linkedVillage = getVillageById(profile.village_id);
            const villageLabel = linkedVillage
              ? formatVillageDisplayName(linkedVillage, i18n.language)
              : profile.village;
            return (
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center flex-shrink-0">
                      <MapPin className="w-5 h-5 text-emerald-600" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-gray-800 text-sm">{t('profile.home_village_title')}</h3>
                      {villageLabel ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                profile.village_id
                                  ? `/village-meetings?village=${encodeURIComponent(profile.village_id)}`
                                  : '/village-meetings'
                              )
                            }
                            className="text-sm font-semibold text-emerald-700 hover:underline mt-0.5 text-left"
                          >
                            {villageLabel}
                          </button>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {t('profile.home_village_members', { count: homeVillageMembers })}
                          </p>
                        </>
                      ) : (
                        <p className="text-xs text-gray-500 mt-0.5">{t('profile.home_village_empty')}</p>
                      )}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={savingVillage}
                    onClick={() => setShowVillagePicker(true)}
                    className="flex-shrink-0"
                  >
                    {profile.village || profile.village_id
                      ? t('profile.home_village_change')
                      : t('profile.home_village_choose')}
                  </Button>
                </div>

                {linkedVillage && (
                  <a
                    href={`/api/og?type=village&id=${encodeURIComponent(linkedVillage.id)}&download=1`}
                    download={`oraza-village-${linkedVillage.id}.png`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => reachGoal('village_card_shared', { village_id: linkedVillage.id, source: 'profile' })}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 transition-colors"
                  >
                    <ImageDown className="w-3.5 h-3.5" />
                    <span>{t('villages.download_card_btn')}</span>
                  </a>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Telegram Link Section */}
      <div className="px-4 pb-4">
        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100">
          <div className="flex items-center gap-4 mb-4">
            <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center">
              <Globe className="w-6 h-6 text-blue-500" />
            </div>
            <div>
              <h3 className="font-bold text-gray-800">{t('profile.telegram_bot')}</h3>
              <p className="text-xs text-gray-500">{t('profile.telegram_desc')}</p>
            </div>
          </div>

          {telegramLinked ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-600 bg-emerald-50 p-3 rounded-xl border border-emerald-100">
                <CheckCheck className="w-5 h-5" />
                <span className="text-sm font-medium">{t('profile.telegram_linked')}</span>
              </div>
              <button 
                onClick={handleUnlinkTelegram}
                disabled={telegramLoading}
                className="w-full py-2 text-xs text-rose-500 hover:text-rose-600 transition-colors font-medium"
              >
                {telegramLoading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : t('profile.telegram_unlink')}
              </button>
            </div>
          ) : telegramCode ? (
            <div className="space-y-4 ym-hide-content">
              <div className="bg-gray-50 p-4 rounded-xl border border-dashed border-gray-300 text-center">
                <p className="text-xs text-gray-500 mb-2">{t('profile.telegram_code_label')}</p>
                <p className="text-2xl font-mono font-bold tracking-widest text-gray-800">{telegramCode}</p>
                <p className="text-[10px] text-gray-400 mt-2 italic">{t('profile.telegram_code_expire')}</p>
              </div>
              <div className="space-y-2">
                <p className="text-xs text-gray-600 font-medium">{t('profile.telegram_how_to')}</p>
                <ol className="text-xs text-gray-500 space-y-1 list-decimal list-inside">
                  <li>{t('profile.telegram_step_1')} <a href={`https://t.me/OrazaAppBot?start=${encodeURIComponent(telegramCode)}`} target="_blank" rel="noopener noreferrer" className="text-blue-500 font-bold hover:underline">@OrazaAppBot</a></li>
                  <li>{t('profile.telegram_step_2')} <code className="bg-gray-100 px-1 rounded">/start {telegramCode}</code></li>
                </ol>
                <a
                  href={`https://t.me/OrazaAppBot?start=${encodeURIComponent(telegramCode)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 w-full inline-flex items-center justify-center bg-blue-500 text-white py-2.5 rounded-xl text-xs font-semibold hover:bg-blue-600 transition-colors"
                >
                  {t('profile.telegram_open_bot')}
                </a>
              </div>
              <button 
                onClick={() => setTelegramCode(null)}
                className="w-full py-2 text-sm text-gray-500 hover:text-gray-700 transition-colors"
              >
                {t('common.cancel')}
              </button>
            </div>
          ) : (
            <button 
              onClick={handleGenerateTelegramCode}
              disabled={telegramLoading}
              className="w-full bg-blue-500 text-white py-3 rounded-xl font-medium hover:bg-blue-600 transition-colors flex items-center justify-center gap-2"
            >
              {telegramLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : t('profile.telegram_bot')}
            </button>
          )}
        </div>
      </div>

      {/* Language */}
      <div className="px-4 pb-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-3">
            <Globe className="w-5 h-5 text-gray-400" />
            <span className="font-medium text-gray-800">{t('profile.language_label')}</span>
          </div>
          <div className="p-2">
            {([
              ['ru', t('profile.lang_ru')],
              ['crh-Cyrl', t('profile.lang_crh_cyrl')],
              ['crh-Latn', t('profile.lang_crh_latn')],
            ] as const).map(([lang, label]) => (
              <button key={lang} onClick={() => setLanguageState(lang)}
                className={`w-full flex items-center justify-between px-4 py-3 rounded-lg ${
                  language === lang ? 'bg-emerald-50 text-emerald-700 font-medium' : 'hover:bg-gray-50'
                }`}>
                <span>{label}</span>
                {language === lang && <div className="w-2 h-2 bg-emerald-500 rounded-full" />}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Menu */}
      <div className="px-4 pb-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          {menuItems.map((item, i) => (
            <button key={item.label} onClick={item.action}
              className={`w-full flex items-center justify-between px-4 py-4 hover:bg-gray-50 ${
                i !== menuItems.length - 1 ? 'border-b border-gray-100' : ''
              }`}>
              <div className="flex items-center gap-3">
                <item.icon className="w-5 h-5 text-gray-400" />
                <span className="text-gray-800">{item.label}</span>
              </div>
              <ChevronRight className="w-5 h-5 text-gray-400" />
            </button>
          ))}
        </div>
      </div>

      {(profile?.role === 'admin' || profile?.role === 'moderator') && (
        <div className="px-4 pb-4">
          <button onClick={() => navigate('/admin')}
            className="w-full bg-purple-500 text-white rounded-xl px-4 py-4 flex items-center justify-between hover:bg-purple-600 transition-colors">
            <div className="flex items-center gap-3">
              <Shield className="w-5 h-5" />
              <span className="font-medium">{profile?.role === 'admin' ? t('profile.admin_panel') : t('profile.moderator_panel')}</span>
            </div>
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}

      <div className="px-4 pb-20">
        <button onClick={() => setShowLogout(true)}
          className="w-full bg-rose-50 text-rose-600 rounded-xl px-4 py-4 flex items-center justify-center gap-2 hover:bg-rose-100 transition-colors">
          <LogOut className="w-5 h-5" />
          <span className="font-medium">{t('profile.logout')}</span>
        </button>
      </div>

      <Dialog open={showLogout} onOpenChange={setShowLogout}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-center">{t('profile.logout_confirm')}</DialogTitle>
            <DialogDescription className="text-center">{t('profile.logout_desc')}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2 sm:justify-end">
            <Button variant="outline" onClick={() => setShowLogout(false)} className="flex-1 sm:flex-none">
              {t('common.cancel')}
            </Button>
            <Button variant="destructive" onClick={handleLogout} className="flex-1 sm:flex-none">
              {t('profile.logout')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Settings Modal */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('profile.settings')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-gray-700">{t('profile.dark_mode')}</span>
              <button type="button" disabled className="w-11 h-6 bg-gray-200 rounded-full relative opacity-50 cursor-not-allowed">
                <span className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full" />
              </button>
            </div>
            <p className="text-xs text-gray-400">{t('profile.in_development')}</p>
          </div>
          <Button variant="secondary" onClick={() => setShowSettings(false)} className="w-full">
            {t('common.close')}
          </Button>
        </DialogContent>
      </Dialog>

      {/* Notifications Settings Modal */}
      <Dialog open={showNotifSettings} onOpenChange={setShowNotifSettings}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('profile.notifications')}</DialogTitle>
            <DialogDescription>{t('profile.manage_notifications_desc')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Button
              type="button"
              onClick={() => {
                setShowNotifSettings(false);
                navigate('/notifications');
              }}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {t('profile.open_notifications')}
            </Button>
            <Button variant="secondary" onClick={() => setShowNotifSettings(false)} className="w-full">
              {t('common.close')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Security Modal */}
      <Dialog open={showSecurity} onOpenChange={setShowSecurity}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('profile.security')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
              <p className="text-sm text-gray-500 mb-1">{t('profile.current_session')}</p>
              <p className="font-medium text-gray-800">{navigator.userAgent.split(' ')[0]} • {Intl.DateTimeFormat().resolvedOptions().timeZone}</p>
            </div>
            <div className="pt-2 border-t border-gray-100 space-y-2">
              <button
                type="button"
                onClick={() => { setShowSecurity(false); navigate('/privacy'); }}
                className="w-full py-2.5 px-3 border border-gray-200 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 flex items-center justify-between"
              >
                <span>{t('legal.privacy_title')}</span>
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </button>
              <button
                type="button"
                onClick={() => { setShowSecurity(false); navigate('/terms'); }}
                className="w-full py-2.5 px-3 border border-gray-200 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-50 flex items-center justify-between"
              >
                <span>{t('legal.terms_title')}</span>
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </button>
            </div>
          </div>
          <Button variant="secondary" onClick={() => setShowSecurity(false)} className="w-full">
            {t('common.close')}
          </Button>
        </DialogContent>
      </Dialog>

      <VillagePickerDialog
        open={showVillagePicker}
        onOpenChange={setShowVillagePicker}
        selectedVillageId={profile.village_id}
        villageCounts={villageCounts}
        allowClear={Boolean(profile.village || profile.village_id)}
        onSelect={(selection) => handleSaveVillage(selection)}
        onClear={() => handleSaveVillage(null)}
      />
    </div>
  );
}

export default Profile;
