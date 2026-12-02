import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { AlertTriangle, ArrowRight, Loader2, MailOpen, Moon, PartyPopper, Sparkles, Sun } from 'lucide-react'
import { useDocumentTitle } from '../lib/use-document-title'
import { useProfile } from '../lib/use-profile'
import { useAuth } from '../app/auth-context'
import {
  useMyClusters,
  useClusterMembers,
  useLatestClusterFormed,
  type MyCluster,
} from '../features/matching'
import { useCluster } from '../features/introductions'
import {
  useMyPendingInvitations,
  useAcceptInvitation,
  useDeclineInvitation,
} from '../features/votes'
import {
  useRecentClusterPosts,
  usePostLikes,
  usePostCounts,
  useTogglePostLike,
  type Post,
} from '../features/posts'
import { MemberClusterCard } from '../components/ClusterCard'
import { Modal } from '../components/Modal'
import { useUnreadChatCounts } from '../features/notifications'
import { MutedHideBar, MutedPlaceholder } from '../components/MutedPlaceholder'
import { PostCard } from '../components/PostCard'
import { isMutedAuthor, mutedIds, toggleRevealedId, useMyMutes } from '../features/moderation'
import { toErrorMessage } from '../lib/error'
import type { MatchingMode } from '../lib/modes'
import { isModeAvailable } from '../lib/mode-availability'

const ALL_GET_STARTED_STEPS: { to: string; title: string; desc: string; mode?: MatchingMode }[] = [
  {
    to: '/settings/profile',
    title: 'Set up your profile',
    desc: 'Add a photo, bio and status so your cluster knows who you are.',
  },
  {
    to: '/discovery/local',
    title: 'Set your local area',
    desc: 'Pick a radius and you’ll be matched with people nearby.',
    mode: 'local',
  },
  {
    to: '/clusters',
    title: 'Join a queue',
    desc: 'Choose a matching mode. Clusters form when 8 people match.',
  },
]

const GET_STARTED_STEPS = ALL_GET_STARTED_STEPS.filter((s) => !s.mode || isModeAvailable(s.mode))

function daypart(): { label: string; Icon: typeof Sun } {
  const hour = new Date().getHours()
  if (hour >= 5 && hour < 12) return { label: 'Good morning', Icon: Sun }
  if (hour >= 12 && hour < 17) return { label: 'Good afternoon', Icon: Sun }
  // Overnight stays "Good evening": "Good night" is a farewell, not a greeting.
  return { label: 'Good evening', Icon: Moon }
}

export function HomePage() {
  useDocumentTitle('Home')
  const profile = useProfile()
  const navigate = useNavigate()
  const clusters = useMyClusters()
  const formed = useLatestClusterFormed()
  const formedClusterId = formed.data?.cluster_id ?? null
  const formedMembers = useClusterMembers(formedClusterId, formed.data !== null)
  const formedCluster = useCluster(formedClusterId, formed.data !== null)
  const formedCount = formedMembers.data?.length
  // Dynamic copy only for user-created activations; queue clusters keep the
  // established copy even if membership later dips below 8. While either the
  // roster or the cluster row is still loading (origin unknown), show a
  // neutral line instead of flashing the queue copy.
  const formedCopy =
    formedCluster.data?.origin === 'queue'
      ? 'Eight of you were matched. Jump in and say hello.'
      : formedCount == null
        ? 'Your cluster is active. Jump in and say hello.'
        : formedCount >= 8
          ? 'Eight of you were matched. Jump in and say hello.'
          : `${formedCount} of you are in. Jump in and say hello.`
  const invitations = useMyPendingInvitations()
  const acceptInvite = useAcceptInvitation()
  const declineInvite = useDeclineInvitation()
  const [confirmDeclineId, setConfirmDeclineId] = useState<string | null>(null)
  const confirmDecline = (invitations.data ?? []).find((i) => i.id === confirmDeclineId) ?? null

  const firstName = profile.data?.display_name?.split(' ')[0]
  const { label: daypartLabel, Icon: DaypartIcon } = daypart()
  const inviteError =
    toErrorMessage(acceptInvite.error, '') ||
    toErrorMessage(declineInvite.error, '') ||
    null

  const clusterIds = useMemo(() => (clusters.data ?? []).map((c) => c.cluster.id), [clusters.data])
  const clusterNameById = useMemo(
    () => new Map((clusters.data ?? []).map((c) => [c.cluster.id, c.cluster.name])),
    [clusters.data],
  )
  // Gate list freshness on isPending so retry backoff and offline pauses keep
  // skeletons instead of flashing the get-started steps at existing users.
  // formed is included: isFresh depends on formed.data.
  const loading = clusters.isPending || invitations.isPending || formed.isPending
  const hasClusters = (clusters.data?.length ?? 0) > 0
  const hasInvites = (invitations.data?.length ?? 0) > 0
  // Never mistake a list fetch error for a fresh account: errors show the
  // listError banner below, not the get-started steps.
  const listFailed = clusters.isError || invitations.isError || formed.isError
  const isFresh = !loading && !listFailed && !hasClusters && !hasInvites && !formed.data
  const listError =
    (clusters.isError ? 'Couldn’t load your clusters.' : '') ||
    (invitations.isError ? 'Couldn’t load your invitations.' : '') ||
    (formed.isError ? 'Couldn’t load your latest updates.' : '')

  // Log the underlying failure (code + message) so a sticky list error can
  // be diagnosed instead of guessed at. Dev-only: the web app has no log
  // sink in production (mobile keeps its unconditional log for logcat).
  useEffect(() => {
    if (!import.meta.env.DEV) return
    if (clusters.error) console.warn('Home lists: clusters failed', clusters.error)
    if (invitations.error) console.warn('Home lists: invitations failed', invitations.error)
    if (formed.error) console.warn('Home lists: formed failed', formed.error)
  }, [clusters.error, invitations.error, formed.error])

  return (
    <div className="space-y-8">
      <header className="pt-2">
        <h1 className="font-display text-3xl font-semibold text-on-surface">
          {firstName ? `Welcome, ${firstName}` : 'Home'}
        </h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-on-surface-variant">
          <DaypartIcon className="h-4 w-4 text-amber-500 dark:text-amber-400" strokeWidth={1.5} fill="currentColor" aria-hidden />
          {daypartLabel}
        </p>
      </header>

      {(invitations.data ?? []).map((inv) => (
        <div
          key={inv.id}
          data-e2e="invite-card"
          className="rounded-2xl border border-primary/30 bg-primary-container/15 p-5 shadow-soft"
        >
          <div className="flex items-center gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-on-primary">
              <MailOpen className="h-5 w-5" strokeWidth={1.5} aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-semibold text-on-surface">
                You’re invited to join a cluster
              </p>
              {inv.origin === 'created' ? (
                <p className="truncate text-sm text-on-surface-variant">
                  Cluster name:{' '}
                  <span className="font-semibold text-on-surface">{inv.cluster_name}</span>
                </p>
              ) : (
                <p className="text-sm text-on-surface-variant">
                  {inv.cluster_name} · {inv.mode_label}
                </p>
              )}
              {inv.origin === 'created' && inv.inviter_name && (
                <p className="text-sm text-on-surface-variant">
                  Created by {inv.inviter_name}
                </p>
              )}
            </div>
          </div>
          {inviteError && (
            <p role="alert" className="mt-3 rounded-xl border border-error/30 bg-error/10 px-4 py-2.5 text-sm text-error">
              {inviteError}
            </p>
          )}
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={acceptInvite.isPending || declineInvite.isPending}
              onClick={() => acceptInvite.mutateAsync(inv.id).catch(() => {})}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-pill bg-primary px-5 py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-60"
            >
              {acceptInvite.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                'Accept'
              )}
            </button>
            <button
              type="button"
              disabled={acceptInvite.isPending || declineInvite.isPending}
              onClick={() => {
                // A decline is final for that cluster, so confirm first.
                setConfirmDeclineId(inv.id)
              }}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-pill border border-outline-variant/60 px-5 py-3 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60"
            >
              Decline
            </button>
          </div>
          {inv.origin === 'created' && (
            <Link
              to={`/invites/${inv.id}`}
              className="mt-2 inline-block text-[13px] font-semibold text-primary"
            >
              View invitation details
            </Link>
          )}
        </div>
      ))}

      {listError && (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-2xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error"
        >
          <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{listError} Please try again.</span>
          <button
            type="button"
            onClick={() => {
              void clusters.refetch()
              void invitations.refetch()
              void formed.refetch()
            }}
            className="shrink-0 rounded-lg px-3 py-2 text-[13px] font-semibold text-primary hover:underline min-h-[44px]"
          >
            Try again
          </button>
        </div>
      )}

      {formed.data && (
        <button
          type="button"
          data-e2e="home-cluster-ready-banner"
          onClick={() => navigate('/cluster-created')}
          className="flex w-full items-center gap-4 rounded-2xl border border-primary/30 bg-primary-container/15 p-5 text-left shadow-soft transition-colors hover:bg-primary-container/25"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-on-primary">
            <PartyPopper className="h-5 w-5" strokeWidth={1.5} aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg font-semibold text-on-surface">
              Your cluster is ready
            </span>
            <span className="block text-sm text-on-surface-variant">
              {formedCopy}
            </span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-primary" aria-hidden />
        </button>
      )}

      {isFresh ? (
        <GetStarted />
      ) : (
        <>
          {hasClusters && <YourClusters clusters={clusters.data ?? []} />}
          {hasClusters && (
            <RecentFromClusters clusterIds={clusterIds} clusterNameById={clusterNameById} />
          )}
        </>
      )}

      <Modal
        open={confirmDecline !== null}
        onClose={() => setConfirmDeclineId(null)}
        title="Decline invitation?"
      >
        <p className="text-sm text-on-surface-variant">
          {confirmDecline
            ? `You won’t be invited to ${confirmDecline.cluster_name} again. You can still be invited to other clusters.`
            : null}
        </p>
        {declineInvite.error && (
          <p role="alert" className="mt-3 rounded-xl border border-error/30 bg-error/10 px-4 py-2.5 text-sm text-error">
            {toErrorMessage(declineInvite.error, 'Could not decline the invitation. Please try again.')}
          </p>
        )}
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeclineId(null)}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-pill border border-outline-variant/60 px-5 py-3 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container"
          >
            Keep invitation
          </button>
          <button
            type="button"
            data-e2e="confirm-decline-invitation"
            disabled={declineInvite.isPending}
            onClick={() => {
              if (!confirmDecline) return
              declineInvite
                .mutateAsync(confirmDecline.id)
                .then(() => setConfirmDeclineId(null))
                .catch(() => {
                  // Surfaced via declineInvite.error inside the dialog; stay open to retry.
                })
            }}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-pill bg-primary px-5 py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-60"
          >
            Decline
          </button>
        </div>
      </Modal>
    </div>
  )
}

function GetStarted() {
  return (
    <section aria-label="Get started" className="max-w-5xl rounded-2xl border border-primary/30 bg-primary-container/10 p-6 shadow-soft">
      <div className="flex items-center gap-2">
        <Sparkles className="h-5 w-5 text-primary" strokeWidth={1.5} aria-hidden />
        <h2 className="font-display text-xl font-semibold text-on-surface">Welcome to Sensorium</h2>
      </div>
      <p className="mt-2 text-sm leading-6 text-on-surface-variant">
        You’ll be matched into clusters of 8 people. Here’s how to get started.
      </p>
      <ol className="mt-5 space-y-3">
        {GET_STARTED_STEPS.map((step, i) => (
          <li key={step.title}>
            <Link
              to={step.to}
              className="flex items-center gap-3 rounded-xl border border-outline-variant/60 bg-surface p-4 transition-colors hover:bg-surface-container"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-on-primary">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-on-surface">{step.title}</span>
                <span className="mt-0.5 block text-xs leading-5 text-on-surface-variant">{step.desc}</span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}

function YourClusters({ clusters }: { clusters: MyCluster[] }) {
  const unread = useUnreadChatCounts(clusters.length > 0)
  const unreadByCluster = unread.data ?? new Map<string, number>()
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-semibold text-on-surface">Your clusters</h2>
        <Link
          to="/clusters"
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          View all clusters <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {clusters.map((item) => (
          <MemberClusterCard
            key={item.cluster.id}
            item={item}
            unreadCount={unreadByCluster.get(item.cluster.id) ?? 0}
          />
        ))}
      </div>
    </section>
  )
}

function RecentFromClusters({
  clusterIds,
  clusterNameById,
}: {
  clusterIds: string[]
  clusterNameById: Map<string, string>
}) {
  const recent = useRecentClusterPosts(clusterIds, 3)
  const myMutes = useMyMutes(clusterIds.length > 0)
  const mutedSet = useMemo(() => mutedIds(myMutes.data), [myMutes.data])
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  function toggleReveal(id: string) {
    setRevealed((prev) => toggleRevealedId(prev, id))
  }

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-semibold text-on-surface">Recent posts</h2>
        <Link
          to="/posts"
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          View all posts <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </div>
      {recent.isPending || myMutes.isPending ? (
        <div role="status" className="space-y-4">
          <div className="flex items-center gap-2 text-sm text-on-surface-variant">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading recent posts…
          </div>
          <div aria-hidden className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl border border-outline-variant/60 bg-surface-container/60 motion-reduce:animate-none"
              />
            ))}
          </div>
        </div>
      ) : recent.isError ? (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-2xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error"
        >
          <span className="min-w-0 flex-1">Couldn’t load recent posts. Please try again.</span>
          <button
            type="button"
            onClick={() => {
              void recent.refetch()
              void myMutes.refetch()
            }}
            className="shrink-0 rounded-lg px-3 py-2 text-[13px] font-semibold text-primary hover:underline min-h-[44px]"
          >
            Try again
          </button>
        </div>
      ) : (recent.data ?? []).length === 0 ? (
        <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container/40 p-8 text-center">
          <p className="text-sm text-on-surface-variant">
            No posts in your clusters yet. Be the first to share something.
          </p>
        </div>
      ) : (
        <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(recent.data ?? []).map((post) => (
            <RecentPostItem
              key={post.id}
              post={post}
              clusterName={clusterNameById.get(post.cluster_id)}
              muted={isMutedAuthor(mutedSet, post.author_id)}
              revealed={revealed.has(post.id)}
              onToggleMute={() => toggleReveal(post.id)}
            />
          ))}
        </div>
      )}
    </section>
  )
}

function RecentPostItem({
  post,
  clusterName,
  muted,
  revealed,
  onToggleMute,
}: {
  post: Post
  clusterName: string | undefined
  muted: boolean
  revealed: boolean
  onToggleMute: () => void
}) {
  const members = useClusterMembers(post.cluster_id)

  const memberById = useMemo(
    () => new Map((members.data ?? []).map((m) => [m.id, m])),
    [members.data],
  )
  const authorName = memberById.get(post.author_id)?.display_name ?? 'Member'

  if (muted && !revealed) {
    return (
      <MutedPlaceholder name={authorName} onToggle={onToggleMute} kind="post" />
    )
  }

  return (
    <RecentPostEngagement
      post={post}
      clusterName={clusterName}
      author={memberById.get(post.author_id)}
      muted={muted}
      authorName={authorName}
      onToggleMute={onToggleMute}
    />
  )
}

function RecentPostEngagement({
  post,
  clusterName,
  author,
  muted,
  authorName,
  onToggleMute,
}: {
  post: Post
  clusterName: string | undefined
  author: { id: string; display_name: string; avatar_url: string | null } | undefined
  muted: boolean
  authorName: string
  onToggleMute: () => void
}) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const likes = usePostLikes(post.id)
  // Bounded counts RPC for both totals (deduped by cluster across cards);
  // the likes rows are only needed for the liked-by-me flag.
  const counts = usePostCounts(post.cluster_id)
  const toggle = useTogglePostLike(post.cluster_id)
  const countRow = counts.data?.find((c) => c.post_id === post.id)
  const likeCount = countRow?.likes_count ?? (likes.data ?? []).length
  const commentCount = countRow?.comments_count ?? 0

  return (
    <div className="space-y-2">
      {muted ? (
        <MutedHideBar name={authorName} onToggle={onToggleMute} kind="post" />
      ) : null}
      <PostCard
        post={post}
        clusterId={post.cluster_id}
        clusterName={clusterName}
        compact
        author={author}
        likeCount={likeCount}
        likedByMe={(likes.data ?? []).some((l) => l.user_id === userId)}
        commentCount={commentCount}
        onLike={(id) => void toggle.mutateAsync(id)}
      />
    </div>
  )
}
