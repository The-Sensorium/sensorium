import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import { confirmEmailLink } from '../../src/lib/deep-links'
import { goHome, resetTo } from '../../src/lib/auth-navigation'
import { authErrorMessage } from '../../src/lib/error'
import { AuthLink, AuthShell, ErrorText, LoadingView, MutedCenter } from '../../src/components/ui'

// Verified https email links (https://<site>/auth/confirm?token_hash=...&type=...)
// open here. Unlike the web page this verifies straight away: the user tapped
// the link, and mail scanners cannot open the app.
export default function ConfirmEmailLink() {
  const params = useLocalSearchParams<{ token_hash?: string; type?: string }>()
  const tokenHash = typeof params.token_hash === 'string' ? params.token_hash : ''
  const type = typeof params.type === 'string' ? params.type : ''
  const recovery = type === 'recovery'
  const [failed, setFailed] = useState<{ tokenHash: string; message: string } | null>(null)

  useEffect(() => {
    if (!tokenHash || !type) return
    let live = true
    confirmEmailLink(tokenHash, type).then(
      (result) => {
        if (!live) return
        if (result === 'recovery') resetTo('/(auth)/reset-password')
        else goHome()
      },
      (err: unknown) => {
        if (live) setFailed({ tokenHash, message: authErrorMessage(err) })
      },
    )
    return () => {
      live = false
    }
  }, [tokenHash, type])

  const message =
    !tokenHash || !type
      ? 'This link is not valid. Open the most recent email from us.'
      : failed?.tokenHash === tokenHash
        ? failed.message
        : null

  if (!message) {
    return (
      <AuthShell title="Confirming your link">
        <View style={{ alignItems: 'center' }}>
          <LoadingView label="Confirming…" />
        </View>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Link not confirmed">
      <ErrorText message={message} />
      <View style={{ marginTop: 24 }}>
        <MutedCenter>
          {recovery ? (
            <AuthLink href="/(auth)/forgot-password">Request a new link</AuthLink>
          ) : (
            <AuthLink href="/(auth)/login">Back to sign in</AuthLink>
          )}
        </MutedCenter>
      </View>
    </AuthShell>
  )
}
