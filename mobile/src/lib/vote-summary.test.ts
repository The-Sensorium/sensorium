import { describe, expect, it } from 'vitest'
import type { VoteResult } from '../features/votes'
import { pastVoteSummary, replyCountLabel } from './vote-summary'

const result = (r: Partial<VoteResult>): VoteResult => ({ outcome: 'unknown', yes: 0, no: 0, cast: 0, quorum: 0, ...r })

describe('pastVoteSummary', () => {
  it('describes a passed rename with the applied name', () => {
    const s = pastVoteSummary(
      { type: 'change_name', name_suggestion: 'Old idea' },
      result({ outcome: 'passed', name: 'Night Owls', yes: 4, no: 1, cast: 5, quorum: 4 }),
      { castCount: 0, targetName: null },
    )
    expect(s).toMatchObject({ title: '“Night Owls”', status: 'Passed', outcome: 'Cluster renamed', yes: 4, no: 1, tally: '5 votes, 4 needed' })
  })

  it('describes a failed replacement', () => {
    const s = pastVoteSummary(
      { type: 'replace_member', name_suggestion: null },
      result({ outcome: 'failed', yes: 2, no: 4, cast: 6, quorum: 5 }),
      { castCount: 0, targetName: 'Noah Park' },
    )
    expect(s).toMatchObject({ title: 'Replace Noah Park', status: 'Failed', outcome: 'Member stays' })
  })

  it('does not call a vote without a recorded outcome failed', () => {
    const s = pastVoteSummary({ type: 'change_name', name_suggestion: 'X' }, null, { castCount: 3, targetName: null })
    expect(s).toMatchObject({ status: 'Closed', outcome: 'No result recorded', cast: 3, tally: '3 votes' })
  })

  it('omits the quorum when the result has none', () => {
    const s = pastVoteSummary(
      { type: 'change_name', name_suggestion: 'X' },
      result({ outcome: 'failed', cast: 6 }),
      { castCount: 0, targetName: null },
    )
    expect(s.tally).toBe('6 votes')
  })

  it('falls back when names are missing', () => {
    expect(pastVoteSummary({ type: 'change_name', name_suggestion: null }, null, { castCount: 0, targetName: null }).title).toBe('“a new name”')
    expect(pastVoteSummary({ type: 'replace_member', name_suggestion: null }, null, { castCount: 0, targetName: null }).title).toBe('Replace a member')
  })
})

describe('replyCountLabel', () => {
  it('pluralizes', () => {
    expect(replyCountLabel(0)).toBe('0 replies')
    expect(replyCountLabel(1)).toBe('1 reply')
    expect(replyCountLabel(2)).toBe('2 replies')
  })
})
