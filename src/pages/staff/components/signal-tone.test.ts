import { describe, expect, it } from 'vitest'
import { TONE_TEXT, type SignalTone } from './signal-tone'

describe('TONE_TEXT', () => {
  it('maps each signal tone to its design token class', () => {
    expect(TONE_TEXT).toEqual({
      neutral: 'text-on-surface-variant',
      caution: 'text-tertiary',
      alert: 'text-error',
    })
  })

  it('covers exactly the three known tones', () => {
    const tones: SignalTone[] = ['neutral', 'caution', 'alert']
    expect(Object.keys(TONE_TEXT).sort()).toEqual([...tones].sort())
  })
})
