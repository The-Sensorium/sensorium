import { describe, expect, it } from 'vitest'
import { formatCallDuration, formatPostAge } from './format'

describe('formatCallDuration', () => {
  it('formats minutes and seconds', () => {
    expect(formatCallDuration(0)).toBe('0:00')
    expect(formatCallDuration(5)).toBe('0:05')
    expect(formatCallDuration(65)).toBe('1:05')
    expect(formatCallDuration(59 * 60 + 59)).toBe('59:59')
  })

  it('formats hours once past an hour', () => {
    expect(formatCallDuration(3600)).toBe('1:00:00')
    expect(formatCallDuration(3661)).toBe('1:01:01')
  })

  it('clamps invalid or negative input to zero', () => {
    expect(formatCallDuration(-5)).toBe('0:00')
    expect(formatCallDuration(Number.NaN)).toBe('0:00')
    expect(formatCallDuration(Number.POSITIVE_INFINITY)).toBe('0:00')
  })
})

describe('formatPostAge', () => {
  const now = new Date('2026-05-10T12:00:00Z')
  it('shows short relative ages within a week', () => {
    expect(formatPostAge('2026-05-10T11:59:30Z', now)).toBe('now')
    expect(formatPostAge('2026-05-10T11:55:00Z', now)).toBe('5m')
    expect(formatPostAge('2026-05-10T09:00:00Z', now)).toBe('3h')
    expect(formatPostAge('2026-05-08T12:00:00Z', now)).toBe('2d')
  })
  it('falls back to a date after a week', () => {
    expect(formatPostAge('2026-04-01T12:00:00Z', now)).not.toMatch(/^d+[mhd]$/)
  })
})
