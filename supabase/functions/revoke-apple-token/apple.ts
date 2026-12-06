// Sign in with Apple token revocation, as Apple requires when an account is
// deleted. The client secret is an ES256 JWT signed with the Sign in with
// Apple key (.p8); WebCrypto ECDSA signatures are already the raw r||s form
// that JWS expects.
// https://developer.apple.com/documentation/sign_in_with_apple/revoke_tokens

export interface AppleConfig {
  teamId: string
  keyId: string
  clientId: string
  privateKey: string
}

const APPLE_AUDIENCE = 'https://appleid.apple.com'
const TOKEN_URL = 'https://appleid.apple.com/auth/token'
const REVOKE_URL = 'https://appleid.apple.com/auth/revoke'
const SECRET_LIFETIME_SECONDS = 300

function base64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlJson(value: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)))
}

/** Accepts the .p8 PEM as-is, or with newlines escaped as \n (env vars). */
export function pemToPkcs8(pem: string): Uint8Array {
  const body = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s+/g, '')
  if (!body) throw new Error('empty private key')
  return Uint8Array.from(atob(body), (c) => c.charCodeAt(0))
}

export async function createClientSecret(config: AppleConfig, nowSeconds: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8(config.privateKey),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )
  const header = base64UrlJson({ alg: 'ES256', kid: config.keyId })
  const payload = base64UrlJson({
    iss: config.teamId,
    iat: nowSeconds,
    exp: nowSeconds + SECRET_LIFETIME_SECONDS,
    aud: APPLE_AUDIENCE,
    sub: config.clientId,
  })
  const signingInput = `${header}.${payload}`
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    new TextEncoder().encode(signingInput),
  )
  return `${signingInput}.${base64Url(new Uint8Array(signature))}`
}

export type RevokeOutcome = { ok: true } | { ok: false; error: string }

/** Reads `sub` from the id_token Apple returns from its token endpoint. That
 * token arrives directly from Apple over TLS, so it is trusted without a
 * signature check. */
export function idTokenSubject(idToken: unknown): string | null {
  if (typeof idToken !== 'string') return null
  try {
    const part = idToken.split('.')[1] ?? ''
    const padded = part.replace(/-/g, '+').replace(/_/g, '/')
    const sub = (JSON.parse(atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))) as { sub?: unknown }).sub
    return typeof sub === 'string' && sub ? sub : null
  } catch {
    return null
  }
}

/** Exchanges a fresh authorization code for a refresh token, then revokes it,
 * which ends the app's Sign in with Apple authorization for that user. The
 * code must belong to `expectedSubject` (the caller's linked Apple identity),
 * so a caller can never revoke someone else's authorization. */
export async function revokeAuthorizationCode(
  config: AppleConfig,
  authorizationCode: string,
  expectedSubject: string,
  nowSeconds: number,
  fetchImpl: typeof fetch = fetch,
): Promise<RevokeOutcome> {
  const clientSecret = await createClientSecret(config, nowSeconds)
  const form = { 'Content-Type': 'application/x-www-form-urlencoded' }

  const tokenRes = await fetchImpl(TOKEN_URL, {
    method: 'POST',
    headers: form,
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: clientSecret,
      code: authorizationCode,
      grant_type: 'authorization_code',
    }),
  })
  if (!tokenRes.ok) return { ok: false, error: `token_exchange_failed:${tokenRes.status}` }
  const tokens = (await tokenRes.json()) as { refresh_token?: unknown; access_token?: unknown; id_token?: unknown }
  if (idTokenSubject(tokens.id_token) !== expectedSubject) return { ok: false, error: 'identity_mismatch' }
  const refreshToken = typeof tokens.refresh_token === 'string' ? tokens.refresh_token : null
  const accessToken = typeof tokens.access_token === 'string' ? tokens.access_token : null
  const token = refreshToken ?? accessToken
  if (!token) return { ok: false, error: 'token_missing' }

  const revokeRes = await fetchImpl(REVOKE_URL, {
    method: 'POST',
    headers: form,
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: clientSecret,
      token,
      token_type_hint: refreshToken ? 'refresh_token' : 'access_token',
    }),
  })
  if (!revokeRes.ok) return { ok: false, error: `revoke_failed:${revokeRes.status}` }
  return { ok: true }
}
