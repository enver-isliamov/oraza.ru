import { Link, useNavigate } from 'react-router-dom'
import { ChevronLeft, Shield, Mail, FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LEGAL_CONTACT_EMAIL, LegalDocument, PRIVACY_CONTENT } from '../data/legalContent'
import { getCrhScript, toCrhScript } from '../lib/crhTranslit'
import { useSeoMeta } from '../hooks/useSeoMeta'
import { STATIC_SEO_ROUTES } from '../lib/seo'

function localizeLegalDoc(doc: LegalDocument, script: 'latn' | 'cyrl'): LegalDocument {
  if (script === 'latn') return doc
  return {
    title: toCrhScript(doc.title, 'cyrl'),
    subtitle: toCrhScript(doc.subtitle, 'cyrl'),
    updatedDate: toCrhScript(doc.updatedDate, 'cyrl'),
    intro: toCrhScript(doc.intro, 'cyrl'),
    sections: doc.sections.map((section) => ({
      heading: toCrhScript(section.heading, 'cyrl'),
      paragraphs: section.paragraphs.map((p) => toCrhScript(p, 'cyrl')),
      ...(section.bullets ? { bullets: section.bullets.map((b) => toCrhScript(b, 'cyrl')) } : {}),
    })),
  }
}

export default function PrivacyPolicy() {
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()
  const script = getCrhScript(i18n.language)
  const doc = script ? localizeLegalDoc(PRIVACY_CONTENT.crh, script) : PRIVACY_CONTENT.ru
  const seo = STATIC_SEO_ROUTES['/privacy']
  useSeoMeta({ title: seo.title, description: seo.description, canonicalPath: seo.path, ogImage: seo.ogImage })

  const handleBack = () => {
    if (window.history.length > 1) navigate(-1)
    else navigate('/')
  }

  return (
    <div className="animate-fade-in min-h-screen bg-gray-50">
      <div className="bg-white px-4 py-4 border-b border-gray-200">
        <button onClick={handleBack} className="flex items-center gap-1 text-gray-600 mb-2">
          <ChevronLeft className="w-5 h-5" />
          <span>{t('common.back')}</span>
        </button>
        <h1 className="text-xl font-bold text-gray-800">{doc.title}</h1>
      </div>

      <div className="p-4 pb-24 space-y-4">
        <div className="bg-gradient-to-br from-emerald-500 to-emerald-600 rounded-2xl p-5 text-white">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-lg leading-tight">{doc.title}</h2>
              <p className="text-xs text-emerald-100 mt-0.5">
                {t('legal.updated_label')}: {doc.updatedDate}
              </p>
            </div>
          </div>
          <p className="text-sm text-emerald-50 leading-relaxed">{doc.subtitle}</p>
        </div>

        <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
          <p className="text-sm text-gray-700 leading-relaxed">{doc.intro}</p>
        </div>

        {doc.sections.map((section) => (
          <section
            key={section.heading}
            className="bg-white rounded-xl p-5 shadow-sm border border-gray-100 space-y-3"
          >
            <h3 className="font-semibold text-gray-800">{section.heading}</h3>
            {section.paragraphs.map((paragraph, idx) => (
              <p key={idx} className="text-sm text-gray-600 leading-relaxed">
                {paragraph}
              </p>
            ))}
            {section.bullets && (
              <ul className="space-y-2 text-sm text-gray-600">
                {section.bullets.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full mt-2 flex-shrink-0" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}

        <div className="bg-white rounded-xl p-5 shadow-sm border border-gray-100 space-y-3">
          <h3 className="font-semibold text-gray-800">{t('legal.contact_title')}</h3>
          <p className="text-sm text-gray-600">{t('legal.contact_desc')}</p>
          <a
            href={`mailto:${LEGAL_CONTACT_EMAIL}`}
            className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <div className="w-9 h-9 bg-amber-100 rounded-lg flex items-center justify-center flex-shrink-0">
              <Mail className="w-4 h-4 text-amber-600" />
            </div>
            <span className="text-sm font-medium text-gray-800">{LEGAL_CONTACT_EMAIL}</span>
          </a>
          <Link
            to="/terms"
            className="flex items-center gap-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <div className="w-9 h-9 bg-emerald-100 rounded-lg flex items-center justify-center flex-shrink-0">
              <FileText className="w-4 h-4 text-emerald-600" />
            </div>
            <span className="text-sm font-medium text-gray-800">{t('legal.open_terms')}</span>
          </Link>
        </div>
      </div>
    </div>
  )
}
