import * as Sentry from '@sentry/react-native'
import { scrubBreadcrumb, scrubEvent } from './sentry-scrub'

// The DSN is public. A missing or malformed value disables reporting so local
// dev and CI bundle checks work without a Sentry project.
const DSN_PATTERN = /^https:\/\/[^@\s/]+@[^/\s]+\/\d+$/
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim()

export const isSentryConfigured = Boolean(dsn && DSN_PATTERN.test(dsn))

/**
 * Error monitoring only: crashes and unhandled errors, with session tracking
 * for release health. Tracing, profiling and replay stay off so the SDK adds
 * no performance sampling or screen-recording surface to the app.
 */
export function initSentry() {
  if (!dsn) return
  if (!isSentryConfigured) {
    if (__DEV__) {
      console.warn('EXPO_PUBLIC_SENTRY_DSN is not a valid Sentry DSN; error reporting is off.')
    }
    return
  }

  Sentry.init({
    dsn,
    environment:
      process.env.EXPO_PUBLIC_SENTRY_ENVIRONMENT?.trim() ||
      (__DEV__ ? 'development' : 'production'),
    sendDefaultPii: false,
    tracesSampleRate: 0,
    maxBreadcrumbs: 50,
    attachStacktrace: true,
    // Release-health sessions carry a random app-instance ID, which the store
    // privacy forms would have to declare. The app stores already report crash
    // metrics, so we keep Sentry to error diagnostics only.
    enableAutoSessionTracking: false,
    initialScope: { tags: { app: 'sensorium-mobile' } },
    beforeSend: (event) => scrubEvent(event),
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
  })
}
