import type { Vote, VoteResult } from '../features/votes'

export type PastVoteStatus = 'Passed' | 'Failed' | 'Closed'

export type PastVoteSummary = {
  title: string
  status: PastVoteStatus
  outcome: string
  yes: number
  no: number
  cast: number
  tally: string
}

const OUTCOME_TEXT: Record<'replace_member' | 'change_name', Record<PastVoteStatus, string>> = {
  replace_member: { Passed: 'Replacement started', Failed: 'Member stays', Closed: 'No result recorded' },
  change_name: { Passed: 'Cluster renamed', Failed: 'Name kept', Closed: 'No result recorded' },
}

/** Display model for a closed governance vote. The close time is not stored
 * (votes can close early on quorum, before `closes_at`), so rows date a vote
 * by when it started. */
export function pastVoteSummary(
  vote: Pick<Vote, 'type' | 'name_suggestion'>,
  result: VoteResult | null,
  opts: { castCount: number; targetName: string | null },
): PastVoteSummary {
  const status: PastVoteStatus =
    result?.outcome === 'passed' ? 'Passed' : result?.outcome === 'failed' ? 'Failed' : 'Closed'
  const title =
    vote.type === 'replace_member'
      ? `Replace ${opts.targetName ?? 'a member'}`
      : `“${result?.name ?? vote.name_suggestion ?? 'a new name'}”`
  const outcome = vote.type === 'select_candidate' ? 'Closed' : OUTCOME_TEXT[vote.type][status]
  const yes = result?.yes ?? 0
  const no = result?.no ?? 0
  const cast = result && result.cast > 0 ? result.cast : opts.castCount
  const tally = result && result.quorum > 0 ? `${cast} votes, ${result.quorum} needed` : `${cast} votes`
  return { title, status, outcome, yes, no, cast, tally }
}

export function replyCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'reply' : 'replies'}`
}
