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
