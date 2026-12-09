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

describe('dropEmailLinkEvents extra coverage', () => {
  it('keeps a trailing-slash sibling path', () => {
    const view = { type: 'pageview' as const, url: '/auth/confirm/' }
    expect(dropEmailLinkEvents(view)).toBe(view)
  })

  it('drops the confirm path with a hash fragment', () => {
    expect(dropEmailLinkEvents({ type: 'pageview', url: '/auth/confirm#token' })).toBeNull()
  })

  it('keeps an empty url (resolves to the origin root)', () => {
    const view = { type: 'pageview' as const, url: '' }
    expect(dropEmailLinkEvents(view)).toBe(view)
  })

  it('returns the event when the url cannot be parsed', () => {
    const view = { type: 'pageview' as const, url: 'http://[' }
    expect(dropEmailLinkEvents(view)).toBe(view)
  })
})
