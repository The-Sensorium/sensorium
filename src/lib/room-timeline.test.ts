import { describe, expect, it } from 'vitest'
import type { Message } from '../features/cluster'
import type { Signal } from '../features/signals'
import type { Vote } from '../features/votes'
import { buildTimeline, dayKey, timelineHasMessage } from './room-timeline'

const message = (id: string, created_at: string, deleted_at: string | null = null) =>
  ({ id, created_at, deleted_at }) as Message
const signal = (id: string, created_at: string, status: string) => ({ id, created_at, status }) as Signal
const vote = (id: string, created_at: string, status: string, type = 'remove_member') =>
  ({ id, created_at, status, type }) as Vote

describe('dayKey', () => {
  it('keeps the calendar date of an ISO timestamp', () => {
    expect(dayKey('2026-03-04T23:59:00Z')).toBe('2026-03-04')
  })
})

describe('buildTimeline', () => {
  it('merges live items in creation order and drops dead ones', () => {
    const timeline = buildTimeline(
      [message('m2', '2026-01-03T00:00:00Z'), message('gone', '2026-01-01T00:00:00Z', '2026-01-02T00:00:00Z')],
      [signal('s1', '2026-01-02T00:00:00Z', 'open'), signal('s2', '2026-01-01T00:00:00Z', 'resolved')],
      [
        vote('v1', '2026-01-01T00:00:00Z', 'open'),
        vote('v2', '2026-01-04T00:00:00Z', 'closed'),
        vote('v3', '2026-01-04T00:00:00Z', 'open', 'select_candidate'),
      ],
    )
    expect(timeline.map((it) => `${it.kind}:${it.data.id}`)).toEqual(['vote:v1', 'signal:s1', 'message:m2'])
  })

  it('finds rendered messages only', () => {
    const timeline = buildTimeline([message('m1', '2026-01-01T00:00:00Z')], [signal('s1', '2026-01-01T00:00:00Z', 'open')], [])
    expect(timelineHasMessage(timeline, 'm1')).toBe(true)
    expect(timelineHasMessage(timeline, 's1')).toBe(false)
  })
})
