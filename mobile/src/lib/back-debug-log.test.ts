import { describe, expect, it } from 'vitest'
import {
  BACK_DEBUG_MAX_EVENTS,
  appendBackDebugEvent,
  describeBackDebugEvent,
  formatBackDebugTime,
  parseBackDebugEvents,
  type BackDebugEvent,
} from './back-debug-log'

const event = (at: number, kind: BackDebugEvent['kind'] = 'back', detail = ''): BackDebugEvent => ({ at, kind, detail })

describe('appendBackDebugEvent', () => {
  it('appends in order', () => {
    const log = appendBackDebugEvent([event(1)], event(2, 'screen', '/posts'))
    expect(log.map((e) => e.at)).toEqual([1, 2])
  })

  it('keeps only the newest events once full', () => {
    let log: BackDebugEvent[] = []
    for (let i = 0; i < BACK_DEBUG_MAX_EVENTS + 5; i++) log = appendBackDebugEvent(log, event(i))
    expect(log).toHaveLength(BACK_DEBUG_MAX_EVENTS)
    expect(log[0].at).toBe(5)
    expect(log[log.length - 1].at).toBe(BACK_DEBUG_MAX_EVENTS + 4)
  })
})

describe('parseBackDebugEvents', () => {
  it('returns an empty log for missing or invalid storage', () => {
    expect(parseBackDebugEvents(null)).toEqual([])
    expect(parseBackDebugEvents('not json')).toEqual([])
    expect(parseBackDebugEvents('{"at":1}')).toEqual([])
  })

  it('drops malformed entries and keeps valid ones', () => {
    const raw = JSON.stringify([event(1), { at: 'x', kind: 'back', detail: '' }, { at: 2, kind: 'nope', detail: '' }, event(3, 'app', 'background')])
    expect(parseBackDebugEvents(raw)).toEqual([event(1), event(3, 'app', 'background')])
  })
})

describe('formatting', () => {
  it('formats local time with milliseconds', () => {
    const at = new Date(2026, 11, 4, 9, 5, 7, 42).getTime()
    expect(formatBackDebugTime(at)).toBe('09:05:07.042')
  })

  it('describes each kind', () => {
    expect(describeBackDebugEvent(event(1, 'back'))).toBe('BACK reached app')
    expect(describeBackDebugEvent(event(1, 'screen', '/posts'))).toBe('screen /posts')
    expect(describeBackDebugEvent(event(1, 'app', 'background'))).toBe('app background')
  })
})
