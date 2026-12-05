import { describe, expect, it } from 'vitest'
import { gifAspectRatio, splitIntoColumns } from './gif-columns'

describe('gifAspectRatio', () => {
  it('uses the GIF size', () => {
    expect(gifAspectRatio({ width: 480, height: 270 })).toBeCloseTo(16 / 9)
    expect(gifAspectRatio({ width: 300, height: 300 })).toBe(1)
  })

  it('falls back to 16:9 without a size', () => {
    expect(gifAspectRatio({ width: 0, height: 0 })).toBeCloseTo(16 / 9)
  })

  it('clamps extreme shapes', () => {
    expect(gifAspectRatio({ width: 100, height: 1000 })).toBe(0.5)
    expect(gifAspectRatio({ width: 1000, height: 10 })).toBe(3)
  })
})

describe('splitIntoColumns', () => {
  it('places each item in the shortest column, keeping order within columns', () => {
    const tall = { id: 'tall', width: 100, height: 200 }
    const a = { id: 'a', width: 200, height: 100 }
    const b = { id: 'b', width: 200, height: 100 }
    const c = { id: 'c', width: 200, height: 100 }
    const [left, right] = splitIntoColumns([tall, a, b, c], 2)
    expect(left.map((g) => g.id)).toEqual(['tall'])
    expect(right.map((g) => g.id)).toEqual(['a', 'b', 'c'])
  })

  it('handles an empty list', () => {
    expect(splitIntoColumns([], 2)).toEqual([[], []])
  })
})
