import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, X, Share, PlusSquare } from 'lucide-react';

export default function PwaInstallPrompt() {
  const { t } = useTranslation();
  const [isInstallable, setIsInstallable] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(true);
  const [dismissed, setDismissed] = useState(true); // Start true to prevent flash

  useEffect(() => {
    // Check if already dismissed
    let isDismissed = false;
    try {
      isDismissed = localStorage.getItem('pwa-prompt-dismissed') === 'true';
    } catch {
      isDismissed = false;
    }
    setDismissed(isDismissed);

    // Check if already installed (standalone mode)
    const isStandAloneMode = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone;
    setIsStandalone(!!isStandAloneMode);

    // Detect iOS
    const ua = window.navigator.userAgent;
    const webkit = !!ua.match(/WebKit/i);
    const isIPad = !!ua.match(/iPad/i);
    const isIPhone = !!ua.match(/iPhone/i);
    const isIOSDevice = isIPad || isIPhone;
    setIsIOS(isIOSDevice && webkit && !ua.match(/CriOS/i));

    // Listen for Android install prompt
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  if (isStandalone || dismissed || (!isInstallable && !isIOS)) return null;

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    const promptEvent = deferredPrompt;
    setDeferredPrompt(null);
    setIsInstallable(false);
    try {
      await promptEvent.prompt();
      await promptEvent.userChoice;
    } catch {
      // Ignore cancelled/unsupported prompt errors
    }
  };

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem('pwa-prompt-dismissed', 'true');
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className="px-4 pt-4 animate-fade-in">
      <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 relative shadow-sm">
        <button
          onClick={handleDismiss}
          aria-label={t('pwa.dismiss_aria')}
          className="absolute top-2 right-2 p-1.5 text-emerald-400 hover:text-emerald-600 touch-feedback"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <Download className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="pr-4">
            <h3 className="font-semibold text-emerald-900 text-sm">{t('pwa.title')}</h3>
            <p className="text-xs text-emerald-700 mt-0.5 mb-3 leading-relaxed">
              {t('pwa.desc')}
            </p>
            {isIOS ? (
              <div className="text-xs text-emerald-800 bg-emerald-100/50 p-2.5 rounded-lg flex items-center gap-2 font-medium flex-wrap">
                <span>{t('pwa.ios_prefix')}</span> <Share className="w-4 h-4 inline text-blue-500" /> <span>{t('pwa.ios_then')}</span> <PlusSquare className="w-4 h-4 inline text-gray-600" /> <span>{t('pwa.ios_suffix')}</span>
              </div>
            ) : (
              <button onClick={handleInstall} className="bg-emerald-500 text-white text-xs font-semibold px-4 py-2 rounded-lg hover:bg-emerald-600 transition-colors touch-feedback">
                {t('pwa.install_btn')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
