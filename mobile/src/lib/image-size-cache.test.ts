import { describe, expect, it } from 'vitest'
import { createImageSizeCache } from './image-size-cache'

describe('createImageSizeCache', () => {
  it('returns null for an unmeasured key', () => {
    expect(createImageSizeCache().get('a')).toBeNull()
  })

  it('returns a stored size', () => {
    const cache = createImageSizeCache()
    cache.set('a', { width: 1080, height: 2400 })
    expect(cache.get('a')).toEqual({ width: 1080, height: 2400 })
  })

  it('evicts the least recently stored key past the cap', () => {
    const cache = createImageSizeCache(2)
    cache.set('a', { width: 1, height: 1 })
    cache.set('b', { width: 2, height: 2 })
    cache.set('a', { width: 1, height: 1 })
    cache.set('c', { width: 3, height: 3 })
    expect(cache.get('b')).toBeNull()
    expect(cache.get('a')).not.toBeNull()
    expect(cache.get('c')).not.toBeNull()
  })

  it('keeps a recently read key over an older unread one', () => {
    const cache = createImageSizeCache(2)
    cache.set('a', { width: 1, height: 1 })
    cache.set('b', { width: 2, height: 2 })
    cache.get('a')
    cache.set('c', { width: 3, height: 3 })
    expect(cache.get('a')).not.toBeNull()
    expect(cache.get('b')).toBeNull()
  })
})
