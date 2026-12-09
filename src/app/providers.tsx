import { useEffect, useState, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { ThemeProvider } from '../lib/theme-provider'
import { AuthContext, type AuthStatus } from './auth-context'
import { SessionRoleProvider } from './session-role-provider'
import { isPermanentQueryError } from '../lib/query-retry'
import { createAuthUserTracker } from '../lib/auth-user-tracker'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        // Permanent client errors (RLS denials, non-expiry PostgREST auth
        // codes) won't recover on retry; transient failures - including an
        // expired access token, which supabase-js refreshes in the
        // background - get up to two retries.
        if (isPermanentQueryError(error)) return false
        return failureCount < 2
      },
    },
  },
})

export function SupabaseProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthStatus>({ state: 'unconfigured' })
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!supabase) {
      setAuth({ state: 'unconfigured' })
      return
    }

    setAuth({ state: 'loading' })

    // Only onAuthStateChange feeds the tracker: it emits INITIAL_SESSION, and
    // a late getSession() result must not reorder the user sequence.
    const observeAuthUser = createAuthUserTracker(() => queryClient.clear())

    supabase.auth.getSession().then(({ data }) => {
      const s = data.session
      if (s?.user) {
        setAuth({
          state: 'signedIn',
          userId: s.user.id,
          email: s.user.email,
        })
      } else {
        setAuth({ state: 'signedOut' })
      }
    })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      observeAuthUser(session?.user?.id ?? null)
      if (session?.user) {
        setAuth({
          state: 'signedIn',
          userId: session.user.id,
          email: session.user.email,
        })
      } else {
        setAuth({ state: 'signedOut' })
      }
    })

    return () => sub.subscription.unsubscribe()
  }, [queryClient])

  return <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <SupabaseProvider>
          <SessionRoleProvider>{children}</SessionRoleProvider>
        </SupabaseProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
