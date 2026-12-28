import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BookOpen } from 'lucide-react';
import { useRituals } from '../hooks/useRituals';
import { pickLocalizedText } from '../lib/crhTranslit';
import { useSeoMeta } from '../hooks/useSeoMeta';
import { STATIC_SEO_ROUTES } from '../lib/seo';
import SectionTabs from '../components/SectionTabs';

function Rituals() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { rituals, loading } = useRituals();
  const seo = STATIC_SEO_ROUTES['/rituals'];
  useSeoMeta({ title: seo.title, description: seo.description, canonicalPath: seo.path, ogImage: seo.ogImage });

  const getIcon = (iconName?: string) => {
    switch (iconName) {
      case 'ring':  return <div className="text-3xl">💍</div>;
      case 'users': return <div className="text-3xl">🤲</div>;
      case 'heart': return <div className="text-3xl">👶</div>;
      default:      return <BookOpen className="w-8 h-8 text-emerald-600" />;
    }
  };

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      <SectionTabs />
      
      <div className="p-4 pb-20">
        <h2 className="text-lg font-bold text-gray-800 mb-3">{t('rituals.protocols')}</h2>

        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-32 bg-white rounded-xl animate-pulse border border-gray-100" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {rituals.map(ritual => (
              <button
                key={ritual.id}
                onClick={() => navigate(`/rituals/${ritual.id}`)}
                className="bg-white rounded-xl p-4 shadow-sm border border-gray-100 text-left touch-feedback hover:border-emerald-200 transition-colors"
              >
                <div className="mb-3">{getIcon(ritual.icon)}</div>
                <h3 className="font-semibold text-gray-800">{pickLocalizedText(ritual.title, ritual.title_crh, i18n.language)}</h3>
                <p className="text-sm text-gray-500">{pickLocalizedText(ritual.subtitle || '', ritual.subtitle_crh, i18n.language)}</p>
              </button>
            ))}
          </div>
        )}

        <div className="mt-6 bg-emerald-50 border border-emerald-200 rounded-xl p-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 bg-emerald-100 rounded-lg flex items-center justify-center flex-shrink-0">
              <BookOpen className="w-5 h-5 text-emerald-600" />
            </div>
            <div>
              <h3 className="font-semibold text-emerald-800 mb-1">{t('rituals.about_title')}</h3>
              <p className="text-sm text-emerald-700">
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
