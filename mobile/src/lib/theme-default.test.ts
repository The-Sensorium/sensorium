import { describe, expect, it } from 'vitest'
import { storedThemeChoice } from './theme-default'

describe('storedThemeChoice', () => {
  it('starts a fresh install in the light theme', () => {
    expect(storedThemeChoice(null)).toBe('light')
  })

  it('keeps a choice the user saved', () => {
    expect(storedThemeChoice('system')).toBe('system')
    expect(storedThemeChoice('dark')).toBe('dark')
    expect(storedThemeChoice('light')).toBe('light')
  })

  it('falls back to light for an unknown stored value', () => {
    expect(storedThemeChoice('sepia')).toBe('light')
  })
})
