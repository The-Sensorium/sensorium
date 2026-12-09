import { describe, expect, it, vi } from 'vitest'

// Runs the real expo-crypto AES wrapper on its web backend (WebCrypto AES-GCM,
// available in Node) so the encode, combine and parse steps of
// expoSessionCipher are exercised. The native backends still need a device test.
vi.mock('expo', () => ({
  NativeModule: class {},
  registerWebModule: (Module: new () => unknown) => new Module(),
  CodedError: class extends Error {},
}))
vi.mock('../../node_modules/expo-crypto/build/aes/ExpoCryptoAES.js', () =>
  import('../../node_modules/expo-crypto/build/aes/ExpoCryptoAES.web.js'),
)
vi.mock('expo-crypto', () => import('../../node_modules/expo-crypto/build/aes/index.js'))
vi.mock('expo-secure-store', () => ({}))

import { expoSessionCipher } from './secure-session-storage'

const session = JSON.stringify({
  access_token: 'header.payload.signature',
  refresh_token: 'r'.repeat(64),
  user: { user_metadata: { display_name: 'Zoë 李 \u{1F30A}' } },
})

describe('expoSessionCipher', () => {
  it('round-trips a session through AES-GCM', async () => {
    const key = await expoSessionCipher.generateKey()
    const sealed = await expoSessionCipher.encrypt(session, key)

    expect(atob(key)).toHaveLength(32)
    expect(sealed).not.toContain('header.payload')
    await expect(expoSessionCipher.decrypt(sealed, key)).resolves.toBe(session)
  })

  it('uses a fresh nonce for every write', async () => {
    const key = await expoSessionCipher.generateKey()

    const first = await expoSessionCipher.encrypt(session, key)
    const second = await expoSessionCipher.encrypt(session, key)

    expect(first).not.toBe(second)
  })

  it('rejects a different key', async () => {
    const sealed = await expoSessionCipher.encrypt(session, await expoSessionCipher.generateKey())

    await expect(
      expoSessionCipher.decrypt(sealed, await expoSessionCipher.generateKey()),
    ).rejects.toThrow()
  })

  it('rejects tampered ciphertext', async () => {
    const key = await expoSessionCipher.generateKey()
    const bytes = Uint8Array.from(atob(await expoSessionCipher.encrypt(session, key)), (c) =>
      c.charCodeAt(0),
    )
    bytes[20] ^= 1
    const tampered = btoa(String.fromCharCode(...bytes))

    await expect(expoSessionCipher.decrypt(tampered, key)).rejects.toThrow()
  })
})
