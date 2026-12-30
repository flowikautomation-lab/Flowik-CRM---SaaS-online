import React, { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { Tables } from '@/types/database'

type Profile = Tables<'profiles'>

interface AuthContextType {
  session: Session | null
  user: User | null
  profile: Profile | null
  loading: boolean
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  markTourCompletedLocal: (completedAt: string) => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)

  const loadProfile = async (userId: string) => {
    try {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle()
      setProfile(data)
    } catch (err) {
      console.warn('Aviso ao carregar profile:', err)
      setProfile(null)
    }
  }

  const hydrateSeqRef = useRef(0)

  useEffect(() => {
    let mounted = true
    let resolvedInitial = false

    const hydrate = async (nextSession: Session | null, allowFallbackCheck = false) => {
      const seq = ++hydrateSeqRef.current
      if (!mounted) return

      let effectiveSession = nextSession
      if (!effectiveSession && allowFallbackCheck) {
        try {
          const { data: userData } = await supabase.auth.getUser()
          if (userData?.user) {
            const { data: sessionData } = await supabase.auth.getSession()
            if (sessionData.session) {
              effectiveSession = sessionData.session
            } else {
              const { data: refreshed } = await supabase.auth.refreshSession()
              effectiveSession = refreshed.session ?? null
            }
          }
        } catch {
          // Proceed as unauthenticated if fallback check fails
        }
      }

      if (!mounted || seq !== hydrateSeqRef.current) return
      setSession(effectiveSession)
      if (effectiveSession?.user) {
        await loadProfile(effectiveSession.user.id)
      } else {
        setProfile(null)
      }
      if (mounted && seq === hydrateSeqRef.current) {
        resolvedInitial = true
        setLoading(false)
      }
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        void hydrate(nextSession, event === 'INITIAL_SESSION')
        return
      }
      if (!mounted) return
      setSession(nextSession)
      if (nextSession?.user) {
        void loadProfile(nextSession.user.id)
      } else {
        setProfile(null)
      }
    })

    supabase.auth.getSession().then(({ data: { session: initialSession } }) => {
      if (!resolvedInitial) {
        void hydrate(initialSession, true)
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  const signOut = async () => {
    await supabase.auth.signOut()
    localStorage.removeItem('tenant-id')
  }

  const refreshProfile = async () => {
    const userId = session?.user?.id
    if (userId) {
      await loadProfile(userId)
    }
  }

  const markTourCompletedLocal = (completedAt: string) => {
    setProfile((prev) => (prev ? { ...prev, crm_tour_completed_at: completedAt } : prev))
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        loading,
        signOut,
        refreshProfile,
        markTourCompletedLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth deve ser usado dentro de AuthProvider')
  return ctx
}
