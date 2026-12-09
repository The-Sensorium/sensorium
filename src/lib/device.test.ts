import { afterEach, describe, expect, it, vi } from 'vitest'
import { isMobileDevice } from './device'

describe('isMobileDevice', () => {
  it('detects phone user agents', () => {
    expect(
      isMobileDevice(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15',
      ),
    ).toBe(true)
    expect(
      isMobileDevice(
        'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36',
      ),
    ).toBe(true)
  })

  it('treats desktop user agents as non-mobile', () => {
    expect(
      isMobileDevice(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
      ),
    ).toBe(false)
    expect(isMobileDevice('')).toBe(false)
  })
})

describe('isMobileDevice extra coverage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('detects tablets and legacy mobile browsers', () => {
    expect(isMobileDevice('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)')).toBe(true)
    expect(isMobileDevice('Opera/9.80 (J2ME/MIDP) Opera Mini/5.0')).toBe(true)
    expect(isMobileDevice('BlackBerry9700/5.0.0.351 Profile/MIDP-2.1')).toBe(true)
    expect(isMobileDevice('Mozilla/5.0 (webOS/1.4; U; en-US)')).toBe(true)
  })

  it('uses navigator.userAgent when no argument is passed', () => {
    vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)' })
    expect(isMobileDevice()).toBe(true)
  })

  it('treats a missing navigator as non-mobile', () => {
    vi.stubGlobal('navigator', undefined)
    expect(isMobileDevice()).toBe(false)
  })
})
