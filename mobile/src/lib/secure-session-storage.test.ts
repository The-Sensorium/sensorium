import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('expo-crypto', () => ({}))
vi.mock('expo-secure-store', () => ({}))

import {
  ENCRYPTED_PREFIX,
  bytesToString,
  createEncryptedSessionStorage,
  stringToBytes,
  type KeyVault,
  type SessionCipher,
} from './secure-session-storage'

const SESSION = 'sb-project-auth-token'

function memoryStore() {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  }
}

function memoryVault(initial: string | null = null) {
  let value = initial
  return {
    get: vi.fn(async () => value),
    set: vi.fn(async (next: string) => {
      value = next
    }),
  } satisfies KeyVault
}

function fakeCipher() {
  let counter = 0
  return {
    generateKey: vi.fn(async () => `key-${++counter}`),
    encrypt: vi.fn(async (plaintext: string, key: string) => `${key}|${btoa(plaintext)}`),
    decrypt: vi.fn(async (sealed: string, key: string) => {
      const [sealedKey, body] = sealed.split('|')
      if (sealedKey !== key) throw new Error('auth tag mismatch')
      return atob(body)
    }),
  } satisfies SessionCipher
}

describe('createEncryptedSessionStorage', () => {
  let store: ReturnType<typeof memoryStore>
  let vault: ReturnType<typeof memoryVault>
  let cipher: ReturnType<typeof fakeCipher>

  beforeEach(() => {
    store = memoryStore()
    vault = memoryVault()
    cipher = fakeCipher()
  })

  it('stores only ciphertext and reads it back', async () => {
    const storage = createEncryptedSessionStorage({ store, vault, cipher })

    await storage.setItem(SESSION, '{"access_token":"secret"}')

    expect(store.data.get(SESSION)).toBeUndefined()
    expect(store.data.get(ENCRYPTED_PREFIX + SESSION)).not.toContain('secret')
    expect(vault.set).toHaveBeenCalledWith('key-1')
    await expect(storage.getItem(SESSION)).resolves.toBe('{"access_token":"secret"}')
  })

  it('generates the key once under concurrent first use', async () => {
    const storage = createEncryptedSessionStorage({ store, vault, cipher })

    await Promise.all([storage.setItem('a', '1'), storage.setItem('b', '2')])

    expect(cipher.generateKey).toHaveBeenCalledTimes(1)
    await expect(storage.getItem('a')).resolves.toBe('1')
    await expect(storage.getItem('b')).resolves.toBe('2')
  })

  it('reuses the key already in the vault', async () => {
    vault = memoryVault('stored-key')
    const storage = createEncryptedSessionStorage({ store, vault, cipher })

    await storage.setItem(SESSION, 'value')

    expect(cipher.generateKey).not.toHaveBeenCalled()
    expect(store.data.get(ENCRYPTED_PREFIX + SESSION)?.startsWith('stored-key|')).toBe(true)
  })

  it('migrates a plaintext session from earlier builds', async () => {
    store.setItem(SESSION, '{"access_token":"legacy"}')
    const storage = createEncryptedSessionStorage({ store, vault, cipher })

    await expect(storage.getItem(SESSION)).resolves.toBe('{"access_token":"legacy"}')

    expect(store.data.has(SESSION)).toBe(false)
    expect(store.data.has(ENCRYPTED_PREFIX + SESSION)).toBe(true)
    await expect(storage.getItem(SESSION)).resolves.toBe('{"access_token":"legacy"}')
  })

  it('keeps the plaintext session when migration cannot encrypt', async () => {
    store.setItem(SESSION, 'legacy')
    vault.get.mockRejectedValueOnce(new Error('keychain locked'))
    const storage = createEncryptedSessionStorage({ store, vault, cipher })

    await expect(storage.getItem(SESSION)).resolves.toBe('legacy')
    expect(store.data.get(SESSION)).toBe('legacy')
    expect(vault.set).not.toHaveBeenCalled()

    await expect(storage.getItem(SESSION)).resolves.toBe('legacy')
    expect(store.data.has(SESSION)).toBe(false)
  })

  it('never replaces the key when the vault read fails', async () => {
    vault = memoryVault('original')
    await createEncryptedSessionStorage({ store, vault, cipher }).setItem(SESSION, 'value')
    vault.get.mockRejectedValueOnce(new Error('keychain locked'))
    const storage = createEncryptedSessionStorage({ store, vault, cipher })

    await expect(storage.getItem(SESSION)).rejects.toThrow('keychain locked')

    expect(vault.set).not.toHaveBeenCalled()
    await expect(storage.getItem(SESSION)).resolves.toBe('value')
  })

  it('drops a session that the current key cannot decrypt', async () => {
    store.setItem(ENCRYPTED_PREFIX + SESSION, 'lost-key|dmFsdWU=')
    const storage = createEncryptedSessionStorage({ store, vault, cipher })

    await expect(storage.getItem(SESSION)).resolves.toBeNull()
    expect(store.data.has(ENCRYPTED_PREFIX + SESSION)).toBe(false)
  })

  it('deletes a leftover plaintext copy on write', async () => {
    store.setItem(SESSION, 'legacy')
    const storage = createEncryptedSessionStorage({ store, vault, cipher })

    await storage.setItem(SESSION, 'refreshed')

    expect(store.data.has(SESSION)).toBe(false)
    await expect(storage.getItem(SESSION)).resolves.toBe('refreshed')
  })

  it('deletes the plaintext left by a failed migration once a refresh writes', async () => {
    store.setItem(SESSION, 'legacy')
    vault.get.mockRejectedValueOnce(new Error('keychain locked'))
    const storage = createEncryptedSessionStorage({ store, vault, cipher })

    await expect(storage.getItem(SESSION)).resolves.toBe('legacy')
    await storage.setItem(SESSION, 'refreshed')

    expect(store.data.has(SESSION)).toBe(false)
    await expect(storage.getItem(SESSION)).resolves.toBe('refreshed')
  })

  it('prefers the encrypted copy and deletes a plaintext one on read', async () => {
    const storage = createEncryptedSessionStorage({ store, vault, cipher })
    await storage.setItem(SESSION, 'encrypted')
    store.setItem(SESSION, 'stale plaintext')

    await expect(storage.getItem(SESSION)).resolves.toBe('encrypted')
    expect(store.data.has(SESSION)).toBe(false)
  })

  it('drops both copies when decryption fails and never resurrects the plaintext', async () => {
    store.setItem(ENCRYPTED_PREFIX + SESSION, 'lost-key|dmFsdWU=')
    store.setItem(SESSION, 'stale plaintext')
    const storage = createEncryptedSessionStorage({ store, vault, cipher })

    await expect(storage.getItem(SESSION)).resolves.toBeNull()
    expect(store.data.size).toBe(0)
    await expect(storage.getItem(SESSION)).resolves.toBeNull()
  })

  it('never signs in as a previous account after the keychain key is lost', async () => {
    vault = memoryVault('key-for-b')
    store.setItem(SESSION, '{"user":"A"}')
    store.setItem(ENCRYPTED_PREFIX + SESSION, `key-for-b|${btoa('{"user":"B"}')}`)
    const resetVault = memoryVault(null)
    const storage = createEncryptedSessionStorage({ store, vault: resetVault, cipher })

    await expect(storage.getItem(SESSION)).resolves.toBeNull()
    expect(store.data.size).toBe(0)
    await expect(storage.getItem(SESSION)).resolves.toBeNull()
  })

  it('removes both the encrypted and the legacy copy', async () => {
    store.setItem(SESSION, 'legacy')
    store.setItem(ENCRYPTED_PREFIX + SESSION, 'sealed')
    const storage = createEncryptedSessionStorage({ store, vault, cipher })

    await storage.removeItem(SESSION)

    expect(store.data.size).toBe(0)
  })

  it('returns null when nothing is stored', async () => {
    const storage = createEncryptedSessionStorage({ store, vault, cipher })

    await expect(storage.getItem(SESSION)).resolves.toBeNull()
    expect(cipher.generateKey).not.toHaveBeenCalled()
  })
})

describe('session byte encoding', () => {
  it('round-trips any string, including non-Latin-1 names and emoji', () => {
    const value = JSON.stringify({ user: { name: 'Zoë 李 \u{1F30A}' }, token: 'a'.repeat(10_000) })

    const bytes = stringToBytes(value)

    expect(bytes.length).toBe(value.length * 2)
    expect(bytesToString(bytes)).toBe(value)
  })

  it('rejects a payload with an odd byte count', () => {
    expect(() => bytesToString(new Uint8Array(3))).toThrow()
  })
})
