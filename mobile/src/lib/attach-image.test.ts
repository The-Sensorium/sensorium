import { describe, expect, it } from 'vitest'
import { canCrop, toFileUri, validateAttachImage } from './attach-image'

const MB = 1024 * 1024

describe('validateAttachImage', () => {
  it('accepts large photos, since they are resized before upload', () => {
    expect(validateAttachImage('image/jpeg', 12 * MB)).toBeNull()
    expect(validateAttachImage('image/png', 8 * MB)).toBeNull()
  })

  it('keeps the 5 MB cap for GIFs', () => {
    expect(validateAttachImage('image/gif', 4 * MB)).toBeNull()
    expect(validateAttachImage('image/gif', 6 * MB)).toBe('GIFs must be 5 MB or smaller.')
  })

  it('rejects unsupported types', () => {
    expect(validateAttachImage('image/heic', 1 * MB)).toBe('Only JPG, PNG, WebP and GIF images are supported.')
  })

  it('accepts a missing file size', () => {
    expect(validateAttachImage('image/gif', null)).toBeNull()
  })
})

describe('canCrop', () => {
  const photo = { uri: 'file:///a.jpg', mime: 'image/jpeg', width: 4000, height: 3000 }

  it('allows still images with known dimensions', () => {
    expect(canCrop(photo)).toBe(true)
  })

  it('skips GIFs and images without dimensions', () => {
    expect(canCrop({ ...photo, mime: 'image/gif' })).toBe(false)
    expect(canCrop({ ...photo, width: 0 })).toBe(false)
  })
})

describe('toFileUri', () => {
  it('prefixes bare iOS paths and keeps URIs as they are', () => {
    expect(toFileUri('/tmp/x.jpg')).toBe('file:///tmp/x.jpg')
    expect(toFileUri('file:///data/x.jpg')).toBe('file:///data/x.jpg')
  })
})
