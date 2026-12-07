import { describe, expect, it } from 'vitest'
import { readReceiptsExpired } from './seen-by'

describe('readReceiptsExpired', () => {
  const day = 24 * 60 * 60 * 1000
  const now = Date.parse('2026-06-01T00:00:00Z')

  it('keeps receipts for messages younger than 90 days', () => {
    expect(readReceiptsExpired(new Date(now - 89 * day).toISOString(), now)).toBe(false)
  })

  it('treats messages 90 days or older as past the receipt window', () => {
    expect(readReceiptsExpired(new Date(now - 90 * day).toISOString(), now)).toBe(true)
  })
})
