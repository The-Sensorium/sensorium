import { describe, expect, it } from 'vitest'
import { mentionsUser } from './mention-highlight'

const members = [
  { id: 'rio', display_name: 'Rio Mendez' },
  { id: 'diya', display_name: 'Diya Sharma' },
]

describe('mentionsUser', () => {
  it('is true when the viewer is mentioned by name', () => {
    expect(mentionsUser('Hi @Rio Mendez', members, 'rio')).toBe(true)
  })

  it('is false when only someone else is mentioned', () => {
    expect(mentionsUser('Hi @Diya Sharma', members, 'rio')).toBe(false)
  })

  it('does not count @everyone', () => {
    expect(mentionsUser('Hi @everyone', members, 'rio')).toBe(false)
  })

  it('is false without content or a signed-in viewer', () => {
    expect(mentionsUser(null, members, 'rio')).toBe(false)
    expect(mentionsUser('Hi @Rio Mendez', members, null)).toBe(false)
  })
})
