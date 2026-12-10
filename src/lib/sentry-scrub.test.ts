import { describe, expect, it } from 'vitest'
import { redactString, scrubBreadcrumb, scrubEvent } from './sentry-scrub'

describe('redactString', () => {
  it('redacts email addresses', () => {
    expect(redactString('login failed for diya@demo.example')).toBe(
      'login failed for [redacted]',
    )
  })

  it('redacts JWTs and bearer tokens', () => {
    const value = redactString(
      'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.signature123',
    )
    expect(value).not.toContain('eyJhbGciOiJIUzI1NiJ9')
    expect(value).not.toContain('signature123')
    expect(value).toContain('[redacted]')
  })

  it('redacts deep-link codes and signed-url tokens', () => {
    expect(redactString('sensorium://auth/callback?code=abc123')).toBe(
      'sensorium://auth/callback?code=[redacted]',
    )
    expect(
      redactString('https://xyz.supabase.co/storage/v1/object/sign/a.png?token=abc123'),
    ).toBe('https://xyz.supabase.co/storage/v1/object/sign/a.png?token=[redacted]')
  })

  it('leaves error codes and ordinary diagnostics alone', () => {
    expect(redactString('error code: 500 while loading messages')).toBe(
      'error code: 500 while loading messages',
    )
  })
})

describe('scrubEvent', () => {
  it('drops the user and raw request data, then scrubs every string', () => {
    const scrubbed = scrubEvent({
      message: 'failed for diya@demo.example',
      user: { id: 'user-1', email: 'diya@demo.example' },
      request: {
        url: 'https://xyz.supabase.co/auth?access_token=abc123',
        headers: { Authorization: 'Bearer abc123' },
        cookies: 'session=abc123',
        data: { password: 'abc123' },
      },
      extra: { note: 'token=abc123' },
      breadcrumbs: [{ message: 'call https://xyz.supabase.co/x?token=abc123' }],
    })

    expect(scrubbed.user).toBeUndefined()
    expect(scrubbed.request?.headers).toBeUndefined()
    expect(scrubbed.request?.cookies).toBeUndefined()
    expect(scrubbed.request?.data).toBeUndefined()
    expect(JSON.stringify(scrubbed)).not.toContain('diya@demo.example')
    expect(JSON.stringify(scrubbed)).not.toContain('abc123')
  })

  it('handles events without a request or user', () => {
    const event = { message: 'plain failure' }
    expect(scrubEvent(event)).toEqual({ message: 'plain failure' })
  })

  it('redacts structured secret fields by key', () => {
    const scrubbed = scrubEvent({
      extra: { token: 'abc123', accessToken: 'def456', token_count: '3', safe: 'keep me' },
      contexts: { auth: { refresh_token: 'ghi789', status: 'ok' } },
    })

    expect(scrubbed.extra?.token).toBe('[redacted]')
    expect(scrubbed.extra?.accessToken).toBe('[redacted]')
    expect(scrubbed.extra?.token_count).toBe('3')
    expect(scrubbed.extra?.safe).toBe('keep me')
    expect(scrubbed.contexts?.auth?.refresh_token).toBe('[redacted]')
    expect(scrubbed.contexts?.auth?.status).toBe('ok')
  })
})

describe('scrubBreadcrumb', () => {
  it('drops captured headers and scrubs urls and messages', () => {
    const scrubbed = scrubBreadcrumb({
      category: 'fetch',
      message: 'failed for diya@demo.example',
      data: {
        url: 'https://xyz.supabase.co/auth?code=abc123',
        headers: { Authorization: 'Bearer abc123' },
        cookies: 'session=abc123',
      },
    })

    expect(scrubbed.data?.headers).toBeUndefined()
    expect(scrubbed.data?.cookies).toBeUndefined()
    expect(JSON.stringify(scrubbed)).not.toContain('abc123')
    expect(JSON.stringify(scrubbed)).not.toContain('diya@demo.example')
  })

  it('redacts structured secret fields in breadcrumb data', () => {
    const scrubbed = scrubBreadcrumb({
      data: { access_token: 'abc123', session: 'def456', status: 200 },
    })

    expect(scrubbed.data?.access_token).toBe('[redacted]')
    expect(scrubbed.data?.session).toBe('[redacted]')
    expect(scrubbed.data?.status).toBe(200)
  })
})
