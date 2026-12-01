import { describe, expect, it } from 'vitest'
import { hasBearerSecret } from './auth'

function req(authorization?: string): Request {
  return new Request('http://localhost/', {
    headers: authorization === undefined ? {} : { authorization },
  })
}

describe('hasBearerSecret', () => {
  it('accepts the exact bearer secret', async () => {
    expect(await hasBearerSecret(req('Bearer s3cret'), 's3cret')).toBe(true)
  })

  it('rejects a wrong, partial, or missing header', async () => {
    expect(await hasBearerSecret(req('Bearer nope'), 's3cret')).toBe(false)
    expect(await hasBearerSecret(req('Bearer s3cre'), 's3cret')).toBe(false)
    expect(await hasBearerSecret(req('s3cret'), 's3cret')).toBe(false)
    expect(await hasBearerSecret(req(), 's3cret')).toBe(false)
  })

  it('rejects everything when no secret is configured', async () => {
    expect(await hasBearerSecret(req('Bearer '), undefined)).toBe(false)
    expect(await hasBearerSecret(req('Bearer '), '')).toBe(false)
  })
})
