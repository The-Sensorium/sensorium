import { useEffect, useState, type ReactNode } from 'react'
import { AppState, Platform } from 'react-native'
import { setAudioModeAsync } from 'expo-audio'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { startSupabaseAutoRefresh, stopSupabaseAutoRefresh, supabase, teardownRealtime } from './lib/supabase'
import { clearPushBadge, refreshPushToken, registerPushToken } from './lib/push'
import { setupQueryFocusManager, setupQueryOnlineManager } from './lib/query-online'
import { isPermanentQueryError } from './lib/query-retry'
import { createAuthUserTracker } from './lib/auth-user-tracker'
import { clearAuthLinkCache } from './lib/deep-links'
import { AuthContext, type AuthStatus } from './auth-context'
import { ThemeChoiceProvider } from './lib/theme-choice'
import { ensureLiveKitGlobals } from './lib/livekit'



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

export function AppProviders({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthStatus>({ state: 'loading' })

  // iOS mutes playback with the silent switch on until a mode is set, which
  // would silence voice notes. Set once at startup: changing the mode later
  // stops active recordings and would override the audio session of a call.
  useEffect(() => {
    if (Platform.OS !== 'ios') return
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {})
  }, [])

  useEffect(() => {
    ensureLiveKitGlobals()
    const teardownOnline = setupQueryOnlineManager()
    const teardownFocus = setupQueryFocusManager()
    if (!supabase) {
      setAuth({ state: 'unconfigured' })
      return () => {
        teardownOnline()
        teardownFocus()
      }
    }
    // Only onAuthStateChange feeds the tracker: it emits INITIAL_SESSION, and
    // a late getSession() result must not reorder the user sequence.
    const observeAuthUser = createAuthUserTracker(() => {
      queryClient.clear()
      clearAuthLinkCache()
    })
    supabase.auth.getSession().then(({ data }) => {
      const s = data.session
      if (s?.user) {
        setAuth({ state: 'signedIn', userId: s.user.id, email: s.user.email })
        void registerPushToken()
      } else {
        setAuth({ state: 'signedOut' })
      }
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      observeAuthUser(session?.user?.id ?? null)
      if (session?.user) {
        setAuth({ state: 'signedIn', userId: session.user.id, email: session.user.email })
        void registerPushToken()
      } else {
        setAuth({ state: 'signedOut' })
        void teardownRealtime()
        void clearPushBadge()
      }
    })
    return () => {
      sub.subscription.unsubscribe()
      teardownOnline()
      teardownFocus()
    }
  }, [])

  useEffect(() => {
    if (auth.state !== 'signedIn') return
    let lastRefresh = 0
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        startSupabaseAutoRefresh()
        const now = Date.now()
        if (now - lastRefresh > 60_000) {
          lastRefresh = now
          void refreshPushToken()
        }
      } else {
        stopSupabaseAutoRefresh()
      }
    })
    return () => sub.remove()
  }, [auth])

  return (
    <ThemeChoiceProvider>
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={auth}>{children}</AuthContext.Provider>
      </QueryClientProvider>
    </ThemeChoiceProvider>
  )
}
