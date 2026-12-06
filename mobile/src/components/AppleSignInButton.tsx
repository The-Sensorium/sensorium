import { useEffect, useState } from 'react'
import { View } from 'react-native'
import * as AppleAuthentication from 'expo-apple-authentication'
import { isAppleSignInAvailable, signInWithApple } from '../lib/apple-auth'
import { toErrorMessage } from '../lib/error'
import { useResolvedScheme } from '../lib/theme-choice'
import { radii } from '../lib/theme-tokens'

/** Apple's own button (required by Apple's HIG), shown on iOS only. Renders
 * nothing where Sign in with Apple is unavailable. */
export function AppleSignInButton({
  disabled,
  onBusyChange,
  onSignedIn,
  onError,
}: {
  disabled?: boolean
  onBusyChange: (busy: boolean) => void
  onSignedIn: () => void
  onError: (message: string) => void
}) {
  const scheme = useResolvedScheme()
  const [available, setAvailable] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    void isAppleSignInAvailable().then((ok) => {
      if (active) setAvailable(ok)
    })
    return () => {
      active = false
    }
  }, [])

  if (!available) return null

  async function onPress() {
    if (busy || disabled) return
    setBusy(true)
    onBusyChange(true)
    try {
      const outcome = await signInWithApple()
      if (outcome === 'success') onSignedIn()
    } catch (err) {
      onError(toErrorMessage(err, 'Something went wrong.'))
    } finally {
      setBusy(false)
      onBusyChange(false)
    }
  }

  const inactive = busy || disabled
  return (
    <View
      pointerEvents={inactive ? 'none' : 'auto'}
      style={{ marginBottom: 12, opacity: inactive ? 0.6 : 1 }}
    >
      <AppleAuthentication.AppleAuthenticationButton
        buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={
          scheme === 'dark'
            ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
            : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
        }
        cornerRadius={radii.xl}
        style={{ height: 48, width: '100%' }}
        onPress={() => void onPress()}
      />
    </View>
  )
}
