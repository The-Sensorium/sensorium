import 'expo-sqlite/localStorage/install'
import { AppState, DeviceEventEmitter } from 'react-native'
import {
  appendBackDebugEvent,
  parseBackDebugEvents,
  type BackDebugEvent,
  type BackDebugKind,
} from './back-debug-log'

/** Test builds only: the APK workflow sets this when its back-debug box is
 * ticked. Store builds never set it, so none of this runs for real users. */
export const BACK_DEBUG_ENABLED = process.env.EXPO_PUBLIC_BACK_DEBUG === '1'

const STORAGE_KEY = 'sensorium.backDebugLog'

// Persisted so the log survives Android sending the app to the background,
// which is the very event being investigated.
let events: BackDebugEvent[] = BACK_DEBUG_ENABLED ? load() : []
const listeners = new Set<() => void>()

function load(): BackDebugEvent[] {
  try {
    return parseBackDebugEvents(localStorage.getItem(STORAGE_KEY))
  } catch {
    return []
  }
}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events))
  } catch {
    // Diagnostics only: a failed write must never affect the app.
  }
}

export function recordBackDebug(kind: BackDebugKind, detail: string) {
  if (!BACK_DEBUG_ENABLED) return
  events = appendBackDebugEvent(events, { at: Date.now(), kind, detail })
  save()
  for (const listener of listeners) listener()
}

export function getBackDebugEvents(): BackDebugEvent[] {
  return events
}

export function subscribeBackDebug(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function clearBackDebug() {
  events = []
  save()
  for (const listener of listeners) listener()
}

/** Listens to the raw native back event rather than through BackHandler, so
 * every press that reaches JS is logged no matter which handler consumes it.
 * A background transition with no BACK just before it means the press never
 * reached React Native. */
export function startBackDebugCapture(): () => void {
  if (!BACK_DEBUG_ENABLED) return () => undefined
  const back = DeviceEventEmitter.addListener('hardwareBackPress', () => recordBackDebug('back', ''))
  const app = AppState.addEventListener('change', (state) => recordBackDebug('app', state))
  return () => {
    back.remove()
    app.remove()
  }
}
