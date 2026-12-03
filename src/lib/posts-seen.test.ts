import { beforeEach, describe, expect, it } from 'vitest'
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
