import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  extForVoiceMime,
  formatVoiceDuration,
  isAllowedVoiceMime,
  isValidVoiceDuration,
  normalizeVoiceMime,
  probeWebRecordingMime,
  voiceNoteLabel,
  VOICE_ALLOWED_MIMES,
  VOICE_MAX_BYTES,
  VOICE_MAX_SEC,
  VOICE_MIN_SEC,
  VOICE_WAVEFORM_BARS,
} from './audio-format'

describe('audio-format', () => {
  it('formats durations as M:SS', () => {
    expect(formatVoiceDuration(0)).toBe('0:00')
    expect(formatVoiceDuration(7)).toBe('0:07')
    expect(formatVoiceDuration(42)).toBe('0:42')
    expect(formatVoiceDuration(120)).toBe('2:00')
    expect(formatVoiceDuration(null)).toBe('0:00')
  })

  it('labels voice replies with duration', () => {
    expect(voiceNoteLabel(42)).toBe('Voice note (0:42)')
    expect(voiceNoteLabel(120)).toBe('Voice note (2:00)')
  })

  it('validates the 1s to 120s range', () => {
    expect(isValidVoiceDuration(0)).toBe(false)
    expect(isValidVoiceDuration(1)).toBe(true)
    expect(isValidVoiceDuration(120)).toBe(true)
    expect(isValidVoiceDuration(121)).toBe(false)
    expect(isValidVoiceDuration(null)).toBe(false)
  })

  it('normalizes MIME variants and checks the allowlist', () => {
    expect(normalizeVoiceMime('audio/mp4;codecs=mp4a.40.2')).toBe('audio/mp4')
    expect(normalizeVoiceMime('audio/x-m4a')).toBe('audio/m4a')
    expect(isAllowedVoiceMime('audio/m4a')).toBe(true)
    expect(isAllowedVoiceMime('audio/wav')).toBe(false)
  })

  it('maps MIME to file extension', () => {
    expect(extForVoiceMime('audio/m4a')).toBe('m4a')
    expect(extForVoiceMime('audio/mp4')).toBe('m4a')
    expect(extForVoiceMime('audio/webm;codecs=opus')).toBe('webm')
    expect(extForVoiceMime('audio/ogg')).toBe('ogg')
  })
})

describe('audio-format constants', () => {
  it('exposes the recording limits used by the UI', () => {
    expect(VOICE_MAX_SEC).toBe(120)
    expect(VOICE_MIN_SEC).toBe(1)
    expect(VOICE_MAX_BYTES).toBe(5 * 1024 * 1024)
    expect(VOICE_WAVEFORM_BARS).toBe(56)
    expect(VOICE_ALLOWED_MIMES.has('audio/aac')).toBe(true)
    expect(VOICE_ALLOWED_MIMES.has('audio/wav')).toBe(false)
  })
})

describe('normalizeVoiceMime edge cases', () => {
  it('normalizes legacy x- variants and casing', () => {
    expect(normalizeVoiceMime('audio/x-mp4')).toBe('audio/mp4')
    expect(normalizeVoiceMime('AUDIO/X-M4A')).toBe('audio/m4a')
    expect(normalizeVoiceMime('  audio/mpeg ; codecs=mp3 ')).toBe('audio/mpeg')
  })

  it('returns an empty base for an empty string', () => {
    expect(normalizeVoiceMime('')).toBe('')
    expect(normalizeVoiceMime(';;;')).toBe('')
  })

  it('accepts allowlisted variants and rejects unknown ones', () => {
    expect(isAllowedVoiceMime('audio/x-m4a')).toBe(true)
    expect(isAllowedVoiceMime('audio/aac')).toBe(true)
    expect(isAllowedVoiceMime('audio/ogg;codecs=opus')).toBe(true)
    expect(isAllowedVoiceMime('')).toBe(false)
    expect(isAllowedVoiceMime('video/mp4')).toBe(false)
  })
})

describe('extForVoiceMime edge cases', () => {
  it('maps aac and mpeg and falls back to m4a', () => {
    expect(extForVoiceMime('audio/aac')).toBe('m4a')
    expect(extForVoiceMime('audio/mpeg')).toBe('mp3')
    expect(extForVoiceMime('audio/x-m4a')).toBe('m4a')
    expect(extForVoiceMime('audio/unknown')).toBe('m4a')
    expect(extForVoiceMime('')).toBe('m4a')
  })
})

describe('formatVoiceDuration edge cases', () => {
  it('clamps negatives and rounds fractional seconds', () => {
    expect(formatVoiceDuration(-5)).toBe('0:00')
    expect(formatVoiceDuration(undefined)).toBe('0:00')
    expect(formatVoiceDuration(42.4)).toBe('0:42')
    expect(formatVoiceDuration(42.6)).toBe('0:43')
    expect(formatVoiceDuration(3599)).toBe('59:59')
  })

  it('labels missing durations as 0:00', () => {
    expect(voiceNoteLabel(null)).toBe('Voice note (0:00)')
    expect(voiceNoteLabel(undefined)).toBe('Voice note (0:00)')
  })
})

describe('isValidVoiceDuration edge cases', () => {
  it('rejects non-numeric and non-finite values', () => {
    expect(isValidVoiceDuration(undefined)).toBe(false)
    expect(isValidVoiceDuration(Number.NaN)).toBe(false)
    expect(isValidVoiceDuration(Number.POSITIVE_INFINITY)).toBe(false)
  })

  it('rounds before comparing to the bounds', () => {
    expect(isValidVoiceDuration(0.6)).toBe(true)
    expect(isValidVoiceDuration(120.4)).toBe(true)
    expect(isValidVoiceDuration(120.6)).toBe(false)
    expect(isValidVoiceDuration(0.4)).toBe(false)
  })
})

describe('probeWebRecordingMime', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('returns empty when MediaRecorder is unavailable', () => {
    vi.stubGlobal('MediaRecorder', undefined)
    expect(probeWebRecordingMime()).toBe('')
  })

  it('returns empty when isTypeSupported is not a function', () => {
    vi.stubGlobal('MediaRecorder', { isTypeSupported: 'nope' })
    expect(probeWebRecordingMime()).toBe('')
  })

  it('returns the first supported candidate', () => {
    const isTypeSupported = vi.fn((type: string) => type === 'audio/mp4')
    vi.stubGlobal('MediaRecorder', { isTypeSupported })
    expect(probeWebRecordingMime()).toBe('audio/mp4')
    expect(isTypeSupported).toHaveBeenCalledWith('audio/mp4;codecs=mp4a.40.2')
  })

  it('skips candidates whose probe throws and keeps searching', () => {
    const isTypeSupported = vi.fn((type: string) => {
      if (type === 'audio/mp4;codecs=mp4a.40.2') throw new Error('bad probe')
      return type === 'audio/webm;codecs=opus'
    })
    vi.stubGlobal('MediaRecorder', { isTypeSupported })
    expect(probeWebRecordingMime()).toBe('audio/webm;codecs=opus')
  })

  it('returns empty when nothing is supported', () => {
    vi.stubGlobal('MediaRecorder', { isTypeSupported: () => false })
    expect(probeWebRecordingMime()).toBe('')
  })
})
