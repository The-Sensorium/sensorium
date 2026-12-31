import { describe, expect, it } from 'vitest'
import { voteErrorMessage } from './vote-error'

describe('voteErrorMessage', () => {
  it('explains known server codes', () => {
    expect(voteErrorMessage({ message: 'invalid_name' }, 'start the vote')).toBe('Use a name between 1 and 50 characters.')
    expect(voteErrorMessage({ message: 'rate_limited' }, 'cast your vote')).toContain('wait a bit')
  })

  it('never shows an unknown message as is', () => {
    expect(voteErrorMessage({ message: 'not_authenticated' }, 'cast your vote')).toBe(
      'Could not cast your vote. Please try again.',
    )
  })

  it('points at the connection when the request never arrived', () => {
    expect(voteErrorMessage(new Error('Network request failed'), 'start the vote')).toBe(
      'Check your connection and try again.',
    )
  })
})
