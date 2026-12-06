import { beforeEach, describe, expect, it, vi } from 'vitest'

const platform = vi.hoisted(() => ({ OS: 'ios' }))
const apple = vi.hoisted(() => ({
  isAvailableAsync: vi.fn(),
  signInAsync: vi.fn(),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
}))
const auth = vi.hoisted(() => ({
  signInWithIdToken: vi.fn(),
  updateUser: vi.fn(),
  getSession: vi.fn(),
}))
const invoke = vi.hoisted(() => vi.fn())

vi.mock('react-native', () => ({ Platform: platform }))
vi.mock('expo-apple-authentication', () => apple)
vi.mock('expo-crypto', () => ({
  randomUUID: () => 'raw-nonce',
  digestStringAsync: vi.fn(async () => 'hashed-nonce'),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
}))
vi.mock('./supabase', () => ({ requireSupabase: () => ({ auth, functions: { invoke } }) }))

import {
  APPLE_NO_EMAIL_MESSAGE,
  appleFullName,
  hasAppleIdentity,
  identityTokenHasEmail,
  isAppleSignInAvailable,
  revokeAppleAuthorization,
  revokeAppleBeforeDelete,
  signInWithApple,
} from './apple-auth'

const cancelError = Object.assign(new Error('canceled'), { code: 'ERR_REQUEST_CANCELED' })

function fakeToken(claims: Record<string, unknown>): string {
  const part = (value: unknown) =>
    btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  return `${part({ alg: 'RS256' })}.${part(claims)}.signature`
}

const TOKEN = fakeToken({ sub: 'apple-sub', email: 'diya@privaterelay.appleid.com' })
const NO_EMAIL_TOKEN = fakeToken({ sub: 'apple-sub' })

describe('apple-auth', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    platform.OS = 'ios'
    auth.signInWithIdToken.mockResolvedValue({ error: null })
    auth.updateUser.mockResolvedValue({ error: null })
  })

  it('is only available on iOS', async () => {
    apple.isAvailableAsync.mockResolvedValue(true)
    await expect(isAppleSignInAvailable()).resolves.toBe(true)
    platform.OS = 'android'
    await expect(isAppleSignInAvailable()).resolves.toBe(false)
  })

  it('joins the name parts Apple shares', () => {
    expect(appleFullName({ givenName: 'Diya', familyName: 'Rao' } as never)).toBe('Diya Rao')
    expect(appleFullName({ givenName: ' ', familyName: null } as never)).toBeNull()
    expect(appleFullName(null)).toBeNull()
  })

  it('sends the hashed nonce to Apple and the raw nonce to Supabase', async () => {
    apple.signInAsync.mockResolvedValue({ identityToken: TOKEN, fullName: { givenName: 'Diya', familyName: 'Rao' } })
    await expect(signInWithApple()).resolves.toBe('success')
    expect(apple.signInAsync).toHaveBeenCalledWith({ requestedScopes: [0, 1], nonce: 'hashed-nonce' })
    expect(auth.signInWithIdToken).toHaveBeenCalledWith({ provider: 'apple', token: TOKEN, nonce: 'raw-nonce' })
    expect(auth.updateUser).toHaveBeenCalledWith({ data: { full_name: 'Diya Rao' } })
  })

  it('skips saving a name on later sign-ins', async () => {
    apple.signInAsync.mockResolvedValue({ identityToken: TOKEN, fullName: null })
    await signInWithApple()
    expect(auth.updateUser).not.toHaveBeenCalled()
  })

  it('reads the email claim from the identity token', () => {
    expect(identityTokenHasEmail(TOKEN)).toBe(true)
    expect(identityTokenHasEmail(NO_EMAIL_TOKEN)).toBe(false)
    expect(identityTokenHasEmail(fakeToken({ email: ' ' }))).toBe(false)
    expect(identityTokenHasEmail('not-a-token')).toBe(false)
  })

  it('stops before creating an account when Apple shares no email', async () => {
    apple.signInAsync.mockResolvedValue({ identityToken: NO_EMAIL_TOKEN, fullName: null })
    await expect(signInWithApple()).rejects.toThrow(APPLE_NO_EMAIL_MESSAGE)
    expect(auth.signInWithIdToken).not.toHaveBeenCalled()
  })

  it('returns cancelled when the Apple sheet is dismissed', async () => {
    apple.signInAsync.mockRejectedValue(cancelError)
    await expect(signInWithApple()).resolves.toBe('cancelled')
    expect(auth.signInWithIdToken).not.toHaveBeenCalled()
  })

  it('surfaces a Supabase sign-in error', async () => {
    apple.signInAsync.mockResolvedValue({ identityToken: TOKEN, fullName: null })
    auth.signInWithIdToken.mockResolvedValue({ error: new Error('bad nonce') })
    await expect(signInWithApple()).rejects.toThrow('bad nonce')
  })

  it('detects an Apple identity on the session', async () => {
    auth.getSession.mockResolvedValue({ data: { session: { user: { app_metadata: { providers: ['email', 'apple'] } } } } })
    await expect(hasAppleIdentity()).resolves.toBe(true)
    auth.getSession.mockResolvedValue({ data: { session: { user: { app_metadata: { providers: ['google'] } } } } })
    await expect(hasAppleIdentity()).resolves.toBe(false)
  })

  it('revokes with a fresh authorization code', async () => {
    apple.signInAsync.mockResolvedValue({ authorizationCode: 'code-1' })
    invoke.mockResolvedValue({ data: { ok: true }, error: null })
    await expect(revokeAppleAuthorization()).resolves.toBe('revoked')
    expect(invoke).toHaveBeenCalledWith('revoke-apple-token', { body: { authorizationCode: 'code-1' } })
  })

  it('reports a cancelled or failed revoke', async () => {
    apple.signInAsync.mockRejectedValue(cancelError)
    await expect(revokeAppleAuthorization()).resolves.toBe('cancelled')

    apple.signInAsync.mockResolvedValue({ authorizationCode: 'code-1' })
    invoke.mockResolvedValue({ data: { ok: false, error: 'revoke_failed:400' }, error: null })
    await expect(revokeAppleAuthorization()).rejects.toThrow('revoke_failed:400')
  })

  describe('revokeAppleBeforeDelete', () => {
    const appleSession = { data: { session: { user: { app_metadata: { providers: ['apple'] } } } } }

    it('revokes an Apple account on iOS before deletion continues', async () => {
      auth.getSession.mockResolvedValue(appleSession)
      apple.signInAsync.mockResolvedValue({ authorizationCode: 'code-1' })
      invoke.mockResolvedValue({ data: { ok: true }, error: null })
      await expect(revokeAppleBeforeDelete()).resolves.toBe('continue')
      expect(invoke).toHaveBeenCalledWith('revoke-apple-token', { body: { authorizationCode: 'code-1' } })
    })

    it('stops the deletion when the Apple sheet is cancelled', async () => {
      auth.getSession.mockResolvedValue(appleSession)
      apple.signInAsync.mockRejectedValue(cancelError)
      await expect(revokeAppleBeforeDelete()).resolves.toBe('cancelled')
      expect(invoke).not.toHaveBeenCalled()
    })

    it('still deletes when the revoke fails', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      auth.getSession.mockResolvedValue(appleSession)
      apple.signInAsync.mockResolvedValue({ authorizationCode: 'code-1' })
      invoke.mockResolvedValue({ data: null, error: new Error('misconfigured') })
      await expect(revokeAppleBeforeDelete()).resolves.toBe('continue')
      expect(warn).toHaveBeenCalled()
      warn.mockRestore()
    })

    it('skips the revoke on Android and for non-Apple accounts', async () => {
      platform.OS = 'android'
      await expect(revokeAppleBeforeDelete()).resolves.toBe('continue')
      platform.OS = 'ios'
      auth.getSession.mockResolvedValue({ data: { session: { user: { app_metadata: { providers: ['google'] } } } } })
      await expect(revokeAppleBeforeDelete()).resolves.toBe('continue')
      expect(apple.signInAsync).not.toHaveBeenCalled()
    })
  })
})
