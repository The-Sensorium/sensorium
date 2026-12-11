import { describe, expect, it } from 'vitest'
import { invitationErrorMessage } from './invitation-error'

describe('invitationErrorMessage', () => {
  it('explains known server codes', () => {
    expect(invitationErrorMessage({ message: 'cluster_full' }, 'accept')).toBe('This cluster is already full.')
    expect(invitationErrorMessage({ message: 'already_responded' }, 'decline')).toBe('This invitation is no longer open.')
  })

  it('never shows an unknown message as is', () => {
    expect(invitationErrorMessage({ message: 'not_authenticated' }, 'accept')).toBe(
      'Could not accept the invitation. Please try again.',
    )
  })

  it('points at the connection when the request never arrived', () => {
    expect(invitationErrorMessage(new Error('Network request failed'), 'decline')).toBe(
      'Check your connection and try again.',
    )
  })
})
