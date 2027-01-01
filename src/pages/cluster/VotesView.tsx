import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { useDocumentTitle } from '../../lib/use-document-title'
import { ArrowRight, Hourglass, Loader2, ThumbsDown, ThumbsUp } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useAuth } from '../../app/auth-context'
import { useClusterMembers } from '../../features/matching'
import { useCluster } from '../../features/introductions'
import {
  useClusterVotes,
  useVoteCounts,
  useReplacementRound,
  useStartReplaceVote,
  useStartNameVote,
  useVoteOn,
  parseVoteResult,
  type ReplacementRound,
  type Vote as VoteRow,
} from '../../features/votes'
import { Modal } from '../../components/Modal'
import { Avatar } from '../../components/Avatar'
import { CountdownTimer } from '../../components/CountdownTimer'
import { QueryErrorState } from '../../components/QueryErrorState'
import { rateLimitMessage } from '../../lib/error'

type MemberCard = { id: string; display_name: string; avatar_url: string | null }
type GovernableVoteType = Exclude<VoteRow['type'], 'select_candidate'>

const VOTE_TYPE_LABEL: Record<GovernableVoteType, string> = {
  replace_member: 'Replace member',
  change_name: 'Rename cluster',
}

export function VotesView() {
  useDocumentTitle('Governance')
  const { clusterId = '' } = useParams()
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  const votes = useClusterVotes(clusterId)
  const counts = useVoteCounts(clusterId)
  const round = useReplacementRound(clusterId)
  const members = useClusterMembers(clusterId)
  const cluster = useCluster(clusterId)
  const created = cluster.data?.origin === 'created'

  const startReplace = useStartReplaceVote(clusterId)
  const startName = useStartNameVote(clusterId)
  const voteOn = useVoteOn(clusterId)

  const [modal, setModal] = useState<'replace' | 'name' | null>(null)
  const [targetId, setTargetId] = useState<string | null>(null)
  const [nameSuggestion, setNameSuggestion] = useState('')
  const [pendingVoteId, setPendingVoteId] = useState<string | null>(null)
  const [voteError, setVoteError] = useState<string | null>(null)
  const [startError, setStartError] = useState<string | null>(null)

  const memberById = useMemo(
    () =>
      new Map(
        (members.data ?? []).map((m) => [
          m.id,
          { id: m.id, display_name: m.display_name, avatar_url: m.avatar_url } satisfies MemberCard,
        ]),
      ),
    [members.data],
  )

  const myChoiceByVote = useMemo(() => {
    const map = new Map<string, string>()
    for (const r of counts.data ?? []) {
      if (r.my_choice) map.set(r.vote_id, r.my_choice)
    }
    return map
  }, [counts.data])

  const quorum = Math.floor((members.data ?? []).length / 2) + 1
  const castCountByVote = useMemo(() => {
    const map = new Map<string, number>()
    for (const r of counts.data ?? []) map.set(r.vote_id, r.cast_count)
    return map
  }, [counts.data])

  async function castVote(voteId: string, choice: string) {
    setVoteError(null)
    setPendingVoteId(voteId)
    try {
      await voteOn.mutateAsync({ voteId, choice })
    } catch (err) {
      setVoteError(rateLimitMessage(err, 'Could not cast your vote'))
    } finally {
      setPendingVoteId(null)
    }
  }

  function showModal(next: 'replace' | 'name' | null) {
    setStartError(null)
    setModal(next)
  }

  async function confirmReplace() {
    if (!targetId) return
    setStartError(null)
    try {
      await startReplace.mutateAsync(targetId)
      setModal(null)
      setTargetId(null)
    } catch (err) {
      setStartError(rateLimitMessage(err, 'Could not start the vote'))
    }
  }

  async function confirmName() {
    const name = nameSuggestion.trim()
    if (!name) return
    setStartError(null)
    try {
      await startName.mutateAsync(name)
      setModal(null)
      setNameSuggestion('')
    } catch (err) {
      setStartError(rateLimitMessage(err, 'Could not start the vote'))
    }
  }

  if (votes.isLoading || counts.isLoading || members.isLoading) {
    return (
      <div className="flex items-center gap-2 text-sm text-on-surface-variant">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading votes…
      </div>
    )
  }

  if (votes.isError && !votes.data) {
    return (
      <QueryErrorState
        message="Couldn’t load votes. Check your connection and try again."
        onRetry={() => void votes.refetch()}
      />
    )
  }

  const openVotes = (votes.data ?? []).filter((v) => v.status === 'open' && v.type !== 'select_candidate')
  const closedVotes = (votes.data ?? []).filter((v) => v.status === 'closed' && v.type !== 'select_candidate')

  // A start that fails after its dialog was closed is reported on the page.
  const pageError = voteError ?? (modal === null ? startError : null)

  return (
    <section aria-label="Governance" className="space-y-5">
      {pageError && (
        <p role="alert" className="rounded-xl border border-error/30 bg-error/10 px-4 py-2.5 text-sm text-error">
          {pageError}
        </p>
      )}

      {/* Start a vote */}
      <div className="rounded-2xl border border-outline-variant/60 bg-surface p-5 shadow-soft">
        <h2 className="font-display text-lg font-semibold text-on-surface">Govern the cluster</h2>
        <p className="mt-0.5 text-sm text-on-surface-variant">
          Any member can start a community vote. Results are hidden until it closes.
        </p>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          {!created && (
            <button
              type="button"
              onClick={() => showModal('replace')}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-pill border border-outline-variant/60 px-5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container"
            >
              Replace a member <ArrowRight className="h-4 w-4" aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={() => showModal('name')}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-pill border border-outline-variant/60 px-5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container"
          >
            Suggest a cluster name <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>

      {/* Replacement round status */}
      {round.data && (
        <ReplacementBanner
          round={round.data}
          memberById={memberById}
        />
      )}

      {/* Active votes */}
      <div className="space-y-4">
        <h2 className="font-display text-lg font-semibold text-on-surface">Active votes</h2>
        {openVotes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container/40 p-8 text-center text-sm text-on-surface-variant">
            No open votes right now.
          </div>
        ) : (
          openVotes.map((vote) => (
            <ActiveVoteCard
              key={vote.id}
              vote={vote}
              myChoice={myChoiceByVote.get(vote.id) ?? null}
              memberById={memberById}
              pending={pendingVoteId === vote.id}
              onVote={castVote}
              castCount={castCountByVote.get(vote.id) ?? 0}
              quorum={quorum}
            />
          ))
        )}
      </div>

      {/* Past votes */}
      {closedVotes.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-on-surface">Past votes</h2>
          <ul className="space-y-3">
            {closedVotes.map((vote) => (
              <PastVoteCard
                key={vote.id}
                vote={vote}
                memberById={memberById}
                castCount={castCountByVote.get(vote.id) ?? 0}
              />
            ))}
          </ul>
        </div>
      )}

      {/* Modals */}
      <Modal open={modal === 'replace'} onClose={() => showModal(null)} title="Replace a member">
        <div className="space-y-3">
          <p className="text-sm text-on-surface-variant">
            Pick who you’d like to put up for a community vote. Passing starts a replacement search.
          </p>
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {(members.data ?? [])
              .filter((m) => m.id !== userId)
              .map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    onClick={() => setTargetId(m.id)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors',
                      targetId === m.id
                        ? 'border-primary bg-primary-container/20'
                        : 'border-outline-variant/60 hover:bg-surface-container',
                    )}
                  >
                    <Avatar name={m.display_name} src={m.avatar_url} thumbSrc={m.avatar_thumb_url ?? m.avatar_url} className="h-9 w-9" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-on-surface">
                        {m.display_name}
                      </span>
                      <span className="block truncate text-xs text-on-surface-variant">
                        {m.current_status || 'Cluster member'}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
          </ul>
          {startError && (
            <p role="alert" className="text-sm text-error">
              {startError}
            </p>
          )}
          <button
            type="button"
            disabled={!targetId || startReplace.isPending}
            onClick={() => void confirmReplace()}
            className="min-h-[48px] w-full rounded-pill bg-primary px-5 py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-50"
          >
            {startReplace.isPending ? 'Starting…' : 'Start replacement vote'}
          </button>
        </div>
      </Modal>

      <Modal open={modal === 'name'} onClose={() => showModal(null)} title="Suggest a cluster name">
        <div className="space-y-3">
          <p className="text-sm text-on-surface-variant">
            Propose a new name for this cluster. Passing renames it for everyone.
          </p>
          <input
            type="text"
            value={nameSuggestion}
            onChange={(e) => setNameSuggestion(e.target.value)}
            maxLength={60}
            placeholder="New cluster name"
            className="w-full rounded-xl border border-outline-variant/60 bg-surface-container/40 px-3.5 py-2.5 text-base leading-6 text-on-surface outline-none transition-colors placeholder:text-on-surface-variant/60 focus:border-primary sm:text-sm"
          />
          {startError && (
            <p role="alert" className="text-sm text-error">
              {startError}
            </p>
          )}
          <button
            type="button"
            disabled={!nameSuggestion.trim() || startName.isPending}
            onClick={() => void confirmName()}
            className="min-h-[48px] w-full rounded-pill bg-primary px-5 py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-50"
          >
            {startName.isPending ? 'Starting…' : 'Start name vote'}
          </button>
        </div>
      </Modal>
    </section>
  )
}

function ReplacementBanner({
  round,
  memberById,
}: {
  round: ReplacementRound
  memberById: Map<string, MemberCard>
}) {
  const invited =
    round.invited_user_id && memberById.get(round.invited_user_id)?.display_name

  return (
    <div className="rounded-2xl border border-primary/30 bg-primary-container/15 p-5 shadow-soft">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-on-primary">
          {round.status === 'selecting_candidates' ? (
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
          ) : (
            <Hourglass className="h-5 w-5" strokeWidth={1.5} aria-hidden />
          )}
        </span>
        <div className="min-w-0">
          {round.status === 'selecting_candidates' ? (
            <>
              <p className="font-display text-base font-semibold text-on-surface">
                Finding a new member
              </p>
              <p className="text-sm text-on-surface-variant">
                A member recently left. No one is waiting in line yet. We check hourly
                and will invite the next eligible person as soon as someone queues.
              </p>
            </>
          ) : round.status === 'inviting' ? (
            <>
              <p className="font-display text-base font-semibold text-on-surface">
                Invitation sent
              </p>
              <p className="text-sm text-on-surface-variant">
                {invited
                  ? `Waiting for ${invited} to respond.`
                  : 'Waiting for the selected candidate to respond.'}
              </p>
            </>
          ) : (
            <>
              <p className="font-display text-base font-semibold text-on-surface">
                Replacement in progress
              </p>
              <p className="text-sm text-on-surface-variant">Finding the next member.</p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function ActiveVoteCard({
  vote,
  myChoice,
  memberById,
  pending,
  onVote,
  castCount,
  quorum,
}: {
  vote: VoteRow
  myChoice: string | null
  memberById: Map<string, MemberCard>
  pending: boolean
  onVote: (voteId: string, choice: string) => void
  castCount: number
  quorum: number
}) {
  const target = vote.target_member_id ? memberById.get(vote.target_member_id) : null

  return (
    <article className="rounded-2xl border border-outline-variant/60 bg-surface p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">
            {VOTE_TYPE_LABEL[vote.type as GovernableVoteType]}
          </p>
          <h3 className="mt-0.5 font-display text-base font-semibold text-on-surface">
            {vote.type === 'replace_member' ? (
              <>Replace {target ? target.display_name : 'a member'}</>
            ) : (
              <>Rename cluster to “{vote.name_suggestion}”</>
            )}
          </h3>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-pill bg-surface-container px-3 py-1 text-xs font-semibold text-on-surface-variant">
          <Hourglass className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
          Ends in <CountdownTimer deadline={vote.closes_at} />
        </span>
      </div>

      <div className="mt-4">
        <p className="text-xs font-medium text-on-surface-variant">
          {`${castCount} of ${quorum} votes cast.`}
        </p>
        {myChoice ? (
          <p className="mt-3 text-sm font-semibold text-on-surface">
            You voted: <span className="capitalize text-primary">{myChoice}</span>
          </p>
        ) : (
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => onVote(vote.id, 'yes')}
              className="min-h-[44px] flex-1 rounded-pill border border-outline-variant/60 px-5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60"
            >
              Yes
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => onVote(vote.id, 'no')}
              className="min-h-[44px] flex-1 rounded-pill border border-outline-variant/60 px-5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60"
            >
              No
            </button>
          </div>
        )}
      </div>
    </article>
  )
}

function PastVoteCard({
  vote,
  memberById,
  castCount,
}: {
  vote: VoteRow
  memberById: Map<string, MemberCard>
  castCount: number
}) {
  const result = parseVoteResult(vote.result)
  const passed = result?.outcome === 'passed'
  const target = vote.target_member_id ? memberById.get(vote.target_member_id) : null

  return (
    <li className="rounded-2xl border border-outline-variant/60 bg-surface p-5 shadow-soft">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            {VOTE_TYPE_LABEL[vote.type as GovernableVoteType]}
          </p>
          <h3 className="mt-0.5 font-display text-base font-semibold text-on-surface">
            {vote.type === 'replace_member' ? (
              <>Replace {target ? target.display_name : 'a member'}</>
            ) : (
              <>Rename cluster to “{vote.name_suggestion}”</>
            )}
          </h3>
        </div>
        <span
          className={cn(
            'shrink-0 text-xs font-semibold',
            passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-error',
          )}
        >
          {passed ? 'Passed' : 'Failed'}
        </span>
      </div>

      <p className="mt-3 text-sm text-on-surface-variant">
        {vote.type === 'replace_member' && passed && 'A replacement round has started.'}
        {vote.type === 'replace_member' && !passed && 'The member stays.'}
        {vote.type === 'change_name' && passed &&
          `Cluster renamed to “${result?.name ?? vote.name_suggestion}”.`}
        {vote.type === 'change_name' && !passed && 'The cluster keeps its name.'}
      </p>

      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium">
        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
          <ThumbsUp className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          {result?.yes ?? 0} yes
        </span>
        <span className="inline-flex items-center gap-1 text-error">
          <ThumbsDown className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
          {result?.no ?? 0} no
        </span>
        <span className="text-on-surface-variant">
          {result?.cast ?? castCount}/{result?.quorum ?? '-'} cast
        </span>
      </p>
    </li>
  )
}
