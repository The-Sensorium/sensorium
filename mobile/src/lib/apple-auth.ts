import { Platform } from 'react-native'
import * as AppleAuthentication from 'expo-apple-authentication'
import * as Crypto from 'expo-crypto'
import { requireSupabase } from './supabase'

type AppleCredential = AppleAuthentication.AppleAuthenticationCredential

/** Sign in with Apple is offered on iOS only; Android keeps Google and email. */
export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false
  return AppleAuthentication.isAvailableAsync()
}

function isCancel(err: unknown): boolean {
  return (err as { code?: unknown } | null)?.code === 'ERR_REQUEST_CANCELED'
}

/** Apple returns the name only on the first authorization, so it is joined
 * here and saved to user metadata for onboarding to prefill. */
export function appleFullName(name: AppleCredential['fullName']): string | null {
  if (!name) return null
  const joined = [name.givenName, name.familyName].filter((part) => part && part.trim()).join(' ').trim()
  return joined || null
}

export const APPLE_NO_EMAIL_MESSAGE =
  "Your Apple Account doesn't share an email address. Please continue with Google or sign up with email."

/** Sensorium needs an email for moderation, appeal and cluster notices.
 * Apple Accounts created with a phone number (India, mainland China) can omit
 * the email claim entirely, so the token is checked before any account is
 * created. The token's signature is verified by Supabase, not here. */
export function identityTokenHasEmail(identityToken: string): boolean {
  try {
    const part = identityToken.split('.')[1] ?? ''
    const padded = part.replace(/-/g, '+').replace(/_/g, '/')
    const json = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))
    const email = (JSON.parse(json) as { email?: unknown }).email
    return typeof email === 'string' && email.trim().length > 0
  } catch {
    return false
  }
}

async function requestCredential(
  scopes: AppleAuthentication.AppleAuthenticationScope[],
  nonce?: string,
): Promise<AppleCredential | null> {
  try {
    return await AppleAuthentication.signInAsync({ requestedScopes: scopes, nonce })
  } catch (err) {
    if (isCancel(err)) return null
    throw err
  }
}

/** Native Sign in with Apple. Apple signs the SHA-256 of the nonce into the
 * identity token and Supabase checks it against the raw nonce. */
export async function signInWithApple(): Promise<'success' | 'cancelled'> {
  const supabase = requireSupabase()
  const rawNonce = Crypto.randomUUID()
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce)
  const credential = await requestCredential(
    [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
    hashedNonce,
  )
  if (!credential) return 'cancelled'
  if (!credential.identityToken) throw new Error('Apple sign-in did not return an identity token.')
  if (!identityTokenHasEmail(credential.identityToken)) throw new Error(APPLE_NO_EMAIL_MESSAGE)

  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
    nonce: rawNonce,
  })
  if (error) throw error

  const fullName = appleFullName(credential.fullName)
  if (fullName) await supabase.auth.updateUser({ data: { full_name: fullName } }).catch(() => {})
  return 'success'
}

/** True when the signed-in account has an Apple identity linked. */
export async function hasAppleIdentity(): Promise<boolean> {
  const { data } = await requireSupabase().auth.getSession()
  const providers = data.session?.user.app_metadata?.providers
  return Array.isArray(providers) && providers.includes('apple')
}

type RevokeResult = { ok: boolean; error?: string }

/** Apple requires revoking the app's authorization when the account is
 * deleted. A fresh authorization code from the Apple sheet is exchanged and
 * revoked server-side by the revoke-apple-token Edge Function. */
export async function revokeAppleAuthorization(): Promise<'revoked' | 'cancelled'> {
  const credential = await requestCredential([])
  if (!credential) return 'cancelled'
  if (!credential.authorizationCode) throw new Error('Apple did not return an authorization code.')

  const { data, error } = await requireSupabase().functions.invoke<RevokeResult>('revoke-apple-token', {
    body: { authorizationCode: credential.authorizationCode },
  })
  if (error) throw new Error(error instanceof Error ? error.message : 'Apple revoke failed')
  if (!data?.ok) throw new Error(data?.error ?? 'Apple revoke failed')
  return 'revoked'
}

/** Runs before account deletion. Only a cancelled Apple sheet stops the
 * deletion: Apple also requires that deleting an account always works, so a
 * failed revoke (Apple down, function misconfigured, Expo Go token) is logged
 * and the deletion goes ahead. The revoke needs the native sheet, so it runs
 * on iOS only. */
export async function revokeAppleBeforeDelete(): Promise<'continue' | 'cancelled'> {
  try {
    if (Platform.OS !== 'ios' || !(await hasAppleIdentity())) return 'continue'
    return (await revokeAppleAuthorization()) === 'cancelled' ? 'cancelled' : 'continue'
  } catch (err) {
    console.warn('Apple revoke failed; deleting the account anyway', err)
    return 'continue'
  }
}
