import { afterEach, describe, expect, it, vi } from 'vitest'

const webcrypto = vi.hoisted(() => globalThis.crypto)

vi.mock('expo-crypto', () => ({
  getRandomValues: vi.fn(<T extends ArrayBufferView>(array: T) =>
    webcrypto.getRandomValues(array as never),
  ),
  digest: vi.fn((algorithm: string, data: BufferSource) => webcrypto.subtle.digest(algorithm, data)),
  randomUUID: vi.fn(() => webcrypto.randomUUID()),
}))

import * as Crypto from 'expo-crypto'
import {
  generatePKCEChallenge,
  generatePKCEVerifier,
} from '@supabase/auth-js/dist/main/lib/helpers'
import { installWebCrypto } from './web-crypto'

describe('installWebCrypto', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('fills in a LiveKit-style crypto object and keeps its randomUUID', () => {
    const randomUUID = () => 'uuid'
    const crypto: Record<string, unknown> = { randomUUID }
    const target = { crypto }

    installWebCrypto(target)

    expect(target.crypto).toBe(crypto)
    expect(crypto.randomUUID).toBe(randomUUID)
    expect(crypto.getRandomValues).toBe(Crypto.getRandomValues)
    expect(crypto.subtle).toEqual({ digest: Crypto.digest })
  })

  it('creates crypto when the runtime has none', () => {
    const target: { crypto?: Record<string, unknown> } = {}

    installWebCrypto(target)

    expect(target.crypto).toEqual({
      getRandomValues: Crypto.getRandomValues,
      randomUUID: Crypto.randomUUID,
      subtle: { digest: Crypto.digest },
    })
  })

  it('leaves native implementations alone', () => {
    const getRandomValues = vi.fn()
    const randomUUID = vi.fn()
    const digest = vi.fn()
    const target = { crypto: { getRandomValues, randomUUID, subtle: { digest } } }

    installWebCrypto(target)

    expect(target.crypto.getRandomValues).toBe(getRandomValues)
    expect(target.crypto.randomUUID).toBe(randomUUID)
    expect(target.crypto.subtle.digest).toBe(digest)
  })

  it('installs a secure randomUUID so LiveKit keeps it', () => {
    const target: { crypto?: Record<string, unknown> } = {}

    installWebCrypto(target)
    const liveKitShimRuns = typeof target.crypto?.randomUUID !== 'function'

    expect(liveKitShimRuns).toBe(false)
    expect(target.crypto?.randomUUID).toBe(Crypto.randomUUID)
  })

  it('lets supabase-js build an S256 PKCE pair after LiveKit replaced crypto', async () => {
    const liveKitCrypto: Record<string, unknown> = { randomUUID: () => 'uuid' }
    vi.stubGlobal('crypto', liveKitCrypto)
    expect(() => generatePKCEVerifier()).toThrow(/getRandomValues/)

    installWebCrypto()

    const verifier = generatePKCEVerifier()
    const challenge = await generatePKCEChallenge(verifier)
    const hash = await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
    const expected = btoa(String.fromCharCode(...new Uint8Array(hash)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')

    expect(verifier).toMatch(/^[0-9a-f]{112}$/)
    expect(challenge).toBe(expected)
    expect(Crypto.getRandomValues).toHaveBeenCalled()
    expect(Crypto.digest).toHaveBeenCalledWith('SHA-256', expect.anything())
  })
})
