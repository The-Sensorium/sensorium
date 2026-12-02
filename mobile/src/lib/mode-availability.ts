import { MATCHING_MODES, type MatchingMode, type ModeInfo } from './modes'

/** Modes hidden from the member UI on web and mobile (mobile copies this file).
 * The backend, queues and mode code stay intact; remove a mode from this list
 * to offer it again. */
export const HIDDEN_MODES: readonly MatchingMode[] = ['local']

export function isModeAvailable(mode: MatchingMode): boolean {
  return !HIDDEN_MODES.includes(mode)
}

export const AVAILABLE_MATCHING_MODES: ModeInfo[] = MATCHING_MODES.filter((m) => isModeAvailable(m.value))
