import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'

/** Synchronous Web Storage subset, as installed by `expo-sqlite/localStorage`. */
export type KeyValueStore = {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** Holds the encryption key in the platform keychain / keystore. */
export type KeyVault = {
  get(): Promise<string | null>
  set(value: string): Promise<void>
}

export type SessionCipher = {
  generateKey(): Promise<string>
  encrypt(plaintext: string, key: string): Promise<string>
  decrypt(sealed: string, key: string): Promise<string>
}

export type SupportedStorage = {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
  removeItem(key: string): Promise<void>
}

export const SESSION_KEY_NAME = 'sensorium.session-key'
export const ENCRYPTED_PREFIX = 'enc:'

/**
 * Auth storage for supabase-js following Supabase's Expo pattern: SecureStore
 * values are size-limited, so one random AES-256 key lives in SecureStore and
 * the session is stored encrypted (AES-GCM) in the regular key-value store.
 *
 * Sessions written in plaintext by earlier builds are migrated on first read:
 * encrypted under the new key, then the plaintext copy is deleted, so testers
 * stay signed in.
 */
export function createEncryptedSessionStorage({
  store,
  vault,
  cipher,
}: {
  store: KeyValueStore
  vault: KeyVault
  cipher: SessionCipher
}): SupportedStorage {
  let keyPromise: Promise<string> | null = null

  function loadKey(): Promise<string> {
    keyPromise ??= (async () => {
      // A failed read must not mint a new key: that would orphan the session.
      const existing = await vault.get()
      if (existing) return existing
      const created = await cipher.generateKey()
      await vault.set(created)
      return created
    })().catch((error: unknown) => {
      keyPromise = null
      throw error
    })
    return keyPromise
  }

  async function setItem(key: string, value: string) {
    const sealed = await cipher.encrypt(value, await loadKey())
    store.setItem(ENCRYPTED_PREFIX + key, sealed)
    store.removeItem(key)
  }

  async function removeItem(key: string) {
    store.removeItem(ENCRYPTED_PREFIX + key)
    store.removeItem(key)
  }

  async function getItem(key: string) {
    const sealed = store.getItem(ENCRYPTED_PREFIX + key)
    if (sealed != null) {
      const encryptionKey = await loadKey()
      try {
        const value = await cipher.decrypt(sealed, encryptionKey)
        store.removeItem(key)
        return value
      } catch {
        // Wrong key (keychain reset, restored backup) or corrupt data: the
        // value can never be read again, so treat it as signed out. A leftover
        // plaintext copy may belong to another account, so drop it as well.
        await removeItem(key)
        return null
      }
    }

    const legacy = store.getItem(key)
    if (legacy == null) return null
    try {
      await setItem(key, legacy)
    } catch {
      // Keep the plaintext copy so the user stays signed in; the next read retries.
    }
    return legacy
  }

  return { getItem, setItem, removeItem }
}

/** Lossless UTF-16 code unit encoding; Hermes has no guaranteed TextDecoder. */
export function stringToBytes(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length * 2)
  for (let i = 0; i < value.length; i++) {
    const unit = value.charCodeAt(i)
    bytes[i * 2] = unit & 0xff
    bytes[i * 2 + 1] = unit >> 8
  }
  return bytes
}

export function bytesToString(bytes: Uint8Array): string {
  if (bytes.length % 2 !== 0) throw new Error('Invalid session payload')
  let out = ''
  const chunk = 4096
  for (let start = 0; start < bytes.length; start += chunk * 2) {
    const end = Math.min(bytes.length, start + chunk * 2)
    const units: number[] = []
    for (let i = start; i < end; i += 2) units.push(bytes[i] | (bytes[i + 1] << 8))
    out += String.fromCharCode(...units)
  }
  return out
}

export const expoSessionCipher: SessionCipher = {
  async generateKey() {
    const key = await AESEncryptionKey.generate()
    return key.encoded('base64')
  },
  async encrypt(plaintext, encodedKey) {
    const key = await AESEncryptionKey.import(encodedKey, 'base64')
    const sealed = await aesEncryptAsync(stringToBytes(plaintext), key)
    return sealed.combined('base64')
  },
  async decrypt(sealed, encodedKey) {
    const key = await AESEncryptionKey.import(encodedKey, 'base64')
    const bytes = await aesDecryptAsync(AESSealedData.fromCombined(sealed), key)
    return bytesToString(bytes)
  },
}

function keychainOptions(): SecureStore.SecureStoreOptions {
  // Readable after the first unlock so a token refresh while the screen is
  // locked still works; never synced to other devices or restored from backup.
  return { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }
}

export const secureStoreKeyVault: KeyVault = {
  get: () => SecureStore.getItemAsync(SESSION_KEY_NAME, keychainOptions()),
  set: (value) => SecureStore.setItemAsync(SESSION_KEY_NAME, value, keychainOptions()),
}
