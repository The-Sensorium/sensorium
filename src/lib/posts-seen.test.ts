import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clusterPostsSeenKey, getPostsSeenAt, markPostsSeen, postsSeenKey, resolveSeenAt } from './posts-seen'

const NOW = new Date('2026-05-01T12:00:00.000Z')
const PAST = '2026-04-30T08:00:00.000Z'
const FUTURE = '2026-05-02T08:00:00.000Z'

beforeEach(() => {
  window.localStorage.clear()
})

describe('resolveSeenAt', () => {
  it('keeps a valid past watermark', () => {
    expect(resolveSeenAt(PAST, NOW)).toBe(PAST)
  })

  it('falls back to now for missing, unparsable or future values', () => {
    expect(resolveSeenAt(null, NOW)).toBe(NOW.toISOString())
    expect(resolveSeenAt('nope', NOW)).toBe(NOW.toISOString())
    expect(resolveSeenAt(FUTURE, NOW)).toBe(NOW.toISOString())
  })
})

describe('getPostsSeenAt', () => {
  it('starts a first-ever cluster at now and stores it', () => {
    expect(getPostsSeenAt('u1', 'c1', NOW)).toBe(NOW.toISOString())
    expect(window.localStorage.getItem(clusterPostsSeenKey('u1', 'c1'))).toBe(NOW.toISOString())
  })

  it('inherits the account-wide watermark for a new cluster', () => {
    window.localStorage.setItem(postsSeenKey('u1'), PAST)
    expect(getPostsSeenAt('u1', 'c2', NOW)).toBe(PAST)
  })

  it('prefers the cluster watermark', () => {
    window.localStorage.setItem(postsSeenKey('u1'), PAST)
    window.localStorage.setItem(clusterPostsSeenKey('u1', 'c1'), '2026-04-01T00:00:00.000Z')
    expect(getPostsSeenAt('u1', 'c1', NOW)).toBe('2026-04-01T00:00:00.000Z')
  })
})

describe('markPostsSeen', () => {
  it('advances the cluster and account-wide watermarks', () => {
    markPostsSeen('u1', 'c1', NOW)
    expect(window.localStorage.getItem(clusterPostsSeenKey('u1', 'c1'))).toBe(NOW.toISOString())
    expect(window.localStorage.getItem(postsSeenKey('u1'))).toBe(NOW.toISOString())
  })
})

describe('posts-seen extra coverage', () => {
  it('builds namespaced storage keys', () => {
    expect(postsSeenKey('u1')).toBe('sensorium:posts-seen:u1')
    expect(clusterPostsSeenKey('u1', 'c1')).toBe('sensorium:posts-seen:u1:c1')
  })

  it('rewrites an invalid cluster watermark after falling back to now', () => {
    window.localStorage.setItem(clusterPostsSeenKey('u1', 'c1'), 'not-a-date')
    expect(getPostsSeenAt('u1', 'c1', NOW)).toBe(NOW.toISOString())
    expect(window.localStorage.getItem(clusterPostsSeenKey('u1', 'c1'))).toBe(NOW.toISOString())
  })

  it('ignores a future account-wide watermark and starts at now', () => {
    window.localStorage.setItem(postsSeenKey('u1'), FUTURE)
    expect(getPostsSeenAt('u1', 'c9', NOW)).toBe(NOW.toISOString())
    expect(window.localStorage.getItem(clusterPostsSeenKey('u1', 'c9'))).toBe(NOW.toISOString())
  })

  it('keeps an existing valid cluster watermark without rewriting it', () => {
    window.localStorage.setItem(clusterPostsSeenKey('u1', 'c1'), PAST)
    expect(getPostsSeenAt('u1', 'c1', NOW)).toBe(PAST)
    expect(window.localStorage.getItem(clusterPostsSeenKey('u1', 'c1'))).toBe(PAST)
  })

  it('survives storage reads that throw', () => {
    const spy = vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    try {
      expect(getPostsSeenAt('u1', 'c1', NOW)).toBe(NOW.toISOString())
    } finally {
      spy.mockRestore()
    }
  })

  it('survives storage writes that throw', () => {
    const spy = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    try {
      expect(() => markPostsSeen('u1', 'c1', NOW)).not.toThrow()
      expect(getPostsSeenAt('u1', 'c2', NOW)).toBe(NOW.toISOString())
    } finally {
      spy.mockRestore()
    }
  })
})
