import * as Crypto from 'expo-crypto'

type PartialCrypto = {
  getRandomValues?: unknown
  randomUUID?: unknown
  subtle?: { digest?: unknown }
}

/**
 * Hermes ships no Web Crypto, and LiveKit's registerGlobals installs a
 * `crypto` object holding only a Math.random randomUUID. supabase-js PKCE then
 * calls the missing crypto.getRandomValues and throws. Fill in what is missing
 * from expo-crypto, keeping whatever object is already there. Installing
 * randomUUID first makes LiveKit skip its non-secure shim.
 *
 * `subtle` only gets `digest`: code that detects `crypto.subtle` and then calls
 * importKey or deriveKey (LiveKit E2EE) would fail, so it is not supported.
 */
export function installWebCrypto(target: { crypto?: PartialCrypto } = globalThis as never) {
  const crypto: PartialCrypto = target.crypto ?? {}
  if (typeof crypto.getRandomValues !== 'function') {
    crypto.getRandomValues = Crypto.getRandomValues
  }
  if (typeof crypto.randomUUID !== 'function') {
    crypto.randomUUID = Crypto.randomUUID
  }
  if (typeof crypto.subtle?.digest !== 'function') {
    crypto.subtle = { ...crypto.subtle, digest: Crypto.digest }
  }
  if (!target.crypto) target.crypto = crypto
}

installWebCrypto()
