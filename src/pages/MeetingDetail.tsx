import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate } from 'react-router-dom';
import { ChevronLeft, MapPin, Calendar, Users, Bell, BellOff, Heart, ExternalLink, Phone, Mail, Check, Edit, Copy, MessageCircle, Share2 } from 'lucide-react';
import { format } from 'date-fns';
import { getDateFnsLocale, formatLocalizedNumber } from '../lib/dateLocales';
import { pickLocalizedText } from '../lib/crhTranslit';
import { formatDistrictName, formatVillageDisplayName, getDistrictById, getVillageById, getYandexMapsVillageUrl, matchVillageByText } from '../data/villages';
import { useMeetingDetail, useMeetings } from '../hooks/useMeetings';
import { useAuth } from '../hooks/useAuth';
import { useSeoMeta } from '../hooks/useSeoMeta';
import { SITE_ORIGIN } from '../lib/seo';
import { supabase } from '../lib/supabase';
import { getSafePaymentUrl, isValidOptionalPaymentUrl, normalizePaymentUrl } from '../lib/urlValidation';
import { toast } from 'sonner';
import { reachGoal } from '../lib/analytics';
import CommentsThread from '../components/CommentsThread';
import { VerifiedFundBadge, VerifiedOrganizerBadge } from '../components/TrustBadges';
import FundPhotoReportsSection from '../components/FundPhotoReportsSection';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';

function MeetingDetail() {
  const { t, i18n } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { meeting, participants, loading } = useMeetingDetail(id);
  const { toggleAttend, toggleSubscribe, updateMeeting, isGoing, isSubscribed } = useMeetings(user?.id);

  const meetingSeo = useMemo(() => {
    if (!meeting) return null;
    const villageName = meeting.village || 'Встреча села';
    const descParts = [
      meeting.meeting_date ? `Дата: ${meeting.meeting_date}` : '',
      meeting.location ? `Место: ${meeting.location}` : '',
      meeting.description || '',
    ].filter(Boolean);
    return {
      title: `${villageName} — встреча односельчан | Койдешлер · ORAZA`,
      description: descParts.join('. ') || 'Встреча односельчан на платформе ORAZA.',
      canonicalPath: `/meetings/${meeting.id}`,
      ogImage: `${SITE_ORIGIN}/api/og?type=meeting&id=${encodeURIComponent(meeting.id)}`,
      ogType: 'article' as const,
    };
  }, [meeting]);
  useSeoMeta(meetingSeo);

  const dateLocale = getDateFnsLocale(i18n.language);
  const [copied, setCopied] = useState(false);
  const [editingFund, setEditingFund] = useState(false);
  const [fundForm, setFundForm] = useState({ fund_current: 0, fund_cloudtips_url: '', fund_instructions: '' });
  const [showReportModal, setShowReportModal] = useState<{ type: 'comment', id: string } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const parseDateOnly = (dateStr: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
    if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
    return new Date(dateStr);
  };

  const handleReport = async () => {
    if (!showReportModal || !user || !reportReason.trim()) return;
    setSubmitting(true);
    try {
      const { error } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_type: showReportModal.type,
        target_id: showReportModal.id,
        reason: reportReason.trim(),
        status: 'pending'
      });
      if (error) {
        toast.error(error.message || t('common.error'));
        return;
      }
      toast.success(t('meetings.report_success'));
      setShowReportModal(null);
      setReportReason('');
    } finally {
      setSubmitting(false);
    }
  };

  const going = id ? isGoing(id) : false;
  const subscribed = id ? isSubscribed(id) : false;
  const isOrganizer = user && meeting && meeting.author_id === user.id;
  const isStaff = profile?.role === 'admin' || profile?.role === 'moderator';
  const canEdit = Boolean(isOrganizer || isStaff);
  const safeFundUrl = getSafePaymentUrl(meeting?.fund_cloudtips_url);

  const handleCopyFundLink = async () => {
    if (!safeFundUrl) return;
    try {
      await navigator.clipboard.writeText(safeFundUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t('common.error'));
    }
  };

  const getGoogleCalendarUrl = () => {
    if (!meeting) return '';
    const dateKey = String(meeting.meeting_date).slice(0, 10);
    const timeStr = meeting.meeting_time ? String(meeting.meeting_time).slice(0, 5) : '12:00';
    // Crimea (Europe/Simferopol) is permanently UTC+03:00
    const start = new Date(`${dateKey}T${timeStr}:00+03:00`);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/-|:|\.\d\d\d/g, '');
    return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(meeting.village)}&dates=${fmt(start)}/${fmt(end)}&details=${encodeURIComponent(meeting.description || '')}&location=${encodeURIComponent(meeting.location || '')}`;
  };

  const handleSaveFund = async () => {
    if (!id) return;
    if (!Number.isFinite(fundForm.fund_current) || fundForm.fund_current < 0) {
      toast.error(t('common.error'));
      return;
    }
    if (!isValidOptionalPaymentUrl(fundForm.fund_cloudtips_url)) {
      toast.error(t('common.invalid_payment_url'));
      return;
    }
    const { error } = await updateMeeting(id, {
      fund_current: fundForm.fund_current,
      fund_cloudtips_url: normalizePaymentUrl(fundForm.fund_cloudtips_url) || null,
      fund_instructions: fundForm.fund_instructions.trim() || null,
    });
    if (!error) {
      toast.success(t('meetings.saved'));
      setEditingFund(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 p-4">
        <div className="space-y-3">
          {[...Array(4)].map((_, i) => <div key={i} className="h-24 bg-white rounded-xl animate-pulse border border-gray-100" />)}
        </div>
      </div>
    );
  }

  if (!meeting) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-600 mb-4">{t('meetings.not_found')}</h2>
          <button onClick={() => navigate('/village-meetings')} className="text-emerald-600 font-medium">{t('meetings.back_to_list')}</button>
        </div>
      </div>
    );
  }

  const progress = meeting.fund_progress ?? (meeting.fund_goal && meeting.fund_current != null
    ? Math.round((meeting.fund_current / meeting.fund_goal) * 100) : null);

  const daysUntil = () => {
    if (!meeting) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const mDate = parseDateOnly(meeting.meeting_date);
    mDate.setHours(0, 0, 0, 0);
    const diff = mDate.getTime() - today.getTime();
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
  };
  const days = daysUntil();

  const handleShareMeeting = async () => {
    if (!meeting) return;
    const shareUrl = `${SITE_ORIGIN}/meetings/${meeting.id}`;
    const linked = getVillageById(meeting.village_id);
    const title = linked
      ? formatVillageDisplayName(linked, i18n.language)
      : pickLocalizedText(meeting.village, meeting.village_crh, i18n.language);
    reachGoal('meeting_shared', { meeting_id: meeting.id });
    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: meeting.description || title,
          url: shareUrl,
        });
        return;
      } catch {
        // User canceled share sheet
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      toast.success(t('meetings.link_copied'));
    } catch {
      toast.error(t('common.error'));
    }
  };

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white px-4 py-4 border-b border-gray-200">
        <button onClick={() => navigate('/village-meetings')} className="flex items-center gap-2 text-gray-600 mb-2">
          <ChevronLeft className="w-5 h-5" /><span>{t('common.back')}</span>
        </button>
        <div className="flex items-start justify-between gap-2">
          <div>
            {(() => {
              const linked = getVillageById(meeting.village_id);
              const district = linked ? getDistrictById(linked.districtId) : null;
              return (
                <>
                  <h1 className="text-xl font-bold text-gray-800">
                    {linked
                      ? formatVillageDisplayName(linked, i18n.language)
                      : pickLocalizedText(meeting.village, meeting.village_crh, i18n.language)}
                  </h1>
                  {district && (
                    <p className="text-xs text-emerald-700 font-medium mt-0.5">
                      {formatDistrictName(district, i18n.language)}
                    </p>
                  )}
                </>
              );
            })()}
            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
              <p className="text-sm text-gray-500">{t('meetings.organizer')}: {meeting.organizer}</p>
              <VerifiedOrganizerBadge verified={meeting.organizer_verified} compact={false} />
            </div>
            {days !== null && days > 0 && (
              <div className="mt-2 inline-block bg-emerald-50 text-emerald-700 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-emerald-100">
                {t('meetings.days_left', { count: days })}
              </div>
            )}
            {days === 0 && (
              <div className="mt-2 inline-block bg-rose-50 text-rose-700 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-rose-100 animate-pulse">
                {t('meetings.today')}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={handleShareMeeting}
              title={t('meetings.share')}
              aria-label={t('meetings.share')}
              className="flex items-center gap-1 text-sm text-gray-600 border border-gray-200 rounded-lg p-1.5 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 transition-colors"
            >
              <Share2 className="w-4 h-4" />
            </button>
            {canEdit && (
              <button onClick={() => navigate(`/meetings/${id}/edit`)}
                className="flex items-center gap-1 text-sm text-emerald-600 border border-emerald-200 rounded-lg px-3 py-1.5 hover:bg-emerald-50">
                <Edit className="w-4 h-4" /><span>{t('common.edit')}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="p-4 space-y-4 pb-24">
        {/* Date & Location */}
        <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center flex-shrink-0">
              <Calendar className="w-5 h-5 text-amber-600" />
            </div>
            <div>
              <p className="font-semibold text-gray-800">
                {format(parseDateOnly(meeting.meeting_date), 'd MMMM yyyy', { locale: dateLocale })}
                {meeting.meeting_time && <span className="text-emerald-600 ml-2">{t('meetings.at_time', { time: (meeting.meeting_time as string).slice(0,5) })}</span>}
              </p>
              {!meeting.meeting_time && <p className="text-sm text-amber-600">{t('meetings.time_not_set')}</p>}
              <a 
                href={getGoogleCalendarUrl()} 
                target="_blank" 
                rel="noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 hover:underline"
              >
                <Calendar className="w-3 h-3" />
                {t('meetings.add_to_calendar')}
              </a>
            </div>
          </div>
          {(() => {
            const linkedVillage = getVillageById(meeting.village_id) ?? matchVillageByText(meeting.village) ?? null;
            if (!meeting.location && !linkedVillage) return null;
            const locationLabel = meeting.location || (linkedVillage ? formatVillageDisplayName(linkedVillage, i18n.language) : '');
            const fallbackQuery = [meeting.village, meeting.location, 'Крым'].filter(Boolean).join(', ');
            const mapWidgetUrl = linkedVillage
              ? `https://yandex.ru/map-widget/v1/?ll=${linkedVillage.lng}%2C${linkedVillage.lat}&z=13&pt=${linkedVillage.lng}%2C${linkedVillage.lat}%2Cpm2gnm`
              : `https://yandex.ru/map-widget/v1/?text=${encodeURIComponent(fallbackQuery)}&z=13`;
            const externalMapUrl = linkedVillage
              ? getYandexMapsVillageUrl(linkedVillage)
              : `https://yandex.ru/maps/?text=${encodeURIComponent(fallbackQuery)}`;

            return (
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-rose-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <MapPin className="w-5 h-5 text-rose-500" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-gray-700 font-medium">{locationLabel}</p>
                  <div className="mt-3 rounded-xl overflow-hidden border border-gray-200 h-[180px] relative bg-emerald-50/40">
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-xs text-gray-500 px-4 text-center pointer-events-none"
                    >
                      <MapPin className="w-5 h-5 text-emerald-600/70" />
                      <span className="line-clamp-2">{locationLabel}</span>
                    </div>
                    <iframe
                      src={mapWidgetUrl}
                      title={locationLabel}
                      width="100%"
                      height="100%"
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                      allowFullScreen={true}
                      className="relative z-10 w-full h-full border-0"
                    />
                  </div>
                  <a
                    href={externalMapUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-emerald-600 text-sm font-medium mt-3 inline-flex items-center gap-1 hover:underline"
                  >
                    {t('meetings.open_maps')}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Description */}
        {meeting.description && (
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
            <h3 className="font-semibold text-gray-800 mb-2">{t('meetings.about')}</h3>
            <p className="text-gray-600 text-sm leading-relaxed">{meeting.description}</p>
          </div>
        )}

        {/* Organizer contacts */}
        {(meeting.organizer_phone || meeting.organizer_email) && (
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
            <h3 className="font-semibold text-gray-800 mb-3">{t('meetings.contacts')}</h3>
            {meeting.organizer_phone && (
              <a href={`tel:${meeting.organizer_phone}`}
                className="flex items-center gap-3 py-2 text-emerald-700 hover:underline">
                <Phone className="w-4 h-4" /><span>{meeting.organizer_phone}</span>
              </a>
            )}
            {meeting.organizer_email && (
              <a href={`mailto:${meeting.organizer_email}`}
                className="flex items-center gap-3 py-2 text-emerald-700 hover:underline">
                <Mail className="w-4 h-4" /><span>{meeting.organizer_email}</span>
              </a>
            )}
          </div>
        )}

        {/* Fund Collection */}
        {(meeting.fund_goal || safeFundUrl || meeting.fund_purpose || canEdit) && (
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                <Heart className="w-4 h-4 text-rose-500" />
                {meeting.fund_purpose || t('meetings.fund_title')}
              </h3>
              {canEdit && (
                <button onClick={() => {
                  setFundForm({ fund_current: meeting.fund_current ?? 0, fund_cloudtips_url: meeting.fund_cloudtips_url ?? '', fund_instructions: meeting.fund_instructions ?? '' });
                  setEditingFund(true);
                }} className="text-sm text-emerald-600 hover:underline">{t('meetings.fund_update')}</button>
              )}
            </div>

            {meeting.fund_goal && (
              <>
                <div className="flex items-center justify-between text-sm mb-2">
                  <span className="text-gray-500">{t('meetings.fund_collected', { current: formatLocalizedNumber(meeting.fund_current ?? 0, i18n.language), goal: formatLocalizedNumber(meeting.fund_goal ?? 0, i18n.language) })}</span>
                  <span className="font-bold text-emerald-600">{progress ?? 0}%</span>
                </div>
                <div className="h-3 bg-gray-100 rounded-full overflow-hidden mb-4">
                  <div className="h-full bg-emerald-500 rounded-full transition-all" style={{ width: `${Math.min(progress ?? 0, 100)}%` }} />
                </div>
              </>
            )}

            {meeting.fund_instructions && (
              <p className="text-sm text-gray-600 mb-3 bg-emerald-50 rounded-lg p-3">{meeting.fund_instructions}</p>
            )}

            {(meeting.fund_verified || safeFundUrl) && (
              <div className="mb-3">
                <VerifiedFundBadge
                  variant="detail"
                  verified={meeting.fund_verified}
                  hasPaymentUrl={Boolean(safeFundUrl)}
                  verifiedAt={meeting.fund_verified_at}
                  note={meeting.fund_verification_note}
                />
              </div>
            )}

            {safeFundUrl ? (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input readOnly value={safeFundUrl}
                    className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm bg-gray-50" />
                  <button onClick={handleCopyFundLink} className="p-2 border border-gray-200 rounded-lg hover:bg-gray-50">
                    {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-gray-400" />}
                  </button>
                </div>
                <a href={safeFundUrl} target="_blank" rel="noopener noreferrer"
                  onClick={() => reachGoal('meeting_fund_click')}
                  className="flex items-center justify-center gap-2 w-full bg-emerald-500 text-white py-3 rounded-xl font-medium hover:bg-emerald-600 transition-colors">
                  <Heart className="w-4 h-4" />
                  {t('meetings.fund_contribute')}
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            ) : canEdit ? (
              <p className="text-sm text-gray-400 text-center py-2">{t('meetings.fund_no_link')}</p>
            ) : null}
          </div>
        )}

        {/* Fundraiser Photo Reports */}
        {id && (meeting.fund_goal || safeFundUrl || canEdit || (meeting.photo_reports_count ?? 0) > 0) && (
          <FundPhotoReportsSection
            targetType="meeting"
            targetId={id}
            userId={user?.id}
            canUpload={canEdit}
            isStaff={Boolean(isStaff)}
          />
        )}

        {/* Participants */}
        <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
          <div className="flex items-center gap-2 mb-3">
            <Users className="w-4 h-4 text-gray-500" />
            <h3 className="font-semibold text-gray-800">
              {t('meetings.participants')} ({meeting.attendees_count ?? 0})
              {(meeting as any).subscribers_count > 0 && (
                <span className="text-sm text-gray-400 ml-2">· {(meeting as any).subscribers_count} {t('meetings.subscribers')}</span>
              )}
            </h3>
          </div>
          {participants.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {participants.map(p => (
                <div key={p.id} className="flex items-center gap-1.5 bg-gray-50 rounded-full px-3 py-1">
                  {p.avatar_url
                    ? <img src={p.avatar_url} referrerPolicy="no-referrer" className="w-5 h-5 rounded-full object-cover" alt="" />
                    : <div className="w-5 h-5 bg-emerald-200 rounded-full flex items-center justify-center text-xs text-emerald-700">{p.name?.[0]?.toUpperCase()}</div>
                  }
                  <span className="text-sm text-gray-700">{p.name}</span>
                </div>
              ))}
              {(meeting.attendees_count ?? 0) > 20 && (
                <span className="text-sm text-gray-400 self-center">+{t('common.more', { count: (meeting.attendees_count ?? 0) - 20 })}</span>
              )}
            </div>
          ) : (
            <p className="text-sm text-gray-400">{t('meetings.no_participants')}</p>
          )}
        </div>

        {/* Comments Section */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-gray-500" />
            <h3 className="font-semibold text-gray-800">{t('meetings.discussion')}</h3>
          </div>
          {id && (
            <CommentsThread
              table="meeting_comments"
              foreignKey="meeting_id"
              targetId={id}
              targetTitle={meeting.village}
              targetAuthorId={meeting.author_id}
              notificationLink={`/meetings/${id}`}
              notificationType="meeting_update"
              i18nPrefix="meetings"
              scrollContainerClassName="max-h-[400px] overflow-y-auto"
              onReportComment={(commentId) => setShowReportModal({ type: 'comment', id: commentId })}
            />
          )}
        </div>
      </div>

      {/* Bottom action bar */}
      <div className="fixed bottom-16 left-0 right-0 bg-white border-t border-gray-100 px-4 py-3 shadow-lg">
        <div className="max-w-md md:max-w-2xl mx-auto flex gap-3">
          {user && (
            <button onClick={() => id && toggleSubscribe(id)}
              className={`p-3 rounded-xl border transition-colors ${
                subscribed ? 'bg-amber-50 border-amber-300 text-amber-600' : 'border-gray-200 text-gray-500 hover:bg-gray-50'
              }`}
              title={subscribed ? t('meetings.unsubscribe') : t('meetings.subscribe')}>
              {subscribed ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}
            </button>
          )}
          <button
            onClick={async () => {
              if (!user) {
                navigate('/login');
                return;
              }
              if (!id) return;
              const ok = await toggleAttend(id);
              if (ok && !going) {
                reachGoal('meeting_attend_confirmed');
              }
            }}
            className={`flex-1 py-3 rounded-xl font-semibold transition-colors flex items-center justify-center gap-2 ${
              going ? 'bg-emerald-500 text-white' : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
            }`}>
            {going ? <><Check className="w-4 h-4" /> {t('meetings.i_am_going')}</> : t('meetings.i_will_go')}
          </button>
        </div>
      </div>

      {/* Edit fund modal */}
      <Dialog open={editingFund} onOpenChange={setEditingFund}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('meetings.fund_update')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-1">
              <Label>{t('meetings.fund_collected_label')}</Label>
              <Input
                type="number"
                min={0}
                value={fundForm.fund_current}
                onChange={e => {
                  const val = e.target.value === '' ? 0 : Number(e.target.value);
                  setFundForm((f) => ({ ...f, fund_current: Number.isFinite(val) ? Math.max(0, val) : 0 }));
                }}
              />
            </div>
            <div className="space-y-1">
              <Label>{t('meetings.fund_cloudtips_label')}</Label>
              <Input
                type="url"
                value={fundForm.fund_cloudtips_url}
                placeholder="https://pay.cloudtips.ru/p/..."
                onChange={e => setFundForm((f: any) => ({ ...f, fund_cloudtips_url: e.target.value }))}
              />
              {!isStaff &&
                meeting.fund_verified &&
                fundForm.fund_cloudtips_url.trim() !== (meeting.fund_cloudtips_url ?? '').trim() && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                    {t('meetings.url_reset_warning')}
                  </p>
                )}
            </div>
            <div className="space-y-1">
              <Label>{t('meetings.fund_instructions_label')}</Label>
              <Textarea
                value={fundForm.fund_instructions}
                rows={3}
                onChange={e => setFundForm((f: any) => ({ ...f, fund_instructions: e.target.value }))}
                placeholder={t('meetings.fund_instructions_placeholder')}
                className="resize-none"
              />
            </div>
            <div className="flex gap-3 pt-1">
              <Button variant="outline" onClick={() => setEditingFund(false)} className="flex-1">
                {t('common.cancel')}
              </Button>
              <Button onClick={handleSaveFund} className="flex-1">
                {t('common.save')}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Report Modal */}
      <Dialog open={Boolean(showReportModal)} onOpenChange={(open) => !open && setShowReportModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('meetings.report')}</DialogTitle>
          </DialogHeader>
          <Textarea
            value={reportReason}
            onChange={e => setReportReason(e.target.value)}
            placeholder={t('meetings.report_reason_placeholder')}
            rows={4}
            className="resize-none"
          />
          <Button
            variant="destructive"
            onClick={handleReport}
            disabled={submitting || !reportReason.trim()}
            className="w-full"
          >
            {submitting ? t('common.sending') : t('meetings.report')}
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default MeetingDetail;
