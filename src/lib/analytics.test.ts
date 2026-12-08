import { describe, expect, it } from 'vitest'
import { dropEmailLinkEvents } from './analytics'

describe('dropEmailLinkEvents', () => {
  it('drops events for the email link page, with or without a token', () => {
    expect(dropEmailLinkEvents({ type: 'pageview', url: 'https://www.thesensorium.online/auth/confirm?token_hash=abc&type=email' })).toBeNull()
    expect(dropEmailLinkEvents({ type: 'pageview', url: '/auth/confirm' })).toBeNull()
  })

  it('keeps every other event, including similar paths', () => {
    const view = { type: 'pageview' as const, url: 'https://www.thesensorium.online/auth/confirm-email' }
    expect(dropEmailLinkEvents(view)).toBe(view)
    const home = { type: 'pageview' as const, url: 'https://www.thesensorium.online/home' }
    expect(dropEmailLinkEvents(home)).toBe(home)
  })
})
