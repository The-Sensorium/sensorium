import { describe, expect, it } from 'vitest'
import { isJwtExpiredError, isPermanentQueryError } from './query-retry'

describe('isJwtExpiredError', () => {
  it('returns true for an expired-token PostgREST error (PGRST301)', () => {
    expect(isJwtExpiredError({ message: 'JWT expired', code: 'PGRST301', hint: '', details: '' })).toBe(true)
  })

  it('returns false for a non-expiry auth error', () => {
    expect(isJwtExpiredError({ message: 'JWSError JWSInvalidSignature', code: 'PGRST301', hint: '', details: '' })).toBe(false)
  })

  it('returns false when expiry wording is not about the JWT', () => {
    expect(isJwtExpiredError({ message: 'expiration claim missing', code: 'PGRST301', hint: '', details: '' })).toBe(false)
  })

  it('returns false for a non-expired JWT problem even with expiry-adjacent wording', () => {
    expect(isJwtExpiredError({ message: 'JWT expiration claim missing', code: 'PGRST301', hint: '', details: '' })).toBe(false)
  })

  it('returns false for non-PostgREST codes and non-objects', () => {
    expect(isJwtExpiredError({ message: 'JWT expired', code: '42501', hint: '', details: '' })).toBe(false)
    expect(isJwtExpiredError(new Error('JWT expired'))).toBe(false)
    expect(isJwtExpiredError(undefined)).toBe(false)
  })
})

describe('isPermanentQueryError', () => {
  it('returns true for an RLS permission-denied code (42501)', () => {
    expect(isPermanentQueryError({ message: 'denied', code: '42501', hint: '', details: '' })).toBe(true)
  })

  it('returns true for a non-expiry PostgREST auth error (PGRST301)', () => {
    expect(isPermanentQueryError({ message: 'JWSError JWSInvalidSignature', code: 'PGRST301', hint: '', details: '' })).toBe(true)
  })

  it('returns false for an expired-token error so the retry budget applies after refresh', () => {
    expect(isPermanentQueryError({ message: 'JWT expired', code: 'PGRST301', hint: '', details: '' })).toBe(false)
  })

  it('returns true for expiry wording that is not about the JWT', () => {
    expect(isPermanentQueryError({ message: 'expiration claim missing', code: 'PGRST301', hint: '', details: '' })).toBe(true)
  })

  it('returns true for a non-expired JWT problem even with expiry-adjacent wording', () => {
    expect(isPermanentQueryError({ message: 'JWT expiration claim missing', code: 'PGRST301', hint: '', details: '' })).toBe(true)
  })

  it('returns true for a PostgREST anonymous-access error (PGRST306)', () => {
    expect(isPermanentQueryError({ message: 'anonymous', code: 'PGRST306', hint: '', details: '' })).toBe(true)
  })

  it('returns false for an Error without a code', () => {
    expect(isPermanentQueryError(new Error('network down'))).toBe(false)
  })

  it('returns false for a transient Postgres code', () => {
    expect(isPermanentQueryError({ message: 'deadlock', code: '40P01', hint: '', details: '' })).toBe(false)
  })

  it('returns false for non-object errors', () => {
    expect(isPermanentQueryError(undefined)).toBe(false)
    expect(isPermanentQueryError('boom')).toBe(false)
  })
})

describe('isJwtExpiredError extra coverage', () => {
  it('recognizes token wording in both orders and any PGRST3xx code', () => {
    expect(isJwtExpiredError({ message: 'token expired', code: 'PGRST303' })).toBe(true)
    expect(isJwtExpiredError({ message: 'Your token has expired', code: 'PGRST301' })).toBe(true)
    expect(isJwtExpiredError({ message: 'Expired JWT credential', code: 'PGRST399' })).toBe(true)
  })

  it('requires both a string code and a string message', () => {
    expect(isJwtExpiredError({ code: 'PGRST301' })).toBe(false)
    expect(isJwtExpiredError({ message: 'JWT expired', code: 301 })).toBe(false)
    expect(isJwtExpiredError(null)).toBe(false)
    expect(isJwtExpiredError('PGRST301 JWT expired')).toBe(false)
  })

  it('is case-insensitive about the expiry wording', () => {
    expect(isJwtExpiredError({ message: 'JWT EXPIRED', code: 'PGRST301' })).toBe(true)
  })
})

describe('isPermanentQueryError extra coverage', () => {
  it('treats any non-expiry PGRST3xx code as permanent', () => {
    expect(isPermanentQueryError({ code: 'PGRST300' })).toBe(true)
    expect(isPermanentQueryError({ code: 'PGRST302' })).toBe(true)
    expect(isPermanentQueryError({ code: 'PGRST399' })).toBe(true)
  })

  it('treats non-PGRST3 PostgREST codes as transient', () => {
    expect(isPermanentQueryError({ code: 'PGRST400' })).toBe(false)
    expect(isPermanentQueryError({ code: 'PGRST2xx' })).toBe(false)
  })

  it('keeps 42501 permanent regardless of message', () => {
    expect(isPermanentQueryError({ message: 'JWT expired', code: '42501' })).toBe(true)
  })

  it('returns false when the code is not a string', () => {
    expect(isPermanentQueryError({ code: 42501 })).toBe(false)
    expect(isPermanentQueryError({ message: 'denied' })).toBe(false)
    expect(isPermanentQueryError(null)).toBe(false)
  })
})
