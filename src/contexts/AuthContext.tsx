import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { Session, User } from '@supabase/supabase-js'
import useSWR, { mutate } from 'swr'
import { supabase, Profile } from '../lib/supabase'
import i18n from '../i18n'
import { normalizeAppLanguage } from '../lib/crhTranslit'

type AuthContextValue = {
  session: Session | null
  user: User | null
  profile: Profile | null
  profileError: string | null
  loading: boolean
  isAuthenticated: boolean
  signInWithMagicLink: (email: string) => ReturnType<typeof supabase.auth.signInWithOtp>
  signInWithGoogle: () => ReturnType<typeof supabase.auth.signInWithOAuth>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<unknown> | void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState(true)

  const { data: profile, error: profileSWRerror, isLoading: profileLoading } = useSWR(
    user ? `profile_${user.id}` : null,
    async () => {
      const selectColumns =
        'id, name, username, avatar_url, role, provider, language, village, village_id, trust_score, badges, created_at'

      let { data, error } = await supabase
        .from('profiles')
        .select(selectColumns)
        .eq('id', user!.id)
        .maybeSingle()

      if (error) {
        console.error('Profile fetch error:', error)
        const minimal = await supabase
          .from('profiles')
          .select('id, name, avatar_url, role, created_at')
          .eq('id', user!.id)
          .maybeSingle()
        if (!minimal.error && minimal.data) {
          return {
            ...minimal.data,
            language: 'ru',
          } as Profile
        }
        throw new Error(error.message || 'Profile fetch failed')
      }

      if (!data) {
        await supabase.rpc('ensure_own_profile')
        const retry = await supabase
          .from('profiles')
          .select(selectColumns)
          .eq('id', user!.id)
          .maybeSingle()
        if (retry.error) {
          console.error('Profile retry fetch error:', retry.error)
          throw new Error(retry.error.message || 'Profile fetch failed')
        }
        data = retry.data
      }

      if (!data) {
        const meta = user!.user_metadata as Record<string, unknown> | undefined
        const appMeta = user!.app_metadata as Record<string, unknown> | undefined
        const fallbackName =
          (typeof meta?.full_name === 'string' && meta.full_name.trim()) ||
          (typeof meta?.name === 'string' && meta.name.trim()) ||
          user!.email?.split('@')[0] ||
          'Пользователь'
        const fallbackAvatar =
          (typeof meta?.avatar_url === 'string' && meta.avatar_url) ||
          (typeof meta?.picture === 'string' && meta.picture) ||
          null
        const fallbackProvider =
          typeof appMeta?.provider === 'string' && appMeta.provider
            ? appMeta.provider
            : 'email'

        return {
          id: user!.id,
          name: fallbackName,
          avatar_url: fallbackAvatar,
          role: 'user',
          provider: fallbackProvider,
          language: 'ru',
          created_at: user!.created_at,
        } as Profile
      }

      if (data.language) {
        const normalizedProfileLang = normalizeAppLanguage(data.language)
        if (normalizedProfileLang !== normalizeAppLanguage(i18n.language)) {
          i18n.changeLanguage(normalizedProfileLang)
        }
      }
      return data as Profile
    }
  )

  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      if (!mounted) return
      setSession(initialSession)
      setUser(initialSession?.user ?? null)
      setAuthLoading(false)
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      setAuthLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  const signInWithMagicLink = (email: string) =>
    supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin + '/auth/callback' },
    })

  const signInWithGoogle = () =>
    supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/auth/callback' },
    })

  const signOut = async () => {
    const currentUserId = user?.id
    await supabase.auth.signOut()
    if (currentUserId) {
      await mutate(`profile_${currentUserId}`, null, false)
    }
  }

  const refreshProfile = () => (user ? mutate(`profile_${user.id}`) : undefined)

  const profileError =
    profileSWRerror instanceof Error
      ? profileSWRerror.message
      : profileSWRerror
        ? String(profileSWRerror)
        : null

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile: profile || null,
        profileError,
        loading: authLoading || Boolean(user && profileLoading),
        isAuthenticated: Boolean(session),
        signInWithMagicLink,
        signInWithGoogle,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuthContext(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}
