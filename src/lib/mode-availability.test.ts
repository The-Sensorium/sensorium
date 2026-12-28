import { describe, expect, it } from 'vitest'
import { AVAILABLE_MATCHING_MODES, HIDDEN_MODES, isModeAvailable } from './mode-availability'
import { MATCHING_MODES } from './modes'
import { slowFillNote, waitingQueues } from './mode-availability'
import type { Database } from './database.types'

type QueueRow = Database['public']['Functions']['get_my_matching_status']['Returns'][number]

describe('mode availability', () => {
  it('hides local radius', () => {
    expect(isModeAvailable('local')).toBe(false)
    expect(AVAILABLE_MATCHING_MODES.map((m) => m.value)).not.toContain('local')
  })

  it('keeps every other mode available in the original order', () => {
    expect(AVAILABLE_MATCHING_MODES.map((m) => m.value)).toEqual(
      MATCHING_MODES.map((m) => m.value).filter((v) => !HIDDEN_MODES.includes(v)),
    )
    expect(isModeAvailable('open_mix')).toBe(true)
  })
})

describe('waitingQueues', () => {
  const row = (over: Partial<QueueRow>): QueueRow => ({
    mode: 'open_mix',
    queue_key: 'k',
    label: 'Open Mix',
    joined: true,
    waiting: 3,
    cluster_id: null as unknown as string,
    ...over,
  })

  it('keeps only joined queues that have not formed a cluster', () => {
    const rows = [
      row({ mode: 'open_mix' }),
      row({ mode: 'birth_year', joined: false }),
      row({ mode: 'generation', cluster_id: 'c1' }),
    ]
    expect(waitingQueues(rows).map((r) => r.mode)).toEqual(['open_mix'])
  })

  it('skips hidden and retired modes', () => {
    expect(waitingQueues([row({ mode: 'local' }), row({ mode: 'birth_month' })])).toEqual([])
  })

  it('handles missing data', () => {
    expect(waitingQueues(undefined)).toEqual([])
  })
})

describe('slow fill copy', () => {
  it('names the match each mode needs', () => {
    expect(slowFillNote('exact_birthdate')).toBe(
      'A cluster needs 8 people born on the same day, so this queue can take a long time to fill.',
    )
    expect(slowFillNote('birth_year_month')).toContain('born in the same month and year')
    expect(slowFillNote('birth_year')).toContain('born in the same year,')
  })

  it('has no note for modes that fill quickly', () => {
    expect(slowFillNote('generation')).toBeNull()
    expect(slowFillNote('open_mix')).toBeNull()
  })
})
