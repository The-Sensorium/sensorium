import { describe, expect, it } from 'vitest'
import type { SlotMemberPreview } from './meetup'
import { formatSlotTime, localSlotPeriod, phoneZoneNote, previewSlot, slotVoteStatus, summarizeSlot } from './slot-summary'

const member = (id: string, period: SlotMemberPreview['period'], name: string | null = `${id} Surname`): SlotMemberPreview => ({
  id,
  display_name: name,
  avatar_url: null,
  timezone: 'UTC',
  time: null,
  day: null,
  period,
})

describe('summarizeSlot', () => {
  it('says when a time suits everyone', () => {
    expect(summarizeSlot([member('Ana', 'day'), member('Bo', 'day')], null)).toEqual({ title: 'Works for everyone', note: null })
  })

  it('names up to two members and counts more', () => {
    const day = [member('Ana', 'day')]
    expect(summarizeSlot([...day, member('Yuna', 'late')], null)).toEqual({ title: 'Works for 1 of 2', note: 'Late for Yuna' })
    expect(summarizeSlot([...day, member('Arjun', 'late'), member('Yuna', 'late')], null).note).toBe('Late for Arjun and Yuna')
    expect(summarizeSlot([...day, member('a', 'early'), member('b', 'early'), member('c', 'early')], null).note).toBe('Early for 3 members')
  })

  it('combines reasons and calls the proposer you', () => {
    const previews = [member('me', 'early'), member('Yuna', 'late'), member('Sam', null), member('x', 'late', null)]
    expect(summarizeSlot(previews, 'me')).toEqual({
      title: 'Works for 0 of 4',
      note: 'Late for Yuna and a member, early for you, no timezone for Sam',
    })
  })
})

describe('previewSlot', () => {
  it('counts the middle of the night as late and only the morning as early', () => {
    const at = (hour: string) =>
      previewSlot([{ id: 'a', display_name: 'Ana', avatar_url: null, timezone: 'UTC' }], `2026-10-03T${hour}:00.000Z`)[0]?.period
    expect(at('00:09')).toBe('late')
    expect(at('04:59')).toBe('late')
    expect(at('05:00')).toBe('early')
    expect(at('06:00')).toBe('day')
    expect(at('19:59')).toBe('day')
    expect(at('20:00')).toBe('late')
  })
})

describe('slotVoteStatus', () => {
  const status = (over: Partial<Parameters<typeof slotVoteStatus>[0]> = {}) =>
    slotVoteStatus({ votes: 0, quorum: 3, mine: false, picked: null, checked: false, ...over })

  it('counts down to the vote that sets the time', () => {
    expect(status()).toBe('No votes yet')
    expect(status({ votes: 1 })).toBe('2 more votes set it')
    expect(status({ votes: 2 })).toBe('1 more vote sets it')
    expect(status({ votes: 3 })).toBe('3 votes')
  })

  it('warns when the viewer is about to set the time', () => {
    expect(status({ votes: 2, picked: 'a', checked: true })).toBe('Your vote sets it')
    expect(status({ votes: 2, mine: true, checked: true })).toBe('1 more vote sets it')
    expect(status({ votes: 2, mine: true, picked: 'b' })).toBe('Your vote now')
  })
})

describe('localSlotPeriod', () => {
  it('judges a start on the viewer clock', () => {
    expect(localSlotPeriod(new Date(2026, 9, 3, 19).toISOString())).toBe('day')
    expect(localSlotPeriod(new Date(2026, 9, 3, 1, 30).toISOString())).toBe('late')
    expect(localSlotPeriod(new Date(2026, 9, 3, 5, 30).toISOString())).toBe('early')
  })
})

describe('phoneZoneNote', () => {
  const starts = ['2026-12-31T13:30:00.000Z']

  it('names the phone timezone when the profile clock differs', () => {
    expect(phoneZoneNote(starts, 'Europe/Lisbon', 'Asia/Kolkata')).toBe('Times are in your phone’s timezone, Asia/Kolkata.')
  })

  it('stays quiet when both clocks agree, whatever the zone is called', () => {
    expect(phoneZoneNote(starts, 'Asia/Calcutta', 'Asia/Kolkata')).toBeNull()
    expect(phoneZoneNote(starts, 'Europe/London', 'Europe/Lisbon')).toBeNull()
  })

  it('stays quiet without a usable profile timezone', () => {
    expect(phoneZoneNote(starts, null, 'Asia/Kolkata')).toBeNull()
    expect(phoneZoneNote(starts, 'Not/AZone', 'Asia/Kolkata')).toBeNull()
  })
})

describe('formatSlotTime', () => {
  it('uses the same clock format as the time picker label', () => {
    const local = new Date(2026, 9, 3, 13, 30)
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    expect(formatSlotTime(local.toISOString(), zone)).toBe(local.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }))
  })
})
