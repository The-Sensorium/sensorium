import { MATCHING_MODES, type MatchingMode, type ModeInfo } from './modes'

/** Modes hidden from the mobile UI. The backend, queues and mode code stay
 * intact; remove a mode from this list to offer it again. Kept outside
 * `modes.ts` because that file is generated from the web copy. */
export const HIDDEN_MODES: readonly MatchingMode[] = ['local']

export function isModeAvailable(mode: MatchingMode): boolean {
  return !HIDDEN_MODES.includes(mode)
}

export const AVAILABLE_MATCHING_MODES: ModeInfo[] = MATCHING_MODES.filter((m) => isModeAvailable(m.value))
