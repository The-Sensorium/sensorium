import { describe, expect, it } from 'vitest'
import { buildFeedEngagement, isFeedPending, resolveFeedClusterId } from './posts-feed'

describe('resolveFeedClusterId', () => {
  it('keeps the picked cluster while the caller is still in it', () => {
    expect(resolveFeedClusterId('b', ['a', 'b'])).toBe('b')
  })

  it('falls back to the first cluster when nothing or a stale cluster is picked', () => {
    expect(resolveFeedClusterId(null, ['a', 'b'])).toBe('a')
    expect(resolveFeedClusterId('gone', ['a', 'b'])).toBe('a')
  })

  it('returns null with no clusters', () => {
    expect(resolveFeedClusterId('a', [])).toBeNull()
  })
})

describe('buildFeedEngagement', () => {
  const counts = [
    { post_id: 'p1', likes_count: 3, comments_count: 2 },
    { post_id: 'p2', likes_count: 0, comments_count: 0 },
  ]

  it('reads counts from the aggregate and the heart from the caller likes', () => {
    const get = buildFeedEngagement(
      counts,
      [
        { post_id: 'p1', user_id: 'me' },
        { post_id: 'p1', user_id: 'other' },
      ],
      'me',
    )
    expect(get('p1')).toEqual({ likes: 3, comments: 2, mine: true })
    expect(get('p2')).toEqual({ likes: 0, comments: 0, mine: false })
  })

  it('counts the caller like on a post the aggregate has not seen yet', () => {
    const get = buildFeedEngagement(counts, [{ post_id: 'p3', user_id: 'me' }], 'me')
    expect(get('p3')).toEqual({ likes: 1, comments: 0, mine: true })
  })

  it('defaults unknown posts and missing data to zero', () => {
    const get = buildFeedEngagement(undefined, undefined, null)
    expect(get('p1')).toEqual({ likes: 0, comments: 0, mine: false })
  })

  it('ignores likes without a signed-in user', () => {
    const get = buildFeedEngagement(counts, [{ post_id: 'p1', user_id: 'me' }], null)
    expect(get('p1').mine).toBe(false)
  })
})

describe('isFeedPending', () => {
  const settled = { isPending: false }
  const pending = { isPending: true }

  it('waits for the cluster list', () => {
    expect(isFeedPending({ clusters: pending, hasClusters: false, clusterId: null, card: [] })).toBe(true)
  })

  it('stops waiting when the caller has no clusters', () => {
    expect(isFeedPending({ clusters: settled, hasClusters: false, clusterId: null, card: [pending] })).toBe(false)
  })

  it('waits until every card query settles', () => {
    expect(isFeedPending({ clusters: settled, hasClusters: true, clusterId: 'c', card: [settled, pending] })).toBe(true)
    expect(isFeedPending({ clusters: settled, hasClusters: true, clusterId: 'c', card: [settled, settled] })).toBe(false)
  })

  it('waits while a cluster is not resolved yet', () => {
    expect(isFeedPending({ clusters: settled, hasClusters: true, clusterId: null, card: [] })).toBe(true)
  })
})
