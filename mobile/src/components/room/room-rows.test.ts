import { describe, expect, it } from 'vitest'
import type { Message } from '../../features/cluster'
import type { Signal } from '../../features/signals'
import type { TimelineItem } from '../../lib/room-timeline'
import { buildRoomRows } from './room-rows'

const msg = (id: string, author_id: string, created_at: string): TimelineItem => ({
  kind: 'message',
  data: { id, author_id, created_at } as Message,
})

describe('buildRoomRows', () => {
  it('returns newest first with message ids as keys', () => {
    const rows = buildRoomRows(
      [
        msg('m1', 'a', '2026-01-01T10:00:00Z'),
        { kind: 'signal', data: { id: 's1', author_id: 'b', created_at: '2026-01-01T10:01:00Z' } as Signal },
      ],
      new Set(),
    )
    expect(rows.map((r) => r.key)).toEqual(['signal-s1', 'm1'])
  })

  it('groups one author within 30 minutes on the same day', () => {
    const rows = buildRoomRows(
      [
        msg('m1', 'a', '2026-01-01T10:00:00Z'),
        msg('m2', 'a', '2026-01-01T10:20:00Z'),
        msg('m3', 'a', '2026-01-01T11:00:00Z'),
        msg('m4', 'b', '2026-01-01T11:01:00Z'),
        msg('m5', 'b', '2026-01-02T11:02:00Z'),
      ],
      new Set(),
    ).reverse()
    expect(rows.map((r) => [r.key, r.showDay, r.showAuthor])).toEqual([
      ['m1', true, true],
      ['m2', false, false],
      ['m3', false, true],
      ['m4', false, true],
      ['m5', true, true],
    ])
  })

  it('never groups a muted author', () => {
    const rows = buildRoomRows(
      [msg('m1', 'a', '2026-01-01T10:00:00Z'), msg('m2', 'a', '2026-01-01T10:01:00Z')],
      new Set(['a']),
    )
    expect(rows.every((r) => r.showAuthor)).toBe(true)
  })
})
