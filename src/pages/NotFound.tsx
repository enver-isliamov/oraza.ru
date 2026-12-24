import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Compass, ArrowLeft, Home } from 'lucide-react'
import { Button } from '../components/ui/button'

export default function NotFound() {
  const navigate = useNavigate()
  const { t } = useTranslation()

  return (
    <div className="min-h-[65vh] flex items-center justify-center p-6 animate-fade-in">
      <div className="max-w-sm w-full text-center space-y-5">
        <div className="w-20 h-20 rounded-3xl bg-emerald-50 border border-emerald-100 flex items-center justify-center mx-auto">
          <Compass className="w-10 h-10 text-emerald-600" />
        </div>
        <div className="space-y-2">
          <p className="text-sm font-bold text-emerald-600 tracking-widest">404</p>
          <h1 className="text-2xl font-bold text-gray-900">{t('not_found.title')}</h1>
          <p className="text-sm text-gray-500 leading-relaxed">{t('not_found.desc')}</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate(-1)}
            className="gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t('common.back')}</span>
          </Button>
          <Button
            type="button"
            onClick={() => navigate('/')}
            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            <Home className="w-4 h-4" />
            <span>{t('not_found.go_home')}</span>
          </Button>
        </div>
      </div>
    </div>
  )
}
