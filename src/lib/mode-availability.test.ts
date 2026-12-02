import { describe, expect, it } from 'vitest'
import { AVAILABLE_MATCHING_MODES, HIDDEN_MODES, isModeAvailable } from './mode-availability'
import { MATCHING_MODES } from './modes'

describe('mode availability', () => {
  it('hides local radius', () => {
    expect(isModeAvailable('local')).toBe(false)
    expect(AVAILABLE_MATCHING_MODES.map((m) => m.value)).not.toContain('local')
  })

  it('keeps every other mode available in the original order', () => {
    expect(AVAILABLE_MATCHING_MODES.map((m) => m.value)).toEqual(
      MATCHING_MODES.map((m) => m.value).filter((v) => !HIDDEN_MODES.includes(v)),
    )
    expect(isModeAvailable('open_mix')).toBe(true)
  })
})
