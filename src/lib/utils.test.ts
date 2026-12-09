import { describe, expect, it } from 'vitest'
import { cn } from './utils'

describe('cn', () => {
  it('joins truthy class names with a single space', () => {
    expect(cn('a', 'b', 'c')).toBe('a b c')
  })

  it('drops falsy values', () => {
    expect(cn('a', false, null, undefined, 'b')).toBe('a b')
  })

  it('returns an empty string when nothing is truthy', () => {
    expect(cn(false, null, undefined)).toBe('')
  })

  it('returns an empty string with no arguments', () => {
    expect(cn()).toBe('')
  })

  it('keeps duplicates and whitespace-only strings', () => {
    expect(cn('a', 'a')).toBe('a a')
    expect(cn(' ', 'b')).toBe('  b')
  })
})