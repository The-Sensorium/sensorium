import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { useAuth } from '../../src/auth-context'
import { goHome } from '../../src/lib/auth-navigation'
import { requireSupabase } from '../../src/lib/supabase'
import { toErrorMessage } from '../../src/lib/error'
import { useCaptchaChallenge } from '../../src/lib/use-captcha-challenge'
import { captchaBypassAllowed } from '../../src/lib/captcha'
import { CaptchaSheet } from '../../src/components/captcha-sheet'
import { signInWithGoogle } from '../../src/lib/google-auth'
import { AppleSignInButton } from '../../src/components/AppleSignInButton'
import { AuthLink, AuthShell, ErrorText, Field, GoogleButton, MutedCenter, OrDivider, PasswordField, PrimaryButton } from '../../src/components/ui'

export default function LoginScreen() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [appleBusy, setAppleBusy] = useState(false)
  const captcha = useCaptchaChallenge()
  const auth = useAuth()

  useEffect(() => {
    if (auth.state === 'signedIn') goHome()
  }, [auth.state])

  async function doSubmit(captchaToken: string | null) {
    setError(null)
    setSubmitting(true)
    try {
      const supabase = requireSupabase()
      const { error } = await supabase.auth.signInWithPassword(
        captchaToken
          ? { email: email.trim(), password, options: { captchaToken } }
          : { email: email.trim(), password },
      )
      if (error) throw error
      goHome()
    } catch (err) {
      setError(toErrorMessage(err, 'Something went wrong.'))
    } finally {
      setSubmitting(false)
    }
  }

  function onSubmit() {
    if (submitting) return
    setError(null)
    if (!email.trim()) {
      setError('Please enter your email address.')
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }
    if (!captcha.challengeUrl) {
      if (!captchaBypassAllowed()) {
        setError('Human verification is unavailable. Please update the app and try again.')
        return
      }
      void doSubmit(null)
      return
    }
    captcha.openChallenge()
  }

  function handleSheetToken(token: string) {
    captcha.closeChallenge()
    void doSubmit(token)
  }

  async function onGoogle() {
    setError(null)
    setGoogleBusy(true)
    try {
      const outcome = await signInWithGoogle()
      if (outcome === 'success') goHome()
    } catch (err) {
      setError(toErrorMessage(err, 'Something went wrong.'))
    } finally {
      setGoogleBusy(false)
    }
  }

  function onAppleBusy(next: boolean) {
    if (next) setError(null)
    setAppleBusy(next)
  }

  const busy = submitting || googleBusy || appleBusy

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your clusters.">
      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="next"
      />
      <PasswordField
        label="Password"
        value={password}
        onChangeText={setPassword}
        autoComplete="password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={onSubmit}
      />
      <View style={{ alignItems: 'flex-end', marginBottom: 16 }}>
        <AuthLink href="/(auth)/forgot-password">Forgot password?</AuthLink>
      </View>
      <ErrorText message={error} />
      <PrimaryButton title="Login" onPress={onSubmit} loading={submitting} disabled={busy} />
      {captcha.challengeUrl && captcha.sheetOpen ? (
        <CaptchaSheet
          key={captcha.sheetKey}
          challengeUrl={captcha.challengeUrl}
          onToken={handleSheetToken}
          onClose={captcha.closeChallenge}
        />
      ) : null}
      <OrDivider />
      <AppleSignInButton disabled={busy} onBusyChange={onAppleBusy} onSignedIn={goHome} onError={setError} />
      <GoogleButton onPress={onGoogle} loading={googleBusy} disabled={busy} />
      <View style={{ marginTop: 24 }}>
        <MutedCenter>
          New here? <AuthLink href="/(auth)/signup">Create an account</AuthLink>
        </MutedCenter>
      </View>
    </AuthShell>
  )
}
