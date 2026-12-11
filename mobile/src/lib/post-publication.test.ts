import { describe, expect, it } from 'vitest'
import {
  publicationErrorMessage,
  publicationHeadline,
  publicationSnippet,
  publicationState,
  type PublishPostInput,
} from './post-publication'
import { UserFacingError } from './user-facing-error'

const input: PublishPostInput = {
  draftId: 'd1',
  clusterId: 'c1',
  title: null,
  content: null,
  image: null,
  gifUrl: null,
}

describe('publicationState', () => {
  it('tells a paused send apart from one in flight', () => {
    expect(publicationState('pending', false)).toBe('sending')
    expect(publicationState('pending', true)).toBe('offline')
  })

  it('maps settled mutations', () => {
    expect(publicationState('success', false)).toBe('sent')
    expect(publicationState('error', false)).toBe('failed')
  })
})

describe('publicationHeadline', () => {
  it('names the cluster when it is known', () => {
    expect(publicationHeadline('sending', 'Aurora')).toBe('Posting to Aurora…')
    expect(publicationHeadline('sent', 'Aurora')).toBe('Posted to Aurora')
    expect(publicationHeadline('failed')).toBe('Couldn’t post')
  })
})

describe('publicationErrorMessage', () => {
  it('explains known failures in plain words', () => {
    expect(publicationErrorMessage(new Error('Network request failed'))).toBe('Check your connection and try again.')
    expect(publicationErrorMessage({ message: 'posts_locked' })).toMatch(/isn’t open/)
    expect(publicationErrorMessage({ message: 'rate_limited' })).toMatch(/too quickly/)
  })

  it('hides server and system messages', () => {
    expect(publicationErrorMessage({ message: 'not_authenticated' })).toMatch(/^Something went wrong/)
    expect(publicationErrorMessage(new Error('new row violates row-level security policy'))).toMatch(
      /^Something went wrong/,
    )
  })

  it('keeps messages written for people', () => {
    expect(publicationErrorMessage(new UserFacingError('That image is too large.'))).toBe('That image is too large.')
  })
})

describe('publicationSnippet', () => {
  it('prefers the title, then the text, then the media kind', () => {
    expect(publicationSnippet({ ...input, title: 'Title', content: 'Text' })).toBe('Title')
    expect(publicationSnippet({ ...input, content: 'Text' })).toBe('Text')
    expect(
      publicationSnippet({ ...input, image: { uri: 'file://a', mime: 'image/jpeg', width: 1, height: 1, name: 'a' } }),
    ).toBe('Photo')
    expect(publicationSnippet({ ...input, gifUrl: 'https://example.test/a.gif' })).toBe('GIF')
  })
})
