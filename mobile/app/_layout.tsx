import { useEffect, useMemo, type ReactNode } from 'react'
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider,
  Stack,
  router,
  useSegments,
  type ErrorBoundaryProps,
} from 'expo-router'
import * as Linking from 'expo-linking'
import * as Sentry from '@sentry/react-native'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import * as SystemUI from 'expo-system-ui'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { SpecialElite_400Regular, useFonts } from '@expo-google-fonts/special-elite'
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans'
import { hideNativeSplash } from '../src/components/AnimatedSplash'
import { AppErrorScreen } from '../src/components/AppErrorScreen'
import { OfflineBanner } from '../src/components/OfflineBanner'
import { AppProviders } from '../src/app-providers'
import { initSentry } from '../src/lib/sentry'
import { useDismissKeyboardOnNavigate } from '../src/lib/use-dismiss-keyboard-on-navigate'
import { colors, darkColors } from '../src/lib/theme-tokens'
import { useResolvedScheme } from '../src/lib/theme-choice'
import { handleAuthCallback } from '../src/lib/deep-links'
import { goHome, resetTo } from '../src/lib/auth-navigation'

initSentry()
void SplashScreen.preventAutoHideAsync()

function useAuthDeepLinks() {
  useEffect(() => {
    async function consume(url: string) {
      if (!/^sensorium:\/\//i.test(url) && !/^exp:\/\//i.test(url)) return
      // No path filter: OAuth callbacks must be handled here too. Cold starts
      // and OS-delivered links never reach signInWithGoogle's
      // openAuthSessionAsync result, and duplicate exchanges of the same
      // single-use code are deduped inside handleAuthCallback.
      try {
        const result = await handleAuthCallback(url)
        if (result === 'recovery') resetTo('/(auth)/reset-password')
        else if (result === 'session') goHome()
      } catch (err) {
        console.warn('Auth link failed', err instanceof Error ? err.message : 'unknown')
      }
    }
    void Linking.getInitialURL().then((url) => {
      if (url) void consume(url)
    })
    const sub = Linking.addEventListener('url', ({ url }) => void consume(url))
    return () => sub.remove()
  }, [])
}

function RootLayout() {
  useAuthDeepLinks()
  useDismissKeyboardOnNavigate()
  const segments = useSegments()
  const [fontsLoaded, fontError] = useFonts({
    SpecialElite_400Regular,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  })

  // Deep-link cold starts land directly on a non-index route, so the animated
  // splash never mounts - release the native splash here instead. The normal
  // index path (empty segments) is still owned by AnimatedSplash's onLayout,
  // with this timeout as a last resort if it ever fails to mount.
  useEffect(() => {
    if (!fontsLoaded && !fontError) return
    if (segments.length > 0) hideNativeSplash()
    const fallback = setTimeout(hideNativeSplash, 5000)
    return () => clearTimeout(fallback)
  }, [fontsLoaded, fontError, segments])

  if (!fontsLoaded && !fontError) return null
  return (
    <Sentry.GlobalErrorBoundary
      onReset={() => {
        try {
          router.replace('/')
        } catch {
          // The router can be unavailable when the error happens before it mounts.
        }
      }}
      fallback={({ resetError }) => <AppErrorScreen retry={resetError} />}
    >
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
    <KeyboardProvider>
    <AppProviders>
      <ThemedStatusBar />
      <OfflineBanner />
      <ThemedNavigator>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="auth/callback" />
          <Stack.Screen name="auth/confirm" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(onboarding)" />
          <Stack.Screen name="(app)" />
          <Stack.Screen name="restricted" />
          <Stack.Screen name="appeal" />
          <Stack.Screen name="privacy-policy" />
          <Stack.Screen name="terms" />
          <Stack.Screen name="child-safety" />
        </Stack>
      </ThemedNavigator>
    </AppProviders>
    </KeyboardProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
    </Sentry.GlobalErrorBoundary>
  )
}

function ThemedNavigator({ children }: { children: ReactNode }) {
  const scheme = useResolvedScheme()
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme
  const palette = scheme === 'dark' ? darkColors : colors
  const theme = useMemo(
    () => ({
      ...base,
      colors: {
        ...base.colors,
        background: palette.background,
        card: palette.surface,
        text: palette.onBackground,
        border: palette.outlineVariant,
        primary: palette.primary,
        notification: palette.error,
      },
    }),
    [base, palette],
  )
  return <ThemeProvider value={theme}>{children}</ThemeProvider>
}

// The Android window shows through the transparent system bars, so it must
// follow the theme or a white band appears above and below the app.
function ThemedStatusBar() {
  const scheme = useResolvedScheme()
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(scheme === 'dark' ? darkColors.background : colors.background)
  }, [scheme])
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
}

function RootErrorBoundary({ retry }: ErrorBoundaryProps) {
  return <AppErrorScreen retry={retry} />
}

const SentryErrorBoundary = Sentry.wrapExpoRouterErrorBoundary(RootErrorBoundary)
const SentryRootLayout = Sentry.wrap(RootLayout)

export { SentryErrorBoundary as ErrorBoundary }
export default SentryRootLayout
