import { describe, expect, it } from 'vitest'
import { aspectRatio, croppedMime, dragCorner, dragEdge, fitImage, moveFrame, presetFrame, toImageCrop, type Rect } from './crop-math'

const bounds: Rect = { left: 0, top: 0, right: 400, bottom: 300 }
const frame: Rect = { left: 100, top: 100, right: 200, bottom: 200 }

describe('aspectRatio', () => {
  it('is 0 for free and follows the photo for original', () => {
    expect(aspectRatio('free', { width: 4000, height: 3000 })).toBe(0)
    expect(aspectRatio('original', { width: 3000, height: 4000 })).toBeCloseTo(3 / 4)
    expect(aspectRatio('16:9', { width: 1, height: 1 })).toBeCloseTo(16 / 9)
  })
})

describe('fitImage', () => {
  it('fits a landscape photo to the width and centers it', () => {
    expect(fitImage({ width: 400, height: 700 }, { width: 4000, height: 3000 }, 20)).toEqual({ left: 20, top: 215, right: 380, bottom: 485 })
  })
})

describe('presetFrame', () => {
  it('covers the photo when free', () => {
    expect(presetFrame(bounds, 0)).toEqual(bounds)
  })

  it('centers the largest square', () => {
    expect(presetFrame(bounds, 1)).toEqual({ left: 50, top: 0, right: 350, bottom: 300 })
  })
})

describe('dragCorner', () => {
  it('moves only the dragged corner when free', () => {
    expect(dragCorner(frame, 'br', 50, 20, bounds, 0, 40)).toEqual({ left: 100, top: 100, right: 250, bottom: 220 })
  })

  it('stops at the photo edge and at the minimum size', () => {
    expect(dragCorner(frame, 'tl', -500, 500, bounds, 0, 40)).toEqual({ left: 0, top: 160, right: 200, bottom: 200 })
  })

  it('keeps the shape when locked, anchored on the opposite corner', () => {
    expect(dragCorner(frame, 'br', 50, 0, bounds, 1, 40)).toEqual({ left: 100, top: 100, right: 250, bottom: 250 })
  })

  it('limits a locked frame by the tighter side', () => {
    expect(dragCorner(frame, 'br', 500, 500, bounds, 1, 40)).toEqual({ left: 100, top: 100, right: 300, bottom: 300 })
  })
})

describe('dragEdge', () => {
  it('moves one edge within limits', () => {
    expect(dragEdge(frame, 'l', -30, bounds, 40)).toEqual({ ...frame, left: 70 })
    expect(dragEdge(frame, 'b', -90, bounds, 40)).toEqual({ ...frame, bottom: 140 })
  })
})

describe('moveFrame', () => {
  it('slides the frame and stops at the photo edge', () => {
    expect(moveFrame(frame, 500, -500, bounds)).toEqual({ left: 300, top: 0, right: 400, bottom: 100 })
  })
})

describe('toImageCrop', () => {
  it('maps the frame into photo pixels', () => {
    const display: Rect = { left: 20, top: 215, right: 380, bottom: 485 }
    const crop = toImageCrop({ left: 20, top: 215, right: 200, bottom: 350 }, display, { width: 4000, height: 3000 })
    expect(crop).toEqual({ originX: 0, originY: 0, width: 2000, height: 1500 })
  })
})

describe('croppedMime', () => {
  it('keeps PNG and WebP and turns the rest into JPEG', () => {
    expect(croppedMime('image/png')).toBe('image/png')
    expect(croppedMime('image/webp')).toBe('image/webp')
    expect(croppedMime('image/jpeg')).toBe('image/jpeg')
  })
})
