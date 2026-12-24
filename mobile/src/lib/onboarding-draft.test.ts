import { describe, expect, it } from 'vitest'
import { ageOnDate, formatDob, latestDob, parseISODate, toISODate } from './onboarding-draft'

describe('date of birth helpers', () => {
  it('round-trips a date without shifting the day', () => {
    expect(toISODate(parseISODate('1998-03-01')!)).toBe('1998-03-01')
  })

  it('rejects dates that do not exist', () => {
    expect(parseISODate('2001-02-29')).toBeNull()
    expect(parseISODate('')).toBeNull()
  })

  it('allows someone turning 18 today', () => {
    const today = new Date(2026, 11, 24, 12)
    const latest = toISODate(latestDob(today))
    expect(latest).toBe('2008-12-24')
    expect(ageOnDate(latest, today)).toBe(18)
  })

  it('spells out the month', () => {
    expect(formatDob('1998-03-12', 'en-GB')).toBe('12 March 1998')
    expect(formatDob('1998-03-12', 'en-US')).toBe('March 12, 1998')
  })

  it('leaves an unreadable value as it is', () => {
    expect(formatDob('nope')).toBe('nope')
  })
})
