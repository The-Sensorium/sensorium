import * as Sentry from '@sentry/react'
import { scrubBreadcrumb, scrubEvent } from './sentry-scrub'

// The DSN is public. A missing or malformed value disables reporting so local
// dev and CI builds work without a Sentry project.
const DSN_PATTERN = /^https:\/\/[^@\s/]+@[^/\s]+\/\d+$/
const dsn = (import.meta.env.VITE_SENTRY_DSN as string | undefined)?.trim()

export const isSentryConfigured = Boolean(dsn && DSN_PATTERN.test(dsn))

/**
 * Error monitoring only: uncaught exceptions and unhandled rejections.
 * Tracing, profiling and replay stay off so the SDK adds no performance
 * sampling or screen-recording surface to the site.
 */
export function initSentry() {
  if (!dsn) return
  if (!isSentryConfigured) {
    if (import.meta.env.DEV) {
      console.warn('VITE_SENTRY_DSN is not a valid Sentry DSN; error reporting is off.')
    }
    return
  }

  Sentry.init({
    dsn,
    environment:
      (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined)?.trim() ||
      (import.meta.env.DEV ? 'development' : 'production'),
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false,
      databaseQueryData: false,
      queues: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
    },
    tracesSampleRate: 0,
    maxBreadcrumbs: 50,
    attachStacktrace: true,
    ignoreErrors: [
      'ResizeObserver loop limit exceeded',
      'ResizeObserver loop completed with undelivered notifications.',
    ],
    initialScope: { tags: { app: 'sensorium-web' } },
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
  })
}
