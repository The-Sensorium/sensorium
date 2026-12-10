type UnknownRecord = Record<string, unknown>

const REDACTED = '[redacted]'

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const JWT = /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\b/g
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi
const URL_USERINFO = /(https?:\/\/)[^/@\s]+@/gi
const URL_SECRET_PARAM =
  /([?&#](?:code|token|access_token|refresh_token|id_token|api[_-]?key|apikey)=)[^&#\s]+/gi
const SECRET_ASSIGNMENT =
  /\b(access_token|refresh_token|id_token|token|password|secret|api[_-]?key|apikey|authorization|cookie|set-cookie)\b\s*[:=]\s*["']?([^"'&\s,;]+)/gi
const SENSITIVE_KEY =
  /^(?:access_?token|refresh_?token|id_?token|token|password|secret|api[_-]?key|apikey|authorization|cookie|set-cookie|session|session_?token|user)$/i

/**
 * Removes the common ways credentials and addresses end up in a Sentry event:
 * email links, bearer headers, JWTs, deep-link query codes, and Supabase signed
 * URL tokens. Error codes and other diagnostics are left alone.
 */
export function redactString(value: string): string {
  return value
    .replace(URL_USERINFO, '$1[redacted]@')
    .replace(BEARER, 'Bearer [redacted]')
    .replace(JWT, REDACTED)
    .replace(URL_SECRET_PARAM, `$1${REDACTED}`)
    .replace(SECRET_ASSIGNMENT, `$1=${REDACTED}`)
    .replace(EMAIL, REDACTED)
}

function scrubValue(value: unknown, seen: WeakSet<object>): unknown {
  if (typeof value === 'string') return redactString(value)
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, seen))
  if (typeof value !== 'object' || value === null) return value
  if (seen.has(value)) return value
  seen.add(value)

  const record = value as UnknownRecord
  for (const key of Object.keys(record)) {
    record[key] = SENSITIVE_KEY.test(key) ? REDACTED : scrubValue(record[key], seen)
  }
  return value
}

/** Drops the user and raw request body, then scrubs every remaining string. */
export function scrubEvent<T>(event: T): T {
  if (typeof event !== 'object' || event === null) return event
  const record = event as UnknownRecord

  // Sentry would include the signed-in identity and HTTP cookies when enabled.
  // The app never sets a user, but future instrumentation must not leak one.
  delete record.user

  const request = record.request
  if (typeof request === 'object' && request !== null && !Array.isArray(request)) {
    const requestRecord = request as UnknownRecord
    delete requestRecord.cookies
    delete requestRecord.headers
    delete requestRecord.data
    delete requestRecord.env
  }

  scrubValue(event, new WeakSet())
  return event
}

/** Scrubs a breadcrumb and drops any captured request headers or cookies. */
export function scrubBreadcrumb<T>(breadcrumb: T): T {
  if (typeof breadcrumb !== 'object' || breadcrumb === null) return breadcrumb
  const record = breadcrumb as UnknownRecord

  const data = record.data
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    const dataRecord = data as UnknownRecord
    delete dataRecord.headers
    delete dataRecord.cookies
  }

  scrubValue(breadcrumb, new WeakSet())
  return breadcrumb
}
