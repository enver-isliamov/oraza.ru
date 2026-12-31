import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Heart, Phone, MapPin, AlertCircle, Plus, Droplets, Banknote, HelpCircle, MessageCircle, Check, Flag, Search, Filter, ShieldCheck } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { useHelpRequests } from '../hooks/useHelpRequests';
import { useAuth } from '../hooks/useAuth';
import { useVillageCounts } from '../hooks/useVillageCounts';
import { useSeoMeta } from '../hooks/useSeoMeta';
import { STATIC_SEO_ROUTES } from '../lib/seo';
import { HelpRequestRow, supabase } from '../lib/supabase';
import { getSafePaymentUrl, isValidOptionalPaymentUrl, normalizePaymentUrl } from '../lib/urlValidation';
import { useFeatureToggles } from '../hooks/useFeatureToggles';
import { reachGoal } from '../lib/analytics';
import { Skeleton } from '../components/ui/Skeleton';
import SectionTabs from '../components/SectionTabs';
import CommentsThread from '../components/CommentsThread';
import VillagePickerDialog from '../components/VillagePickerDialog';
import { VerifiedFundBadge, VerifiedOrganizerBadge, PhotoReportBadge } from '../components/TrustBadges';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../components/ui/dialog';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import { Button } from '../components/ui/button';

type NewReq = {
  type: 'blood' | 'money' | 'other'
  urgency: 'urgent' | 'normal'
  title: string
  location: string
  village_id: string | null
  description: string
  contact_phone: string
  cloudtips_url?: string
};

function MicroYardym() {
  const { t } = useTranslation();
  const seo = STATIC_SEO_ROUTES['/micro-yardym'];
  useSeoMeta({ title: seo.title, description: seo.description, canonicalPath: seo.path, ogImage: seo.ogImage });
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const { countsMap: villageCounts } = useVillageCounts();
  const { featureToggles } = useFeatureToggles();
  const { requests, loading, addRequest, respond, closeRequest, updateRequest } = useHelpRequests();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterUrgency, setFilterUrgency] = useState<string>('all');
  const [filterVerifiedOnly, setFilterVerifiedOnly] = useState(false);

  const filteredRequests = requests.filter(r => {
    const matchesSearch = r.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          r.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          r.location.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'all' || r.type === filterType;
    const matchesUrgency = filterUrgency === 'all' || r.urgency === filterUrgency;
    const matchesVerified = !filterVerifiedOnly || Boolean(r.fund_verified);
    return matchesSearch && matchesType && matchesUrgency && matchesVerified;
  });

  const urgent = filteredRequests.filter(r => r.urgency === 'urgent');
  const normal = filteredRequests.filter(r => r.urgency === 'normal');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showVillagePicker, setShowVillagePicker] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingOriginalUrl, setEditingOriginalUrl] = useState('');
  const [editingWasVerified, setEditingWasVerified] = useState(false);
  const [showResponseModal, setShowResponseModal] = useState<string | null>(null);
  const [showCloseModal, setShowCloseModal] = useState<string | null>(null);
  const [showCommentsModal, setShowCommentsModal] = useState<HelpRequestRow | null>(null);
  const [showReportModal, setShowReportModal] = useState<{ type: 'help_request' | 'comment', id: string } | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  // IDs обращений на которые текущий юзер уже откликнулся (из БД)
  const [alreadyResponded, setAlreadyResponded] = useState<Set<string>>(new Set());
  const [newReq, setNewReq] = useState<NewReq>({ type: 'other', urgency: 'normal', title: '', location: '', village_id: null, description: '', contact_phone: '', cloudtips_url: '' });

  // Загружаем с БД: на что уже откликнулся пользователь
  useEffect(() => {
    if (!user) { setAlreadyResponded(new Set()); return; }
    supabase.from('help_responses').select('request_id').eq('user_id', user.id)
      .then(({ data }) => {
        if (data) setAlreadyResponded(new Set(data.map(r => r.request_id)));
      });
  }, [user]);

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'blood': return <Droplets className="w-5 h-5" />;
      case 'money': return <Banknote className="w-5 h-5" />;
      default:      return <HelpCircle className="w-5 h-5" />;
    }
  };

  const handleAdd = async () => {
    if (!newReq.title || !newReq.location || !newReq.description) return;
    if (!isValidOptionalPaymentUrl(newReq.cloudtips_url)) {
      toast.error(t('common.invalid_payment_url'));
      return;
    }
    const normalizedCloudtipsUrl = normalizePaymentUrl(newReq.cloudtips_url);
    const payload = { ...newReq, cloudtips_url: normalizedCloudtipsUrl };
    setSubmitting(true);
    
    // Если это редактирование, сохраняем текущий статус (обычно 'active'), 
    // чтобы не срабатывал триггер модерации и не было ошибки базы
    let targetStatus: any = featureToggles.preModeration ? 'pending' : 'active';
    
    if (editingId) {
      const existing = requests.find(r => r.id === editingId);
      if (existing?.status === 'active') targetStatus = 'active';
    }

    if (editingId) {
      const { error } = await updateRequest(editingId, { ...payload, status: targetStatus });
      if (error) {
        toast.error(error.message);
        setSubmitting(false);
        return;
      }
    } else {
      const { error } = await addRequest({ ...payload, status: targetStatus }, user?.id);
      if (error) {
        toast.error(error.message);
        setSubmitting(false);
        return;
      }
      reachGoal('yardym_created', { type: newReq.type, urgency: newReq.urgency });
    }
    
    setSubmitting(false);
    setShowAddModal(false);
    setEditingId(null);
    setEditingOriginalUrl('');
    setEditingWasVerified(false);
    setNewReq({ type: 'other', urgency: 'normal', title: '', location: '', village_id: null, description: '', contact_phone: '', cloudtips_url: '' });
    
    if (targetStatus === 'pending') {
      toast.success(editingId ? t('yardym.moderation_edit_success') : t('yardym.moderation_success'));
    } else {
      setShowSuccessModal(true);
    }
  };

  const handleRespond = async (requestId: string) => {
    const { error } = await respond(requestId, user?.id);
    if (!error) {
      reachGoal('yardym_responded');
      setAlreadyResponded(prev => new Set([...prev, requestId]));
    } else {
      toast.error(error.message || t('common.error'));
    }
    setShowResponseModal(null);
  };

  const handleClose = async (requestId: string) => {
    const { error } = await closeRequest(requestId);
    if (error) {
      toast.error(error.message || t('common.error'));
    } else {
      toast.success(t('common.success'));
    }
    setShowCloseModal(null);
  };

  const handleReport = async () => {
    if (!showReportModal || !user || !reportReason.trim()) return;
    setSubmitting(true);
    const { error } = await supabase.from('reports').insert({
      reporter_id: user.id,
      target_type: showReportModal.type,
      target_id: showReportModal.id,
      reason: reportReason.trim(),
      status: 'pending'
    });
    setSubmitting(false);
    if (!error) {
      toast.success(t('yardym.report_success'));
      setShowReportModal(null);
      setReportReason('');
    } else {
      toast.error(t('yardym.report_error'));
    }
  };

  const RequestCard = ({ request, isUrgent }: { request: HelpRequestRow; isUrgent?: boolean }) => {
    const hasResponded = alreadyResponded.has(request.id);
    const isAuthor = user?.id === request.author_id;
    const safePaymentUrl = getSafePaymentUrl(request.cloudtips_url);
    return (
      <div className={`rounded-xl p-4 border ${isUrgent ? 'bg-rose-50 border-rose-200' : 'bg-white border-gray-100 shadow-sm'}`}>
        <div className="flex items-start justify-between mb-2 gap-2">
          {isUrgent ? (
            <button
              type="button"
              onClick={() => navigate(`/yardym/${request.id}`)}
              className="bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold px-2.5 py-1 rounded flex items-center gap-1 text-left transition-colors"
            >
              <AlertCircle className="w-3 h-3 flex-shrink-0" />
              <span>{request.title}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate(`/yardym/${request.id}`)}
              className="flex items-center gap-2 text-left hover:text-emerald-700 transition-colors min-w-0"
            >
              <div className="w-8 h-8 bg-emerald-100 rounded-lg flex items-center justify-center text-emerald-600 flex-shrink-0">
                {getTypeIcon(request.type)}
              </div>
              <span className="font-medium text-gray-800 hover:underline truncate">{request.title}</span>
            </button>
          )}
          <span className="text-xs text-gray-400 flex-shrink-0">{format(new Date(request.created_at), 'dd.MM HH:mm')}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-gray-600 mb-1.5">
          <div className="flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-rose-400 flex-shrink-0" />
            <span className="text-sm">{request.location}</span>
          </div>
          <VerifiedOrganizerBadge verified={request.organizer_verified} />
          <VerifiedFundBadge verified={request.fund_verified} />
          <PhotoReportBadge count={request.photo_reports_count} />
        </div>
        <p className="text-sm text-gray-600 mb-3">{request.description}</p>

        {request.contact_phone && (
          <a href={`tel:${request.contact_phone}`} className="flex items-center gap-1 text-emerald-700 mb-1 text-sm hover:underline">
            <Phone className="w-4 h-4" />{request.contact_phone}
          </a>
        )}

        {safePaymentUrl && (
          <a href={safePaymentUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-600 mb-3 text-sm hover:underline">
            <Banknote className="w-4 h-4" />{t('yardym.financial_help')}
          </a>
        )}

        {!isUrgent && (
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-gray-400">{t('yardym.responses_count', { count: request.responses_count ?? 0 })}</p>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => user ? setShowReportModal({ type: 'help_request', id: request.id }) : navigate('/login')}
                className="flex items-center gap-1 text-xs text-gray-400 hover:text-rose-500 transition-colors">
                <Flag className="w-3 h-3" />
              </button>
              <button 
                onClick={() => setShowCommentsModal(request)}
                className="flex items-center gap-1 text-xs text-emerald-600 hover:text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg transition-colors">
                <MessageCircle className="w-3.5 h-3.5" />
                {t('yardym.discussion')}
              </button>
            </div>
          </div>
        )}

        <div className="flex gap-2">
          {isAuthor ? (
            <div className="flex gap-2 w-full">
              <button
                onClick={() => {
                  setNewReq({
                    type: request.type,
                    urgency: request.urgency,
                    title: request.title,
                    location: request.location,
                    village_id: request.village_id ?? null,
                    description: request.description,
                    contact_phone: request.contact_phone || '',
                    cloudtips_url: request.cloudtips_url || ''
                  });
                  setEditingId(request.id);
                  setEditingOriginalUrl((request.cloudtips_url || '').trim());
                  setEditingWasVerified(Boolean(request.fund_verified));
                  setShowAddModal(true);
                }}
                className="flex-1 font-semibold py-3 rounded-lg transition-colors bg-emerald-100 text-emerald-700 hover:bg-emerald-200">
                {t('yardym.edit')}
              </button>
              <button
                onClick={() => setShowCloseModal(request.id)}
                className="flex-1 font-semibold py-3 rounded-lg transition-colors bg-gray-100 text-gray-600 hover:bg-gray-200">
                {t('yardym.close')}
              </button>
            </div>
          ) : user ? (
            <button
              onClick={() => !hasResponded && setShowResponseModal(request.id)}
              disabled={hasResponded}
              className={`w-full font-semibold py-3 rounded-lg transition-colors ${
                hasResponded
                  ? 'bg-gray-100 text-gray-400 cursor-default'
                  : isUrgent
                  ? 'bg-rose-500 text-white hover:bg-rose-600'
                  : 'bg-emerald-500 text-white hover:bg-emerald-600'
              }`}>
              {hasResponded ? t('yardym.responded') : isUrgent ? t('yardym.i_can_help') : t('yardym.respond')}
            </button>
          ) : (
            <button onClick={() => navigate('/login')} className="w-full bg-gray-100 hover:bg-gray-200 text-gray-600 font-semibold py-3 rounded-lg text-sm transition-colors">
              {t('yardym.login_to_respond')}
            </button>
          )}
          {isUrgent && (
            <div className="flex gap-2">
              <button 
                onClick={() => user ? setShowReportModal({ type: 'help_request', id: request.id }) : navigate('/login')}
                className="flex items-center justify-center w-12 bg-gray-50 text-gray-400 rounded-lg hover:bg-rose-50 hover:text-rose-500 transition-colors">
                <Flag className="w-4 h-4" />
              </button>
              <button 
                onClick={() => setShowCommentsModal(request)}
                className="flex items-center justify-center w-12 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 transition-colors">
                <MessageCircle className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      <SectionTabs />
      
      <div className="p-4">
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder={t('yardym.search_placeholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <button onClick={() => user ? setShowAddModal(true) : navigate('/login')}
              className={`flex items-center justify-center gap-1 px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-colors ${user ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 'bg-gray-200 text-gray-600 hover:bg-gray-300'}`}>
              <Plus className="w-4 h-4" />{t('yardym.add')}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-lg px-2 py-1 flex-shrink-0">
              <Filter className="w-4 h-4 text-gray-500" />
              <select 
                value={filterType} 
                onChange={(e) => setFilterType(e.target.value)}
                className="bg-transparent text-sm text-gray-700 focus:outline-none"
              >
                <option value="all">{t('yardym.filter_all_types')}</option>
                <option value="blood">{t('yardym.filter_blood')}</option>
                <option value="money">{t('yardym.filter_money')}</option>
                <option value="other">{t('yardym.filter_other')}</option>
              </select>
            </div>
            <div className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-lg px-2 py-1 flex-shrink-0">
              <select 
                value={filterUrgency} 
                onChange={(e) => setFilterUrgency(e.target.value)}
                className="bg-transparent text-sm text-gray-700 focus:outline-none"
              >
                <option value="all">{t('yardym.filter_all_urgency')}</option>
                <option value="urgent">{t('yardym.filter_urgent')}</option>
                <option value="normal">{t('yardym.filter_normal')}</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() => setFilterVerifiedOnly((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border flex-shrink-0 transition-colors ${
                filterVerifiedOnly
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{t('yardym.filter_verified')}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="p-4">
        <h2 className="text-lg font-bold text-gray-800 mb-3">{t('yardym.urgent_title')}</h2>
        {loading ? <Skeleton className="h-32 w-full rounded-xl" />
        : urgent.length === 0 ? (
          <div className="bg-white border border-dashed border-gray-200 rounded-xl p-8 text-center">
            <div className="w-12 h-12 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-3">
              <Heart className="w-6 h-6 text-emerald-500" />
            </div>
            <p className="text-gray-800 font-medium">{t('yardym.no_urgent')}</p>
            <p className="text-sm text-gray-500 mt-1">{t('yardym.no_urgent_desc')}</p>
          </div>
        ) : (
          <div className="space-y-3">{urgent.map(r => <RequestCard key={r.id} request={r} isUrgent />)}</div>
        )}
      </div>

      <div className="px-4 pb-24">
        <h2 className="text-lg font-bold text-gray-800 mb-3">{t('yardym.all_requests')}</h2>
        {loading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-32 w-full rounded-xl" />)}
          </div>
        ) : normal.length === 0 ? (
          <div className="bg-white border border-dashed border-gray-200 rounded-xl p-12 text-center">
            <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <HelpCircle className="w-8 h-8 text-gray-300" />
            </div>
            <p className="text-gray-800 font-semibold text-lg">{t('yardym.no_requests')}</p>
            <p className="text-gray-500 mt-2 max-w-[240px] mx-auto">
              {t('yardym.no_requests_desc')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">{normal.map(r => <RequestCard key={r.id} request={r} />)}</div>
        )}
      </div>

      {/* Success Modal */}
      <Dialog open={showSuccessModal} onOpenChange={setShowSuccessModal}>
        <DialogContent className="sm:max-w-sm text-center">
          <div className="w-20 h-20 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-2 animate-bounce">
            <Check className="w-10 h-10 text-emerald-600" />
          </div>
          <DialogHeader>
            <DialogTitle className="text-center text-xl">{t('yardym.success_title')}</DialogTitle>
            <DialogDescription className="text-center">
              {t('yardym.success_desc')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-center">
            <Button onClick={() => setShowSuccessModal(false)} className="w-full">
              {t('yardym.success_button')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Modal */}
      <Dialog open={showAddModal} onOpenChange={(open) => {
        if (!open) {
          setShowAddModal(false);
          setEditingId(null);
          setEditingOriginalUrl('');
          setEditingWasVerified(false);
          setNewReq({ type: 'other', urgency: 'normal', title: '', location: '', village_id: null, description: '', contact_phone: '', cloudtips_url: '' });
        }
      }}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? t('yardym.modal_edit_title') : t('yardym.modal_add_title')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="mb-2 block">{t('yardym.label_type')}</Label>
              <div className="flex gap-2">
                {([['blood',t('yardym.filter_blood'),Droplets],['money',t('yardym.filter_money'),Banknote],['other',t('yardym.filter_other'),HelpCircle]] as const).map(([v,l,Icon]) => (
                  <Button key={v} variant={newReq.type === v ? "default" : "outline"} onClick={() => setNewReq(r => ({ ...r, type: v }))} className="flex-1 gap-1">
                    <Icon className="w-4 h-4" />{l}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Label className="mb-2 block">{t('yardym.label_urgency')}</Label>
              <div className="flex gap-2">
                {([['urgent',t('yardym.urgent_label')],['normal',t('yardym.normal_label')]] as const).map(([v,l]) => (
                  <Button key={v} variant={newReq.urgency === v ? "default" : "outline"} onClick={() => setNewReq(r => ({ ...r, urgency: v }))} className="flex-1">
                    {l}
                  </Button>
                ))}
              </div>
            </div>
            {([['title',t('yardym.label_title'),t('yardym.placeholder_title'),'text'],['location',t('yardym.label_location'),t('yardym.placeholder_location'),'text'],['contact_phone',t('yardym.label_phone'),t('yardym.placeholder_phone'),'tel'],['cloudtips_url',t('yardym.label_cloudtips'),t('yardym.placeholder_cloudtips'),'url']] as const).map(([f,l,ph,t_input]) => (
              <div key={f} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label>{l}</Label>
                  {f === 'location' && (
                    <button
                      type="button"
                      onClick={() => setShowVillagePicker(true)}
                      className="text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1"
                    >
                      <MapPin className="w-3 h-3" />
                      {t('yardym.pick_village_optional')}
                    </button>
                  )}
                </div>
                <Input type={t_input} value={(newReq as any)[f]} placeholder={ph}
                  className={f === 'contact_phone' ? 'ym-disable-keys' : undefined}
                  onChange={e => {
                    let val = e.target.value;
                    if (f === 'contact_phone') {
                      const x = val.replace(/\D/g, '').match(/(\d{0,1})(\d{0,3})(\d{0,3})(\d{0,2})(\d{0,2})/);
                      if (!x) return;
                      if (!x[2]) val = x[1] ? `+${x[1]}` : '';
                      else val = `+${x[1] || '7'} (${x[2]}${x[3] ? `) ${x[3]}` : ''}${x[4] ? `-${x[4]}` : ''}${x[5] ? `-${x[5]}` : ''}`;
                      if (val.length > 18) val = val.substring(0, 18);
                    }
                    setNewReq(r => ({
                      ...r,
                      [f]: val,
                      ...(f === 'location' ? { village_id: null } : {}),
                    }));
                  }}
                />
                {f === 'cloudtips_url' &&
                  Boolean(editingId) &&
                  editingWasVerified &&
                  profile?.role !== 'admin' &&
                  profile?.role !== 'moderator' &&
                  (newReq.cloudtips_url ?? '').trim() !== editingOriginalUrl && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                      {t('yardym.url_reset_warning')}
                    </p>
                  )}
              </div>
            ))}
            <div className="space-y-1">
              <div className="flex justify-between items-center">
                <Label>{t('yardym.label_description')}</Label>
                <span className={`text-xs ${newReq.description.length > 500 ? 'text-destructive' : 'text-muted-foreground'}`}>
                  {newReq.description.length}/500
                </span>
              </div>
              <Textarea value={newReq.description} rows={3} maxLength={500}
                onChange={e => setNewReq(r => ({ ...r, description: e.target.value }))}
                className="resize-none" />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={handleAdd} disabled={!newReq.title || !newReq.location || !newReq.description || submitting} className="w-full">
              {submitting ? t('yardym.publishing') : t('yardym.publish')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Respond Modal */}
      <Dialog open={!!showResponseModal} onOpenChange={(open) => !open && setShowResponseModal(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('yardym.respond_confirm_title')}</DialogTitle>
            <DialogDescription>{t('yardym.respond_confirm_desc')}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2 sm:justify-end">
            <Button variant="outline" onClick={() => setShowResponseModal(null)} className="flex-1 sm:flex-none">{t('common.cancel')}</Button>
            <Button onClick={() => showResponseModal && handleRespond(showResponseModal)} className="flex-1 sm:flex-none">{t('common.confirm')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Close Modal */}
      <Dialog open={!!showCloseModal} onOpenChange={(open) => !open && setShowCloseModal(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t('yardym.close_confirm_title')}</DialogTitle>
            <DialogDescription>{t('yardym.close_confirm_desc')}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row gap-2 sm:justify-end">
            <Button variant="outline" onClick={() => setShowCloseModal(null)} className="flex-1 sm:flex-none">{t('common.cancel')}</Button>
            <Button onClick={() => showCloseModal && handleClose(showCloseModal)} className="flex-1 sm:flex-none">{t('yardym.close')}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Comments Modal */}
      <Dialog open={Boolean(showCommentsModal)} onOpenChange={(open) => !open && setShowCommentsModal(null)}>
        <DialogContent className="sm:max-w-md h-[80vh] sm:h-[600px] p-0 gap-0 overflow-hidden flex flex-col">
          <DialogHeader className="px-4 py-3 pr-12 border-b border-gray-100 flex-shrink-0">
            <DialogTitle>{t('yardym.comments_title')}</DialogTitle>
            {showCommentsModal && (
              <DialogDescription className="truncate">{showCommentsModal.title}</DialogDescription>
            )}
          </DialogHeader>
          {showCommentsModal && (
            <CommentsThread
              table="help_request_comments"
              foreignKey="request_id"
              targetId={showCommentsModal.id}
              targetTitle={showCommentsModal.title}
              targetAuthorId={showCommentsModal.author_id}
              notificationLink={`/yardym/${showCommentsModal.id}`}
              notificationType="help_response"
              i18nPrefix="yardym"
              scrollContainerClassName="flex-1 overflow-y-auto"
              onReportComment={(commentId) => setShowReportModal({ type: 'comment', id: commentId })}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Report Modal */}
      <Dialog open={Boolean(showReportModal)} onOpenChange={(open) => !open && setShowReportModal(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('yardym.report_title')}</DialogTitle>
            <DialogDescription>{t('yardym.report_desc')}</DialogDescription>
          </DialogHeader>
          <Textarea
            value={reportReason}
            onChange={e => setReportReason(e.target.value)}
            placeholder={t('yardym.report_placeholder')}
            rows={4}
            className="resize-none"
          />
          <Button
            variant="destructive"
            onClick={handleReport}
            disabled={submitting || !reportReason.trim()}
            className="w-full"
          >
            {submitting ? t('yardym.report_sending') : t('yardym.report_send')}
          </Button>
        </DialogContent>
      </Dialog>

      <VillagePickerDialog
        open={showVillagePicker}
        onOpenChange={setShowVillagePicker}
        selectedVillageId={newReq.village_id}
        villageCounts={villageCounts}
        onSelect={(selection) =>
          setNewReq((prev) => ({
            ...prev,
            location: selection.villageRu,
            village_id: selection.villageId,
          }))
        }
      />
    </div>
  );
}

export default MicroYardym;
