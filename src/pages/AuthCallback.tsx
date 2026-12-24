import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'

function AuthCallback() {
  const navigate = useNavigate()

  useEffect(() => {
    let completed = false
    let timeoutId: number | undefined

    const finish = (path: string) => {
      if (completed) return
      completed = true
      if (timeoutId !== undefined) window.clearTimeout(timeoutId)
      navigate(path, { replace: true })
    }

    const fail = (message: string) => {
      toast.error(message)
      finish(`/login?auth_error=${encodeURIComponent(message)}`)
    }

    const searchParams = new URLSearchParams(window.location.search)
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))

    const authError =
      searchParams.get('error') ||
      hashParams.get('error') ||
      searchParams.get('error_code') ||
      hashParams.get('error_code')
    if (authError) {
      const errorDesc =
        searchParams.get('error_description') ||
        hashParams.get('error_description') ||
        'Ошибка авторизации'
      fail(errorDesc)
      return
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        finish('/profile')
      }
    })

    const code = searchParams.get('code') || hashParams.get('code')
    const hasAuthParams =
      Boolean(code) ||
      searchParams.has('token_hash') ||
      hashParams.has('access_token') ||
      hashParams.has('refresh_token')

    const resolveSession = async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (completed) return
      if (session) {
        finish('/profile')
        return
      }

      if (code) {
        const { data, error } = await supabase.auth.exchangeCodeForSession(code)
        if (completed) return
        if (data?.session) {
          finish('/profile')
          return
        }
        if (error) {
          const { data: { session: retrySession } } = await supabase.auth.getSession()
          if (completed) return
          if (retrySession) {
            finish('/profile')
            return
          }
          fail(error.message || 'Не удалось завершить вход. Попробуйте ещё раз.')
          return
        }
      }

      if (!hasAuthParams) {
        finish('/login')
        return
      }

      timeoutId = window.setTimeout(() => {
        if (!completed) {
          fail('Не удалось завершить вход. Попробуйте ещё раз.')
        }
      }, 8000)
    }

    resolveSession()

    return () => {
      completed = true
      if (timeoutId !== undefined) window.clearTimeout(timeoutId)
      subscription.unsubscribe()
    }
  }, [navigate])

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="text-center">
        <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-gray-600">Выполняем вход...</p>
      </div>
    </div>
  )
}

export default AuthCallback
