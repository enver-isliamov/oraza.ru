import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Mail, Loader2, CheckCircle, Chrome } from 'lucide-react';
import { useTranslation, Trans } from 'react-i18next';
import { toast } from 'sonner';
import { useAuth } from '../hooks/useAuth';
import { reachGoal } from '../lib/analytics';

function Login() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, signInWithMagicLink, signInWithGoogle, signInWithYandex } = useAuth();
  const consentRef = useRef<HTMLLabelElement | null>(null);
  const [email, setEmail] = useState('');
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [consentHighlight, setConsentHighlight] = useState(false);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => searchParams.get('auth_error') || '');

  useEffect(() => {
    if (isAuthenticated) navigate('/profile', { replace: true });
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    const authError = searchParams.get('auth_error');
    if (authError) {
      setError(authError);
    }
  }, [searchParams]);

  useEffect(() => {
    document.title = `${t('auth.title')} — ORAZA`;
  }, [t]);

  const requireConsent = () => {
    if (consentAccepted) return true;
    const message = t('auth.consent_required');
    setError(message);
    setConsentHighlight(true);
    toast.error(message);
    consentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return false;
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    if (!requireConsent()) return;
    setLoading(true);
    setError('');
    try {
      const { error } = await signInWithMagicLink(email);
      if (error) {
        setError(error.message);
        toast.error(error.message);
      } else {
        reachGoal('login_magic_link_sent');
        setSent(true);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : t('common.error');
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    if (!requireConsent()) return;
    setError('');
    setLoading(true);
    reachGoal('login_google_click');
    try {
      const { error } = await signInWithGoogle();
      if (error) {
        setError(error.message);
        toast.error(error.message);
        setLoading(false);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : t('common.error');
      setError(message);
      toast.error(message);
      setLoading(false);
    }
  };

  const handleYandex = async () => {
    if (!requireConsent()) return;
    setError('');
    setLoading(true);
    reachGoal('login_yandex_click');
    try {
      const { error } = await signInWithYandex();
      if (error) {
        const message =
          error.message === 'yandex_not_configured'
            ? t('auth.yandex_not_configured')
            : error.message || t('auth.yandex_error');
        setError(message);
        toast.error(message);
        setLoading(false);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : t('auth.yandex_error');
      setError(message);
      toast.error(message);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <div className="bg-white px-4 py-4 border-b border-gray-200">
        <button onClick={() => navigate('/')} className="text-gray-600 flex items-center gap-1">
          <span>←</span><span>{t('auth.back_home')}</span>
        </button>
      </div>

      <main className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-sm">

          <div className="text-center mb-8">
            <div className="w-20 h-20 bg-emerald-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl text-white font-bold">О</span>
            </div>
            <h1 className="text-2xl font-bold text-gray-800">{t('auth.title')}</h1>
            <p className="text-gray-500 mt-1">{t('auth.subtitle')}</p>
          </div>

          {sent ? (
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 text-center ym-hide-content">
              <CheckCircle className="w-14 h-14 text-emerald-500 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-gray-800 mb-2">{t('auth.email_sent_title')}</h2>
              <p className="text-gray-600 mb-4">
                <Trans
                  i18nKey="auth.email_sent_desc"
                  values={{ email }}
                  components={{ strong: <strong /> }}
                  tOptions={{ interpolation: { escapeValue: true } }}
                  shouldUnescape
                />
              </p>
              <button onClick={() => setSent(false)} className="text-emerald-600 text-sm hover:underline">
                {t('auth.change_email')}
              </button>
            </div>
          ) : (
            <div className="space-y-4">

              <label
                ref={consentRef}
                className={`flex items-start gap-2.5 rounded-xl p-3.5 shadow-sm cursor-pointer border transition-colors ${
                  consentHighlight && !consentAccepted
                    ? 'border-rose-400 bg-rose-50/70 ring-2 ring-rose-200'
                    : 'bg-white border-gray-100'
                }`}
              >
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => {
                    setConsentAccepted(e.target.checked);
                    if (e.target.checked) {
                      setConsentHighlight(false);
                      setError('');
                    }
                  }}
                  className="mt-0.5 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 flex-shrink-0"
                />
                <span className="text-xs text-gray-600 leading-relaxed">
                  <Trans
                    i18nKey="auth.consent_label"
                    components={{
                      terms: <Link to="/terms" className="text-emerald-600 hover:underline font-medium" />,
                      privacy: <Link to="/privacy" className="text-emerald-600 hover:underline font-medium" />,
                    }}
                  />
                </span>
              </label>

              {error && (
                <p role="alert" className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              {/* Google */}
              <button onClick={handleGoogle} disabled={loading}
                className="w-full bg-white border border-gray-200 rounded-xl px-4 py-4 flex items-center justify-center gap-3 hover:bg-gray-50 transition-colors shadow-sm disabled:opacity-60">
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                ) : (
                  <Chrome className="w-5 h-5 text-blue-500" />
                )}
                <span className="font-medium text-gray-800">{t('auth.google_button')}</span>
              </button>

              {/* Yandex ID */}
              <button onClick={handleYandex} disabled={loading}
                className="w-full bg-[#1F1F1F] hover:bg-[#111111] text-white rounded-xl px-4 py-4 flex items-center justify-center gap-3 transition-colors shadow-sm disabled:opacity-60">
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin text-white" />
                ) : (
                  <span className="w-5 h-5 rounded-full bg-[#FC3F1D] text-white text-xs font-extrabold flex items-center justify-center flex-shrink-0">
                    Я
                  </span>
                )}
                <span className="font-medium">{t('auth.yandex_button')}</span>
              </button>

              <div className="flex items-center gap-4">
                <div className="flex-1 h-px bg-gray-200" />
                <span className="text-sm text-gray-400">{t('auth.or_email')}</span>
                <div className="flex-1 h-px bg-gray-200" />
              </div>

              {/* Magic Link */}
              <form onSubmit={handleMagicLink} className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">{t('auth.email_label')}</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder={t('auth.email_placeholder')}
                      className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent ym-disable-keys"
                      required
                    />
                  </div>
                </div>

                <button type="submit" disabled={loading || !email}
                  className="w-full bg-emerald-500 text-white rounded-xl py-3 font-medium hover:bg-emerald-600 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                  {loading ? t('auth.sending') : t('auth.magic_link_button')}
                </button>

                <p className="text-xs text-gray-500 text-center">
                  {t('auth.magic_link_desc')}
                </p>
              </form>

            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default Login;
