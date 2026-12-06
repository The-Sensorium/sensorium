import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'

const OLD_ENV = process.env.EXPO_PUBLIC_WEB_URL

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  if (OLD_ENV === undefined) delete process.env.EXPO_PUBLIC_WEB_URL
  else process.env.EXPO_PUBLIC_WEB_URL = OLD_ENV
  vi.resetModules()
})

async function challengeUrl(): Promise<string | null> {
  const { captchaChallengeUrl } = await import('./captcha')
  return captchaChallengeUrl()
}

async function helpers() {
  return import('./captcha')
}

describe('captchaChallengeUrl', () => {
  it('returns null when the web URL is unset', async () => {
    delete process.env.EXPO_PUBLIC_WEB_URL
    expect(await challengeUrl()).toBeNull()
  })

  it('returns null for a whitespace-only value', async () => {
    process.env.EXPO_PUBLIC_WEB_URL = '   '
    expect(await challengeUrl()).toBeNull()
  })

  it('appends the challenge path and trims slashes', async () => {
    process.env.EXPO_PUBLIC_WEB_URL = 'https://preview.thesensorium.online///  '
    expect(await challengeUrl()).toBe('https://preview.thesensorium.online/auth/mobile-challenge')
  })

  it('rejects non-URL values', async () => {
    process.env.EXPO_PUBLIC_WEB_URL = 'not a url'
    expect(await challengeUrl()).toBeNull()
  })

  it('rejects non-http schemes', async () => {
    process.env.EXPO_PUBLIC_WEB_URL = 'ftp://example.com'
    expect(await challengeUrl()).toBeNull()
  })

  it('normalizes to the origin before appending the path', async () => {
    process.env.EXPO_PUBLIC_WEB_URL = 'https://example.com/some/path'
    expect(await challengeUrl()).toBe('https://example.com/auth/mobile-challenge')
  })
})

describe('parseChallengeToken', () => {
  it('extracts the token from a valid message', async () => {
    const { parseChallengeToken } = await helpers()
    expect(
      parseChallengeToken(JSON.stringify({ type: 'turnstile-token', token: 'abc' })),
    ).toBe('abc')
  })

  it('rejects non-JSON, wrong types, and empty tokens', async () => {
    const { parseChallengeToken } = await helpers()
    expect(parseChallengeToken('not json')).toBeNull()
    expect(parseChallengeToken(JSON.stringify({ type: 'other', token: 'abc' }))).toBeNull()
    expect(parseChallengeToken(JSON.stringify({ type: 'turnstile-token', token: '' }))).toBeNull()
    expect(parseChallengeToken(JSON.stringify({ type: 'turnstile-token' }))).toBeNull()
  })
})

describe('isAllowedChallengeNavigation', () => {
  it('compares origins exactly', async () => {
    const { isAllowedChallengeNavigation } = await helpers()
    const origin = 'https://preview.thesensorium.online'
    expect(
      isAllowedChallengeNavigation(`${origin}/auth/mobile-challenge`, origin),
    ).toBe(true)
    expect(isAllowedChallengeNavigation(`${origin}.evil.com/x`, origin)).toBe(false)
    expect(isAllowedChallengeNavigation('not a url', origin)).toBe(false)
  })
})

describe('isSafeExternalUrl', () => {
  it('allows only https links out of the challenge page', async () => {
    const { isSafeExternalUrl } = await helpers()
    expect(isSafeExternalUrl('https://www.cloudflare.com/privacypolicy/')).toBe(true)
    expect(isSafeExternalUrl('http://example.com')).toBe(false)
    expect(isSafeExternalUrl('intent://scan/#Intent;scheme=zxing;end')).toBe(false)
    expect(isSafeExternalUrl('sensorium://settings')).toBe(false)
    expect(isSafeExternalUrl('tel:123')).toBe(false)
    expect(isSafeExternalUrl('not a url')).toBe(false)
  })
})

describe('challengeLoadDecision', () => {
  const origin = 'https://www.thesensorium.online'
  const turnstile = 'https://challenges.cloudflare.com/cdn-cgi/challenge-platform/h/b/turnstile/if/ov2/av0/rcv/abc'

  it('loads the Turnstile iframe that iOS reports as a non-top-frame request', async () => {
    const { challengeLoadDecision } = await helpers()
    expect(challengeLoadDecision({ url: turnstile, isTopFrame: false }, origin)).toBe('load')
    expect(challengeLoadDecision({ url: 'about:srcdoc', isTopFrame: false }, origin)).toBe('load')
  })

  it('never lets an about: page replace the challenge page', async () => {
    const { challengeLoadDecision } = await helpers()
    expect(challengeLoadDecision({ url: 'about:blank', isTopFrame: true }, origin)).toBe('block')
  })

  it('sends every request past the WebView whitelist to the decision', async () => {
    const { CHALLENGE_ORIGIN_WHITELIST } = await helpers()
    expect(CHALLENGE_ORIGIN_WHITELIST).toEqual(['*'])
  })

  it('loads only web and about: frames', async () => {
    const { challengeLoadDecision } = await helpers()
    expect(challengeLoadDecision({ url: 'sensorium://settings', isTopFrame: false }, origin)).toBe('block')
    expect(challengeLoadDecision({ url: 'intent://scan/#Intent;scheme=zxing;end', isTopFrame: false }, origin)).toBe('block')
    expect(challengeLoadDecision({ url: 'tel:123', isTopFrame: false }, origin)).toBe('block')
    expect(challengeLoadDecision({ url: 'not a url', isTopFrame: false }, origin)).toBe('block')
  })

  it('keeps top-level navigation pinned to the challenge origin', async () => {
    const { challengeLoadDecision } = await helpers()
    expect(challengeLoadDecision({ url: `${origin}/auth/mobile-challenge`, isTopFrame: true }, origin)).toBe('load')
    expect(challengeLoadDecision({ url: turnstile, isTopFrame: true }, origin)).toBe('open-external')
    expect(challengeLoadDecision({ url: 'https://www.cloudflare.com/privacypolicy/' }, origin)).toBe('open-external')
    expect(challengeLoadDecision({ url: 'sensorium://settings', isTopFrame: true }, origin)).toBe('block')
    expect(challengeLoadDecision({ url: 'intent://scan/#Intent;scheme=zxing;end', isTopFrame: true }, origin)).toBe('block')
  })

  it('blocks everything without a valid challenge origin', async () => {
    const { challengeLoadDecision } = await helpers()
    expect(challengeLoadDecision({ url: turnstile, isTopFrame: false }, null)).toBe('block')
    expect(challengeLoadDecision({ url: `${origin}/auth/mobile-challenge`, isTopFrame: true }, null)).toBe('block')
  })
})
