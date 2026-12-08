import { describe, expect, it } from 'vitest'
import { colors, darkColors, withAlpha } from './theme-tokens'

describe('surface roles', () => {
  it('defines the same tokens in both schemes', () => {
    expect(Object.keys(darkColors).sort()).toEqual(Object.keys(colors).sort())
  })

  it('keeps the page, raised card, and tonal card distinct in both schemes', () => {
    expect(colors.surfaceRaised).not.toBe(colors.background)
    expect(colors.surfaceCard).not.toBe(colors.surfaceRaised)
    expect(darkColors.surfaceRaised).not.toBe(darkColors.background)
    expect(darkColors.surfaceCard).not.toBe(darkColors.surfaceRaised)
  })
})

describe('scrim roles', () => {
  function rgb(value: string) {
    const match = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/)
    if (!match) throw new Error(`Not an rgb color: ${value}`)
    return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]) }
  }

  it('dims the light page with a warm scrim and keeps the dark scrim neutral', () => {
    const light = rgb(colors.scrim)
    expect(light.r).toBeGreaterThan(light.b)
    expect(rgb(darkColors.scrim)).toEqual({ r: 0, g: 0, b: 0 })
  })
})

describe('withAlpha', () => {
  it('appends an 8-bit alpha channel to a hex token', () => {
    expect(withAlpha('#93000a', 0.4)).toBe('#93000a66')
    expect(withAlpha('#ffdad6', 0.4)).toBe('#ffdad666')
  })

  it('clamps the alpha to the 0 to 1 range', () => {
    expect(withAlpha('#93000a', 0)).toBe('#93000a00')
    expect(withAlpha('#93000a', 1)).toBe('#93000aff')
    expect(withAlpha('#93000a', 2)).toBe('#93000aff')
    expect(withAlpha('#93000a', -1)).toBe('#93000a00')
  })

  it('keeps an existing alpha channel out of the result', () => {
    expect(withAlpha('#93000a80', 0.4)).toBe('#93000a66')
  })
})
