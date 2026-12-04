/** Diagnostic log for the Android back-button investigation. Pure so it can
 * be unit tested; the React Native wiring lives in back-debug.ts. Only active
 * in test builds made with EXPO_PUBLIC_BACK_DEBUG=1. */

export type BackDebugKind = 'back' | 'screen' | 'app'

export interface BackDebugEvent {
  at: number
  kind: BackDebugKind
  detail: string
}

export const BACK_DEBUG_MAX_EVENTS = 40

/** Appends an event, keeping only the newest BACK_DEBUG_MAX_EVENTS. */
export function appendBackDebugEvent(
  events: readonly BackDebugEvent[],
  event: BackDebugEvent,
): BackDebugEvent[] {
  const next = [...events, event]
  return next.length > BACK_DEBUG_MAX_EVENTS ? next.slice(next.length - BACK_DEBUG_MAX_EVENTS) : next
}

/** Reads a stored log, dropping anything that is not a well-formed event. */
export function parseBackDebugEvents(raw: string | null): BackDebugEvent[] {
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (e): e is BackDebugEvent =>
          typeof e === 'object' &&
          e !== null &&
          typeof (e as BackDebugEvent).at === 'number' &&
          ['back', 'screen', 'app'].includes((e as BackDebugEvent).kind) &&
          typeof (e as BackDebugEvent).detail === 'string',
      )
      .slice(-BACK_DEBUG_MAX_EVENTS)
  } catch {
    return []
  }
}

/** 24-hour local time with milliseconds, e.g. 15:09:42.317. */
export function formatBackDebugTime(at: number): string {
  const d = new Date(at)
  const pad = (n: number, width = 2) => String(n).padStart(width, '0')
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`
}

export function describeBackDebugEvent(event: BackDebugEvent): string {
  switch (event.kind) {
    case 'back':
      return 'BACK reached app'
    case 'screen':
      return `screen ${event.detail}`
    case 'app':
      return `app ${event.detail}`
  }
}
