import { describe, expect, it } from 'vitest'
import { formatCallDuration, formatPostAge } from './format'

describe('formatPostAge', () => {
  const now = new Date(2026, 11, 3, 12, 0, 0)
  const ago = (ms: number) => new Date(now.getTime() - ms)
  const MIN = 60_000
  const HOUR = 60 * MIN
  const DAY = 24 * HOUR

  it('shows now under a minute, including clock skew into the future', () => {
    expect(formatPostAge(ago(30_000), now)).toBe('now')
    expect(formatPostAge(new Date(now.getTime() + 5_000), now)).toBe('now')
  })

  it('shows minutes, hours, and days within a week', () => {
    expect(formatPostAge(ago(5 * MIN), now)).toBe('5m')
    expect(formatPostAge(ago(59 * MIN), now)).toBe('59m')
    expect(formatPostAge(ago(3 * HOUR), now)).toBe('3h')
    expect(formatPostAge(ago(23 * HOUR), now)).toBe('23h')
    expect(formatPostAge(ago(2 * DAY), now)).toBe('2d')
    expect(formatPostAge(ago(6 * DAY), now)).toBe('6d')
  })

  it('falls back to the date after a week, adding the year only for past years', () => {
    const lastWeek = ago(8 * DAY)
    expect(formatPostAge(lastWeek, now)).toBe(
      new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(lastWeek),
    )
    const lastYear = new Date(2025, 5, 1)
    expect(formatPostAge(lastYear, now)).toBe(
      new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(lastYear),
    )
  })
})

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
