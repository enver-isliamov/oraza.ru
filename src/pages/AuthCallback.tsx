import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { supabase } from '../lib/supabase'

function AuthCallback() {
  const navigate = useNavigate()

  useEffect(() => {
    let completed = false
    let timeoutId: number | undefined

    const finish = (path: '/profile' | '/login') => {
      if (completed) return
      completed = true
      if (timeoutId !== undefined) window.clearTimeout(timeoutId)
      navigate(path, { replace: true })
    }

    const searchParams = new URLSearchParams(window.location.search)
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))

    const authError = searchParams.get('error') || hashParams.get('error')
    if (authError) {
      const errorDesc =
        searchParams.get('error_description') ||
        hashParams.get('error_description') ||
        'Ошибка авторизации'
      toast.error(errorDesc)
      finish('/login')
      return
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        finish('/profile')
      }
    })

    const hasAuthParams =
      searchParams.has('code') ||
      searchParams.has('token_hash') ||
      hashParams.has('access_token') ||
      hashParams.has('refresh_token') ||
      hashParams.has('code')

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (completed) return
      if (session) {
        finish('/profile')
        return
      }
      if (!hasAuthParams) {
        finish('/login')
        return
      }
      timeoutId = window.setTimeout(() => {
        if (!completed) {
          toast.error('Не удалось завершить вход. Попробуйте ещё раз.')
          finish('/login')
        }
      }, 6000)
    })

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
