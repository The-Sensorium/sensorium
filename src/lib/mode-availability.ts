import { CLUSTER_SIZE } from './constants'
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

/** Modes that only group people who fit each other's age preferences, so the
 * waiting count can pass CLUSTER_SIZE without a cluster forming. */
export function isAgeFilteredMode(mode: string): boolean {
  return mode === 'local' || mode === 'open_mix'
}

export const AGE_MATCH_NOTE = `A cluster forms when ${CLUSTER_SIZE} people fit each other’s age preferences.`

const SLOW_FILL_MATCH = new Map<string, string>([
  ['exact_birthdate', 'born on the same day'],
  ['birth_year_month', 'born in the same month and year'],
  ['birth_year', 'born in the same year'],
])

/** Birthday modes split people into many small queues, so a full set of
 * CLUSTER_SIZE can take a long time. Shown before joining only: members choose
 * these on purpose, so the copy sets expectations instead of steering them. */
export function slowFillNote(mode: string): string | null {
  const match = SLOW_FILL_MATCH.get(mode)
  if (!match) return null
  return `A cluster needs ${CLUSTER_SIZE} people ${match}, so this queue can take a long time to fill.`
}

export function queueCountLabel(mode: string, count: number): string {
  return isAgeFilteredMode(mode) ? `${count} waiting` : `${count} of ${CLUSTER_SIZE} in queue`
}
