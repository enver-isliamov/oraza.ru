import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { Session, User } from '@supabase/supabase-js'
import useSWR, { mutate } from 'swr'
import { supabase, Profile } from '../lib/supabase'
import i18n from '../i18n'

type AuthContextValue = {
  session: Session | null
  user: User | null
  profile: Profile | null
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

  const { data: profile, isLoading: profileLoading } = useSWR(
    user ? `profile_${user.id}` : null,
    async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, name, username, avatar_url, role, provider, language, village, trust_score, badges, created_at')
        .eq('id', user!.id)
        .single()
      if (error) throw error
      if (data && data.language && data.language !== i18n.language) {
        i18n.changeLanguage(data.language)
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

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile: profile || null,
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
