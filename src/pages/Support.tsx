import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart, ExternalLink, Copy, Check, MessageCircle, Mail, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { getSafePaymentUrl } from '../lib/urlValidation';
import { reachGoal } from '../lib/analytics';

const DEFAULT_SUPPORT_URL = 'https://pay.cloudtips.ru/p/8a27e9ab';
const SUPPORT_URL = getSafePaymentUrl(import.meta.env.VITE_SUPPORT_URL) ?? DEFAULT_SUPPORT_URL;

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

function Support() {
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(SUPPORT_URL);
    reachGoal('support_copy_link');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
      toast.success('Ссылка скопирована в буфер обмена');
    } catch {
      toast.error('Не удалось скопировать ссылку');
    }
  };

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      <div className="bg-white px-4 py-4 border-b border-gray-200">
        <button onClick={() => navigate(-1)} className="text-gray-600 mb-2">← Назад</button>
        <h1 className="text-xl font-bold text-gray-800">Поддержка проекта</h1>
      </div>

      <div className="p-4 pb-20">
        <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-2xl p-6 text-white text-center mb-6">
          <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <Heart className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold mb-2">Поддержите ORAZA</h2>
          <p className="text-emerald-100">
            Ваше пожертвование помогает развивать приложение и сохранять крымскотатарскую культуру
          </p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm border border-gray-100 mb-6">
          <h3 className="font-semibold text-gray-800 mb-4">Ссылка для поддержки</h3>
          <div className="flex items-center gap-2 mb-4">
            <input type="text" value={SUPPORT_URL} readOnly
              className="flex-1 px-4 py-3 border border-gray-200 rounded-lg text-sm bg-gray-50" />
            <button onClick={handleCopy}
              className="p-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
              {copied ? <Check className="w-5 h-5 text-emerald-500" /> : <Copy className="w-5 h-5 text-gray-400" />}
            </button>
          </div>
          <button onClick={() => {
            reachGoal('support_pay_click');
            window.open(SUPPORT_URL, '_blank', 'noopener,noreferrer');
          }}
            className="w-full bg-emerald-500 text-white font-semibold py-4 rounded-xl hover:bg-emerald-600 transition-colors flex items-center justify-center gap-2">
            <Heart className="w-5 h-5" />
            <span>Перейти к оплате</span>
            <ExternalLink className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
            <h3 className="font-semibold text-gray-800 mb-2">Куда пойдут средства?</h3>
            <ul className="space-y-2 text-sm text-gray-600">
              {['Разработка и улучшение приложения', 'Серверные расходы и хостинг', 'Создание нового контента', 'Поддержка крымскотатарской культуры'].map(item => (
                <li key={item} className="flex items-start gap-2">
                  <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full mt-2 flex-shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white rounded-xl p-4 shadow-sm border border-gray-100">
            <h3 className="font-semibold text-gray-800 mb-3">Другие способы поддержки</h3>
            <div className="space-y-3">
              {TELEGRAM_CHANNEL_URL && (
                <a
                  href={TELEGRAM_CHANNEL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <MessageCircle className="w-5 h-5 text-blue-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-800">Telegram канал</p>
                    <p className="text-sm text-gray-500">Подпишитесь и расскажите друзьям</p>
                  </div>
                  <ExternalLink className="w-4 h-4 text-gray-400 flex-shrink-0" />
                </a>
              )}
              <button
                type="button"
                onClick={handleShare}
                className="w-full flex items-center gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors text-left"
              >
                <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Share2 className="w-5 h-5 text-indigo-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-800">Поделиться проектом</p>
                  <p className="text-sm text-gray-500">Расскажите об ORAZA близким и друзьям</p>
                </div>
              </button>
              <a href="mailto:support@oraza.ru" className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
                <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <Mail className="w-5 h-5 text-amber-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-800">Написать нам</p>
                  <p className="text-sm text-gray-500">support@oraza.ru</p>
                </div>
                <ExternalLink className="w-4 h-4 text-gray-400 flex-shrink-0" />
              </a>
            </div>
          </div>
        </div>

        <div className="mt-6 text-center">
          <p className="text-gray-500 text-sm">Спасибо за вашу поддержку! 🙏</p>
          <p className="text-gray-400 text-xs mt-1">Сесинъизге рахмет! 🙏</p>
        </div>
      </div>
    </div>
  );
}

export default Support;
