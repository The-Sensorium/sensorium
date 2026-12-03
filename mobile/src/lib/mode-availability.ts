import type { Database } from './database.types'
import { MATCHING_MODES, isMatchingMode, type MatchingMode, type ModeInfo } from './modes'

/** Modes hidden from the member UI on web and mobile (mobile copies this file).
 * The backend, queues and mode code stay intact; remove a mode from this list
 * to offer it again. */
export const HIDDEN_MODES: readonly MatchingMode[] = ['local']

export function isModeAvailable(mode: MatchingMode): boolean {
  return !HIDDEN_MODES.includes(mode)
}

export const AVAILABLE_MATCHING_MODES: ModeInfo[] = MATCHING_MODES.filter((m) => isModeAvailable(m.value))

type MatchingStatus = Database['public']['Functions']['get_my_matching_status']['Returns'][number]

/** Modes the member is still waiting in: joined, not yet matched into a
 * cluster, and a mode the member UI still offers (retired modes have no tile). */
export function waitingQueues<T extends Pick<MatchingStatus, 'mode' | 'joined' | 'cluster_id'>>(
  rows: readonly T[] | undefined,
): T[] {
  return (rows ?? []).filter((r) => r.joined && !r.cluster_id && isMatchingMode(r.mode) && isModeAvailable(r.mode))
}
