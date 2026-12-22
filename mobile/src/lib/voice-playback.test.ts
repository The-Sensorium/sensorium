import { describe, expect, it } from 'vitest'
import { isPlaybackFinished } from './voice-playback'

const at = (currentTime: number, duration: number, playbackState = 'readyToPlay') => ({
  currentTime,
  duration,
  playbackState,
})

describe('isPlaybackFinished', () => {
  it('detects the end when the stored duration was rounded up', () => {
    expect(isPlaybackFinished(at(2.6, 2.6), 3)).toBe(true)
  })

  it('does not treat a paused note as finished when the stored duration was rounded down', () => {
    expect(isPlaybackFinished(at(2.9, 3.4), 3)).toBe(false)
  })

  it('trusts the Android ended state over the reported times', () => {
    expect(isPlaybackFinished(at(2.1, 2.6, 'ended'), 3)).toBe(true)
  })

  it('falls back to the stored duration when the real one is unknown', () => {
    expect(isPlaybackFinished(at(2.8, 0), 3)).toBe(true)
    expect(isPlaybackFinished(at(1, 0), 3)).toBe(false)
  })

  it('is not finished before anything has loaded', () => {
    expect(isPlaybackFinished(at(0, 0, 'idle'), 0)).toBe(false)
  })
})
