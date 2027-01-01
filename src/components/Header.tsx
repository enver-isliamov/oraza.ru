import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { User, MapPin, ChevronLeft, Bell, Heart } from 'lucide-react'
import { mutate } from 'swr'
import { useAuth } from '../hooks/useAuth'
import { useNotifications } from '../hooks/useNotifications'
import { supabase } from '../lib/supabase'
import { reachGoal } from '../lib/analytics'
import { APP_LANGUAGES, AppLanguage, normalizeAppLanguage } from '../lib/crhTranslit'
import { Button } from './ui/button'

const LANG_BADGE_LABEL: Record<AppLanguage, string> = {
  ru: 'RU',
  'crh-Cyrl': 'КъРМ',
  'crh-Latn': 'QRM',
}

export default function Header() {
  const navigate = useNavigate()
  const location = useLocation()
  const { t, i18n } = useTranslation()
  const { user, isAuthenticated, profile } = useAuth()
  const { unreadCount } = useNotifications(profile?.id ?? null)
  const [avatarError, setAvatarError] = useState(false)

  useEffect(() => {
    setAvatarError(false)
  }, [profile?.avatar_url])

  const currentLang = normalizeAppLanguage(i18n.language)

  const handleCycleLanguage = async () => {
    const idx = APP_LANGUAGES.indexOf(currentLang)
    const nextLang = APP_LANGUAGES[(idx + 1) % APP_LANGUAGES.length]
    await i18n.changeLanguage(nextLang)
    reachGoal('language_changed', { lang: nextLang, source: 'header' })
    if (user) {
      if (profile) {
        void mutate(`profile_${user.id}`, { ...profile, language: nextLang }, false)
      }
      try {
        await supabase.from('profiles').update({ language: nextLang }).eq('id', user.id)
      } catch {
        // Ignore profile language sync errors; localStorage already updated by i18next
      }
    }
  }

  const isLogin = location.pathname === '/login'
  const isCallback = location.pathname === '/auth/callback'
  const sectionPaths = ['/village-meetings', '/micro-yardym', '/rituals', '/ethno-calendar']
  const showBack = location.pathname !== '/' && !isLogin && !isCallback && !sectionPaths.includes(location.pathname)

  return (
    <header
      data-testid="app-header"
      className="bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 safe-area-top border-b border-border"
    >
      <div className="flex items-center justify-between px-4 py-3 gap-2">
        {/* Left: back or logo */}
        <div className="flex items-center gap-2 min-w-0">
          {showBack ? (
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)} className="flex-shrink-0 -ml-2 h-9 w-9">
              <ChevronLeft className="w-5 h-5 text-foreground" />
            </Button>
          ) : null}
          <button onClick={() => navigate('/')} className="flex items-center gap-1 min-w-0">
            <span className="text-xl font-bold text-primary">ORAZA</span>
            <span className="text-xs text-muted-foreground hidden sm:inline">.RU</span>
          </button>
        </div>

        {/* Right: location + lang + support + bell + profile */}
        <div className="flex items-center gap-1 flex-shrink-0">
          <div className="hidden sm:flex items-center gap-1 text-muted-foreground mr-1">
            <MapPin className="w-3.5 h-3.5" />
            <span className="text-xs">{t('header.region_crimea')}</span>
          </div>

          <button
            type="button"
            onClick={handleCycleLanguage}
            aria-label={t('header.language_aria')}
            title={t('header.language_aria')}
            className="h-8 px-2 rounded-lg border border-border bg-background hover:bg-accent text-[11px] font-bold tracking-tight text-foreground transition-colors"
          >
            {LANG_BADGE_LABEL[currentLang]}
          </button>

          {/* Support icon */}
          <Button variant="ghost" size="icon" onClick={() => navigate('/support')} className="h-9 w-9 text-rose-500 hover:text-rose-600 hover:bg-rose-50">
            <Heart className="w-5 h-5 fill-current" />
          </Button>

          {/* Notification bell - only when logged in */}
          {isAuthenticated && !isLogin && (
            <Button variant="ghost" size="icon" onClick={() => navigate('/notifications')} className="relative h-9 w-9">
              <Bell className="w-5 h-5 text-muted-foreground" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-destructive text-destructive-foreground text-[9px] font-bold rounded-full flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </Button>
          )}

          {/* Profile button */}
          {!isLogin && !isCallback && (
            <Button
              variant={isAuthenticated ? "secondary" : "default"}
              size="sm"
              onClick={() => navigate(isAuthenticated ? '/profile' : '/login')}
              className="rounded-full gap-1.5 pl-2 pr-3"
            >
              {profile?.avatar_url && !avatarError ? (
                <img
                  src={profile.avatar_url}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarError(true)}
                  className="w-5 h-5 rounded-full object-cover"
                />
              ) : (
                <User className="w-4 h-4" />
              )}
              <span className="max-w-[76px] truncate">
                {isAuthenticated ? (profile?.name?.split(' ')[0] || t('header.profile')) : t('header.login')}
              </span>
            </Button>
          )}
        </div>
      </div>
    </header>
  )
}
