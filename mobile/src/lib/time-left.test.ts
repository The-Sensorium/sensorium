import { describe, expect, it } from 'vitest'
import { compactLabelFor } from './time-left'

const now = Date.parse('2026-01-01T00:00:00Z')
const after = (minutes: number) => new Date(now + minutes * 60_000).toISOString()

describe('compactLabelFor', () => {
  it.each([
    [72 * 60, '3 days left'],
    [72 * 60 - 1, '2 days left'],
    [24 * 60, '1 day left'],
    [24 * 60 - 1, '23 hours left'],
    [60, '1 hour left'],
    [59, '59 minutes left'],
    [0.5, '1 minute left'],
  ])('shows only the largest unit for %s minutes', (minutes, text) => {
    expect(compactLabelFor(after(minutes), now)).toEqual({ text, expired: false })
  })

  it('says when the time is up', () => {
    expect(compactLabelFor(after(0), now)).toEqual({ text: 'Expired', expired: true })
  })
})
