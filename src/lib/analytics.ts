import type { BeforeSendEvent } from '@vercel/analytics/react'

/** Email links carry a one-time token in the query string; never report them. */
export function dropEmailLinkEvents(event: BeforeSendEvent): BeforeSendEvent | null {
  try {
    if (new URL(event.url, window.location.origin).pathname === '/auth/confirm') return null
  } catch {
    return event
  }
  return event
}
