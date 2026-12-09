import { describe, expect, it } from 'vitest'
import { authErrorMessage, isAuthSessionMissing, isNetworkError, isRateLimited, inviteErrorMessage, joinQueueErrorMessage, rateLimitMessage, toErrorMessage } from './error'

describe('toErrorMessage', () => {
  it('returns the message from an Error instance', () => {
    expect(toErrorMessage(new Error('boom'), 'fallback')).toBe('boom')
  })

  it('returns the fallback when an Error message is blank', () => {
    expect(toErrorMessage(new Error(''), 'fallback')).toBe('fallback')
  })

  it('reads .message from plain objects like PostgrestError', () => {
    expect(toErrorMessage({ message: 'relation does not exist', code: '42P01' }, 'fallback')).toBe(
      'relation does not exist',
    )
  })

  it('falls back for objects without a string message', () => {
    expect(toErrorMessage({ code: '42P01' }, 'fallback')).toBe('fallback')
    expect(toErrorMessage({ message: 42 }, 'fallback')).toBe('fallback')
  })

  it('trims and passes through strings', () => {
    expect(toErrorMessage('  oops  ', 'fallback')).toBe('oops')
    expect(toErrorMessage('', 'fallback')).toBe('fallback')
    expect(toErrorMessage('  ', 'fallback')).toBe('fallback')
  })

  it('returns the fallback for other values', () => {
    expect(toErrorMessage(null, 'fallback')).toBe('fallback')
    expect(toErrorMessage(undefined, 'fallback')).toBe('fallback')
    expect(toErrorMessage(42, 'fallback')).toBe('fallback')
  })

  it('returns the fallback for network errors instead of leaking raw text', () => {
    expect(toErrorMessage(new Error('Network request failed'), 'fallback')).toBe('fallback')
    expect(toErrorMessage(new Error('fetch failed: java.net.ConnectException'), 'fallback')).toBe(
      'fallback',
    )
    expect(toErrorMessage('Error: fetch failed: ECONNREFUSED', 'fallback')).toBe('fallback')
    expect(toErrorMessage({ message: 'Load failed' }, 'fallback')).toBe('fallback')
  })
})

describe('isNetworkError', () => {
  it('detects connectivity failures across shapes', () => {
    expect(isNetworkError(new Error('Network request failed'))).toBe(true)
    expect(isNetworkError('fetch failed')).toBe(true)
    expect(isNetworkError({ message: 'Failed to connect to /192.168.1.1:54601' })).toBe(true)
    expect(isNetworkError(new Error('You are offline'))).toBe(true)
    expect(isNetworkError(new Error('Load failed'))).toBe(true)
  })

  it('ignores application errors', () => {
    expect(isNetworkError(new Error('relation does not exist'))).toBe(false)
    expect(isNetworkError('cooldown active')).toBe(false)
    expect(isNetworkError(null)).toBe(false)
  })

  it('does not mistake upload or download failures for Safari network errors', () => {
    expect(isNetworkError(new Error('Upload failed'))).toBe(false)
    expect(isNetworkError(new Error('Download failed'))).toBe(false)
    expect(isNetworkError('payload failed to parse')).toBe(false)
    expect(toErrorMessage(new Error('Upload failed'), 'fallback')).toBe('Upload failed')
  })
})

describe('rate limits', () => {
  it('detects rate_limited errors across shapes', () => {
    expect(isRateLimited(new Error('rate_limited'))).toBe(true)
    expect(isRateLimited({ message: 'new row violates check: rate_limited' })).toBe(true)
    expect(isRateLimited(new Error('cooldown_active'))).toBe(false)
    expect(isRateLimited(null)).toBe(false)
  })

  it('maps rate_limited to friendly copy, otherwise passes through', () => {
    expect(rateLimitMessage(new Error('rate_limited'), 'fallback')).toContain('too quickly')
    expect(rateLimitMessage(new Error('boom'), 'fallback')).toBe('boom')
    expect(rateLimitMessage(null, 'fallback')).toBe('fallback')
  })
})

describe('joinQueueErrorMessage', () => {
  it('maps rate_limited before other branches', () => {
    expect(joinQueueErrorMessage(new Error('rate_limited'))).toContain('too quickly')
  })

  it('maps cooldown errors', () => {
    expect(joinQueueErrorMessage({ message: 'JOIN_COOLDOWN_ACTIVE' })).toContain('7-day')
    expect(joinQueueErrorMessage(new Error('cooldown'))).toContain('7-day')
  })

  it('uses the 3-day cooldown copy for open_mix and local', () => {
    expect(joinQueueErrorMessage(new Error('cooldown_active'), 'open_mix')).toContain('3-day')
    expect(joinQueueErrorMessage(new Error('cooldown_active'), 'local')).toContain('3-day')
    expect(joinQueueErrorMessage(new Error('cooldown_active'), 'birth_year')).toContain('7-day')
  })

  it('maps missing-location errors', () => {
    expect(joinQueueErrorMessage({ message: 'location_not_set' })).toContain('radius')
    expect(joinQueueErrorMessage({ message: 'set your local radius first' })).toContain('radius')
  })

  it('maps already-in-cluster errors', () => {
    expect(joinQueueErrorMessage({ message: 'already_in_cluster' })).toContain('cluster')
    expect(joinQueueErrorMessage({ message: 'you are already in a cluster' })).toContain('cluster')
  })

  it('maps already-in-queue errors', () => {
    expect(joinQueueErrorMessage({ message: 'already_in_queue' })).toContain('queue')
  })

  it('maps onboarding-complete errors', () => {
    expect(joinQueueErrorMessage({ message: 'complete onboarding first' })).toContain('onboarding')
  })

  it('falls back for unrecognized errors', () => {
    expect(joinQueueErrorMessage({ message: 'unexpected database state' })).toContain(
      'Something went wrong while joining.',
    )
  })
})

describe('inviteErrorMessage', () => {
  it('maps a final decline without leaking internals', () => {
    expect(inviteErrorMessage({ message: 'previously_declined' }, 'fallback')).toContain(
      'declined',
    )
  })

  it('maps rate limits to a wait-and-retry message', () => {
    expect(inviteErrorMessage({ message: 'rate_limited' }, 'fallback')).toContain('too quickly')
  })

  it('maps capacity and eligibility failures', () => {
    expect(inviteErrorMessage({ message: 'cluster_full' }, 'fallback')).toContain('full')
    expect(inviteErrorMessage({ message: 'already_invited' }, 'fallback')).toContain('pending')
    expect(inviteErrorMessage({ message: 'not_eligible:abc' }, 'fallback')).toContain(
      'shared a cluster',
    )
  })

  it('falls back for unrecognized errors', () => {
    expect(inviteErrorMessage({ message: 'unexpected database state' }, 'fallback')).toBe(
      'unexpected database state',
    )
    expect(inviteErrorMessage(null, 'fallback')).toBe('fallback')
  })
})

describe('authErrorMessage', () => {
  it('maps known Supabase Auth codes to fixed copy', () => {
    expect(authErrorMessage({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toBe(
      'Incorrect email or password.',
    )
    expect(authErrorMessage({ code: 'weak_password', message: 'Password is known to be weak' })).toMatch(/too weak/)
    expect(authErrorMessage({ code: 'over_request_rate_limit', message: 'x' })).toMatch(/Too many attempts/)
  })

  it('maps an expired or used email link to fixed copy', () => {
    expect(authErrorMessage({ code: 'otp_expired', message: 'Email link is invalid or has expired' })).toBe(
      'This link has expired or was already used. Request a new one.',
    )
  })

  it('gives a duplicate email the same copy as any other failed request', () => {
    const copy = 'We could not complete that request. Try signing in or resetting your password.'
    expect(authErrorMessage({ code: 'user_already_exists', message: 'User already registered' })).toBe(copy)
    expect(authErrorMessage({ code: 'email_exists', message: 'x' })).toBe(copy)
  })

  it('maps password reset errors', () => {
    expect(authErrorMessage({ code: 'same_password', message: 'x' })).toBe(
      'Choose a password different from your current one.',
    )
    expect(authErrorMessage({ code: 'over_email_send_rate_limit', message: 'x' })).toMatch(/Too many attempts/)
  })
})

describe('isAuthSessionMissing', () => {
  it('matches the AuthSessionMissingError supabase-js throws, which has no code', () => {
    const err = Object.assign(new Error('Auth session missing!'), {
      name: 'AuthSessionMissingError',
      status: 400,
      code: undefined,
    })
    expect(isAuthSessionMissing(err)).toBe(true)
    expect(authErrorMessage(err)).toBe('Something went wrong. Please try again.')
  })

  it('ignores other errors', () => {
    expect(isAuthSessionMissing(new Error('Auth session missing!'))).toBe(false)
    expect(isAuthSessionMissing({ code: 'session_not_found' })).toBe(false)
    expect(isAuthSessionMissing(null)).toBe(false)
  })

  it('hides raw messages for unknown codes and plain errors', () => {
    expect(authErrorMessage({ code: 'unexpected_failure', message: 'internal detail' })).toBe(
      'Something went wrong. Please try again.',
    )
    expect(authErrorMessage(new Error('internal detail'))).toBe('Something went wrong. Please try again.')
    expect(authErrorMessage({ code: 'constructor' })).toBe('Something went wrong. Please try again.')
  })

  it('reports network failures', () => {
    expect(authErrorMessage(new TypeError('Failed to fetch'))).toMatch(/Could not reach the server/)
  })
})
