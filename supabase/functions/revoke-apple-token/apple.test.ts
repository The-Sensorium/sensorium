import { beforeAll, describe, expect, it } from 'vitest'
import { createClientSecret, idTokenSubject, pemToPkcs8, revokeAuthorizationCode, type AppleConfig } from './apple'

function toPem(der: ArrayBuffer): string {
  const b64 = Buffer.from(der).toString('base64')
  const lines = b64.match(/.{1,64}/g)!.join('\n')
  return `-----BEGIN PRIVATE KEY-----\n${lines}\n-----END PRIVATE KEY-----`
}

function decodePart(part: string): Record<string, unknown> {
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>
}

let config: AppleConfig
let publicKey: CryptoKey

beforeAll(async () => {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  publicKey = pair.publicKey
  config = {
    teamId: 'TEAM123456',
    keyId: 'KEY1234567',
    clientId: 'online.thesensorium.app',
    privateKey: toPem(await crypto.subtle.exportKey('pkcs8', pair.privateKey)),
  }
})

describe('pemToPkcs8', () => {
  it('reads a PEM whose newlines were escaped in an env var', () => {
    const escaped = config.privateKey.replace(/\n/g, '\\n')
    expect(pemToPkcs8(escaped)).toEqual(pemToPkcs8(config.privateKey))
  })

  it('rejects an empty key', () => {
    expect(() => pemToPkcs8('-----BEGIN PRIVATE KEY-----\n-----END PRIVATE KEY-----')).toThrow()
  })
})

describe('createClientSecret', () => {
  it('signs an ES256 JWT with the claims Apple expects', async () => {
    const jwt = await createClientSecret(config, 1_000)
    const [header, payload, signature] = jwt.split('.')
    expect(decodePart(header!)).toEqual({ alg: 'ES256', kid: 'KEY1234567' })
    expect(decodePart(payload!)).toEqual({
      iss: 'TEAM123456',
      iat: 1_000,
      exp: 1_300,
      aud: 'https://appleid.apple.com',
      sub: 'online.thesensorium.app',
    })
    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      Buffer.from(signature!, 'base64url'),
      new TextEncoder().encode(`${header}.${payload}`),
    )
    expect(valid).toBe(true)
  })
})

function fakeIdToken(claims: Record<string, unknown>): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${part({ alg: 'RS256' })}.${part(claims)}.signature`
}

describe('idTokenSubject', () => {
  it('reads sub and rejects anything else', () => {
    expect(idTokenSubject(fakeIdToken({ sub: 'apple-sub' }))).toBe('apple-sub')
    expect(idTokenSubject(fakeIdToken({}))).toBeNull()
    expect(idTokenSubject('not-a-token')).toBeNull()
    expect(idTokenSubject(undefined)).toBeNull()
  })
})

describe('revokeAuthorizationCode', () => {
  type Call = { url: string; body: URLSearchParams }
  const ID_TOKEN = fakeIdToken({ sub: 'apple-sub' })

  function fakeFetch(responses: Response[]) {
    const calls: Call[] = []
    const impl = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: init.body as URLSearchParams })
      return responses.shift()!
    }) as unknown as typeof fetch
    return { calls, impl }
  }

  it('exchanges the code and revokes the refresh token', async () => {
    const { calls, impl } = fakeFetch([
      Response.json({ refresh_token: 'r-token', access_token: 'a-token', id_token: ID_TOKEN }),
      new Response(null, { status: 200 }),
    ])
    await expect(revokeAuthorizationCode(config, 'the-code', 'apple-sub', 1_000, impl)).resolves.toEqual({ ok: true })
    expect(calls[0]!.url).toBe('https://appleid.apple.com/auth/token')
    expect(calls[0]!.body.get('code')).toBe('the-code')
    expect(calls[0]!.body.get('grant_type')).toBe('authorization_code')
    expect(calls[1]!.url).toBe('https://appleid.apple.com/auth/revoke')
    expect(calls[1]!.body.get('token')).toBe('r-token')
    expect(calls[1]!.body.get('token_type_hint')).toBe('refresh_token')
    expect(calls[1]!.body.get('client_id')).toBe('online.thesensorium.app')
  })

  it('never revokes a code that belongs to a different Apple account', async () => {
    const { calls, impl } = fakeFetch([
      Response.json({ refresh_token: 'r-token', id_token: fakeIdToken({ sub: 'someone-else' }) }),
    ])
    await expect(revokeAuthorizationCode(config, 'c', 'apple-sub', 1_000, impl)).resolves.toEqual({
      ok: false,
      error: 'identity_mismatch',
    })
    expect(calls).toHaveLength(1)
  })

  it('treats a missing id_token as a mismatch', async () => {
    const { calls, impl } = fakeFetch([Response.json({ refresh_token: 'r-token' })])
    await expect(revokeAuthorizationCode(config, 'c', 'apple-sub', 1_000, impl)).resolves.toEqual({
      ok: false,
      error: 'identity_mismatch',
    })
    expect(calls).toHaveLength(1)
  })

  it('falls back to the access token when no refresh token is returned', async () => {
    const { calls, impl } = fakeFetch([
      Response.json({ access_token: 'a-token', id_token: ID_TOKEN }),
      new Response(null, { status: 200 }),
    ])
    await expect(revokeAuthorizationCode(config, 'c', 'apple-sub', 1_000, impl)).resolves.toEqual({ ok: true })
    expect(calls[1]!.body.get('token')).toBe('a-token')
    expect(calls[1]!.body.get('token_type_hint')).toBe('access_token')
  })

  it('reports a failed code exchange without calling revoke', async () => {
    const { calls, impl } = fakeFetch([new Response('{"error":"invalid_grant"}', { status: 400 })])
    await expect(revokeAuthorizationCode(config, 'c', 'apple-sub', 1_000, impl)).resolves.toEqual({
      ok: false,
      error: 'token_exchange_failed:400',
    })
    expect(calls).toHaveLength(1)
  })

  it('reports a missing token', async () => {
    const { impl } = fakeFetch([Response.json({ id_token: ID_TOKEN })])
    await expect(revokeAuthorizationCode(config, 'c', 'apple-sub', 1_000, impl)).resolves.toEqual({
      ok: false,
      error: 'token_missing',
    })
  })

  it('reports a failed revoke', async () => {
    const { impl } = fakeFetch([
      Response.json({ refresh_token: 'r', id_token: ID_TOKEN }),
      new Response(null, { status: 400 }),
    ])
    await expect(revokeAuthorizationCode(config, 'c', 'apple-sub', 1_000, impl)).resolves.toEqual({
      ok: false,
      error: 'revoke_failed:400',
    })
  })
})
