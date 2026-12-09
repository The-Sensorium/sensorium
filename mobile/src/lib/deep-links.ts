import * as Linking from 'expo-linking'
import type { EmailOtpType } from '@supabase/supabase-js'
import { requireSupabase } from './supabase'

export type AuthCallback = 'session' | 'recovery'

export function authRedirect(path: string): string {
  return Linking.createURL(path)
}

// Codes and token hashes are single use: the global link listener, the route
// that receives the same link, and dev double effects must share one attempt.
const inflight = new Map<string, Promise<AuthCallback>>()
const completed = new Map<string, { result: AuthCallback; expires: number }>()
const MAX_COMPLETED = 50
// Duplicate deliveries arrive within moments. The cache holds a routing
// result, not a session, so a long TTL would report success for a replayed
// link after the session it created is gone.
const COMPLETED_TTL_MS = 60 * 1000

function pruneCompleted(): void {
  const now = Date.now()
  for (const [key, value] of completed) {
    if (value.expires <= now) completed.delete(key)
  }
  while (completed.size > MAX_COMPLETED) {
    const oldest = completed.keys().next().value
    if (!oldest) break
    completed.delete(oldest)
  }
}

/** Forgets completed links so a replay after sign-out is verified again. */
export function clearAuthLinkCache(): void {
  completed.clear()
}

async function once(key: string, run: () => Promise<AuthCallback>): Promise<AuthCallback> {
  pruneCompleted()
  const done = completed.get(key)
  if (done) return done.result
  const ongoing = inflight.get(key)
  if (ongoing) return ongoing
  const task = run()
  inflight.set(key, task)
  try {
    const result = await task
    completed.set(key, { result, expires: Date.now() + COMPLETED_TTL_MS })
    return result
  } finally {
    inflight.delete(key)
    pruneCompleted()
  }
}

const EMAIL_LINK_TYPES = new Set<EmailOtpType>(['email', 'signup', 'recovery', 'email_change', 'invite', 'magiclink'])

function first(value: unknown): string | null {
  if (typeof value === 'string' && value) return value
  if (Array.isArray(value) && typeof value[0] === 'string' && value[0]) return value[0]
  return null
}

/** Verifies a token_hash email link once and reports where to go next. */
export function confirmEmailLink(tokenHash: string, type: string): Promise<AuthCallback> {
  if (!EMAIL_LINK_TYPES.has(type as EmailOtpType)) {
    return Promise.reject(new Error('Unsupported link type.'))
  }
  return once(`token_hash:${tokenHash}`, async () => {
    const { error } = await requireSupabase().auth.verifyOtp({
      token_hash: tokenHash,
      type: type as EmailOtpType,
    })
    if (error) throw error
    return type === 'recovery' ? 'recovery' : 'session'
  })
}

export async function handleAuthCallback(url: string): Promise<AuthCallback | null> {
  const { queryParams } = Linking.parse(url)
  const params = queryParams ?? {}

  const oauthError = first(params.error)
  if (oauthError) {
    throw new Error(first(params.error_description) ?? 'Google sign-in did not complete.')
  }

  const code = first(params.code)
  const tokenHash = first(params.token_hash)
  const type = first(params.type)
  const hash = url.split('#')[1]
  const pairs = hash ? Object.fromEntries(new URLSearchParams(hash)) : null
  const hasHashSession = Boolean(pairs?.access_token && pairs?.refresh_token)

  if (!code && !(tokenHash && type) && !hasHashSession) return null

  const supabase = requireSupabase()
  if (code) {
    // PKCE recovery redirects carry no type; the reset-password redirect path
    // is what marks them as recovery.
    const recovery = type === 'recovery' || /\/reset-password$/.test(url.split(/[?#]/)[0] ?? '')
    return once(`code:${code}`, async () => {
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (error) throw error
      return recovery ? 'recovery' : 'session'
    })
  }

  if (tokenHash && type) return confirmEmailLink(tokenHash, type)

  if (hasHashSession) {
    // Implicit-flow links sent before the switch to PKCE and token_hash email
    // templates still carry tokens in the hash. Remove once they have expired
    // and no supported build sends implicit links.
    const { access_token, refresh_token, type: hashType } = pairs!
    return once(`hash:${refresh_token}`, async () => {
      const { error } = await supabase.auth.setSession({ access_token: access_token!, refresh_token: refresh_token! })
      if (error) throw error
      return hashType === 'recovery' ? 'recovery' : 'session'
    })
  }

  return null
}
