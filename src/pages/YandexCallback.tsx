import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'

export const YANDEX_NONCE_KEY = 'oraza_yandex_oauth_nonce'

export default function YandexCallback() {
  const navigate = useNavigate()
  const { t } = useTranslation()
  const tRef = useRef(t)
  tRef.current = t

  useEffect(() => {
    let cancelled = false

    const fail = (message: string) => {
      if (cancelled) return
      try {
        sessionStorage.removeItem(YANDEX_NONCE_KEY)
      } catch {
        // Ignore storage errors
      }
      toast.error(message)
      navigate(`/login?auth_error=${encodeURIComponent(message)}`, { replace: true })
    }

    const params = new URLSearchParams(window.location.search)
    const oauthErr = params.get('error')
    if (oauthErr) {
      fail(params.get('error_description') || tRef.current('auth.yandex_error'))
      return
    }

    const code = params.get('code')
    const state = params.get('state')
    let nonce = ''
    try {
      nonce = sessionStorage.getItem(YANDEX_NONCE_KEY) || ''
    } catch {
      nonce = ''
    }

    if (!code || !state || !nonce) {
      fail(tRef.current('auth.yandex_error'))
      return
    }

    const complete = async () => {
      try {
        const { data, error } = await supabase.functions.invoke('yandex-auth', {
          body: { action: 'exchange', code, state, nonce },
        })
        if (cancelled) return

        if (error || !data?.token_hash) {
          fail(tRef.current('auth.yandex_error'))
          return
        }

        const otpType = data.type === 'signup' ? 'signup' : 'magiclink'
        const { error: verifyError } = await supabase.auth.verifyOtp({
          token_hash: String(data.token_hash),
          type: otpType,
        })
        if (cancelled) return

        try {
          sessionStorage.removeItem(YANDEX_NONCE_KEY)
        } catch {
          // Ignore storage errors
        }

        if (verifyError) {
          fail(verifyError.message || tRef.current('auth.yandex_error'))
          return
        }

        navigate('/profile', { replace: true })
      } catch {
        fail(tRef.current('auth.yandex_error'))
      }
    }

    complete()
    return () => {
      cancelled = true
    }
  }, [navigate])

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="text-center">
        <div className="w-12 h-12 border-4 border-red-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-gray-600">{t('auth.yandex_loading')}</p>
      </div>
    </div>
  )
}
