// revoke-apple-token: revokes the caller's Sign in with Apple authorization
// before the app deletes their account (App Store Review Guideline 5.1.1(v)).
//
// Called by the mobile app with the caller's Supabase JWT
// ([functions.revoke-apple-token] verify_jwt = true in supabase/config.toml).
// The body carries a fresh authorization code from the Apple sheet; no Apple
// tokens are stored anywhere. The code is only revoked when Apple's id_token
// for it names the caller's own linked Apple identity. Secrets: APPLE_TEAM_ID, APPLE_KEY_ID,
// APPLE_PRIVATE_KEY (the .p8 contents) and APPLE_CLIENT_ID (the app bundle ID).

import { revokeAuthorizationCode } from './apple.ts'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/')
  return atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (request.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405)

  const teamId = Deno.env.get('APPLE_TEAM_ID')
  const keyId = Deno.env.get('APPLE_KEY_ID')
  const privateKey = Deno.env.get('APPLE_PRIVATE_KEY')
  const clientId = Deno.env.get('APPLE_CLIENT_ID')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!teamId || !keyId || !privateKey || !clientId || !supabaseUrl || !anonKey) {
    console.error('missing required env vars')
    return json({ ok: false, error: 'misconfigured' }, 500)
  }

  // The gateway (verify_jwt) already checked the signature and expiry; this
  // re-asserts a signed-in user session rather than the anon or service key.
  const match = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')
  if (!match) return json({ ok: false, error: 'unauthorized' }, 401)
  let claims: Record<string, unknown>
  try {
    claims = JSON.parse(base64UrlDecode(match[1]!.split('.')[1]!)) as Record<string, unknown>
  } catch {
    return json({ ok: false, error: 'unauthorized' }, 401)
  }
  if (claims.role !== 'authenticated' || typeof claims.sub !== 'string' || !claims.sub) {
    return json({ ok: false, error: 'unauthorized' }, 401)
  }

  let authorizationCode: unknown
  try {
    authorizationCode = ((await request.json()) as { authorizationCode?: unknown }).authorizationCode
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400)
  }
  if (typeof authorizationCode !== 'string' || !authorizationCode) {
    return json({ ok: false, error: 'bad_request' }, 400)
  }

  // The caller's own Apple identity, read with the caller's token, so the
  // code can only revoke the Apple account linked to this user.
  type Identity = { provider?: unknown; id?: unknown; identity_data?: { sub?: unknown } }
  let identities: Identity[] | undefined
  try {
    const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${match[1]}` },
    })
    if (!userRes.ok) return json({ ok: false, error: 'unauthorized' }, 401)
    identities = ((await userRes.json()) as { identities?: Identity[] }).identities
  } catch {
    console.error('user lookup failed')
    return json({ ok: false, error: 'user_lookup_failed' }, 200)
  }
  const appleIdentity = identities?.find((identity) => identity.provider === 'apple')
  const appleSubject = appleIdentity?.identity_data?.sub ?? appleIdentity?.id
  if (typeof appleSubject !== 'string' || !appleSubject) {
    return json({ ok: false, error: 'no_apple_identity' }, 200)
  }

  try {
    const outcome = await revokeAuthorizationCode(
      { teamId, keyId, privateKey, clientId },
      authorizationCode,
      appleSubject,
      Math.floor(Date.now() / 1000),
    )
    if (!outcome.ok) console.error('apple revoke failed', outcome.error)
    return json(outcome, 200)
  } catch {
    console.error('apple revoke threw')
    return json({ ok: false, error: 'revoke_failed' }, 200)
  }
})
