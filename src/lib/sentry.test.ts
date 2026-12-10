import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { init } = vi.hoisted(() => ({ init: vi.fn() }))

vi.mock('@sentry/react', () => ({ init }))

async function loadSentry() {
  vi.resetModules()
  return import('./sentry')
}

beforeEach(() => {
  vi.unstubAllEnvs()
  init.mockClear()
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('initSentry', () => {
  it('does nothing when the DSN is empty', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', '')

    const { initSentry, isSentryConfigured } = await loadSentry()
    initSentry()

    expect(isSentryConfigured).toBe(false)
    expect(init).not.toHaveBeenCalled()
  })

  it('warns and does nothing when the DSN is malformed', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'not-a-dsn')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const { initSentry, isSentryConfigured } = await loadSentry()
    initSentry()

    expect(isSentryConfigured).toBe(false)
    expect(init).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalledWith(
      'VITE_SENTRY_DSN is not a valid Sentry DSN; error reporting is off.',
    )
  })

  it('initializes error monitoring with the scrubbers', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://key@o1.ingest.sentry.io/42')
    vi.stubEnv('VITE_SENTRY_ENVIRONMENT', 'staging')

    const { initSentry, isSentryConfigured } = await loadSentry()
    initSentry()

    expect(isSentryConfigured).toBe(true)
    expect(init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: 'https://key@o1.ingest.sentry.io/42',
        environment: 'staging',
        tracesSampleRate: 0,
        dataCollection: expect.objectContaining({
          userInfo: false,
          cookies: false,
          httpHeaders: false,
          httpBodies: [],
          urlQueryParams: false,
        }),
      }),
    )

    const options = init.mock.calls[0]![0] as {
      beforeSend: (event: { message: string }) => { message: string }
      beforeBreadcrumb: (breadcrumb: { message: string }) => { message: string }
    }
    expect(options.beforeSend({ message: 'failed for diya@demo.example' }).message).toBe(
      'failed for [redacted]',
    )
    expect(options.beforeBreadcrumb({ message: 'token=abc123' }).message).toBe(
      'token=[redacted]',
    )
  })
})
