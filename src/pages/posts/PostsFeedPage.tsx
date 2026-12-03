import { useEffect, useMemo, useState } from 'react'
import { ChevronUp, Loader2 } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useDocumentTitle } from '../../lib/use-document-title'
import { useAuth } from '../../app/auth-context'
import { useClusterMembers, useMyClusters } from '../../features/matching'
import {
  useLoadEarlierPosts,
  POSTS_PAGE_SIZE,
  sortPostsForFeed,
  type PostSort,
} from '../../features/posts'
import {
  useClusterPosts,
  useMyClusterPostLikes,
  usePostCounts,
  useTogglePostLike,
} from '../../features/posts'
import { useClusterChannel } from '../../features/realtime'
import { isMutedAuthor, mutedIds, toggleRevealedId, useMyMutes } from '../../features/moderation'
import { MutedHideBar, MutedPlaceholder } from '../../components/MutedPlaceholder'
import { PostComposer } from '../../components/PostComposer'
import { PostCard } from '../../components/PostCard'
import { useMarkPostsSeen, useNewPostsCounts } from '../../features/posts-badge'

export function PostsFeedPage() {
  useDocumentTitle('Posts')
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  const clusters = useMyClusters()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sort, setSort] = useState<PostSort>('new')

  const clusterIds = useMemo(() => (clusters.data ?? []).map((c) => c.cluster.id), [clusters.data])
  useEffect(() => {
    if (selectedId && clusterIds.includes(selectedId)) return
    const first = clusterIds[0]
    if (first) setSelectedId(first)
    else setSelectedId(null)
  }, [clusterIds, selectedId])

  const clusterId = selectedId
  const posts = useClusterPosts(clusterId)
  const members = useClusterMembers(clusterId)
  const likes = useMyClusterPostLikes(clusterId)
  const newPosts = useNewPostsCounts(clusterIds)
  const markSeen = useMarkPostsSeen()
  // Clear only the cluster whose feed is open; other chips keep their counts.
  const newestPostId = posts.data?.[0]?.id
  useEffect(() => {
    if (clusterId) markSeen(clusterId)
  }, [clusterId, newestPostId, markSeen])
  const counts = usePostCounts(clusterId)
  const toggle = useTogglePostLike(clusterId)
  const loadEarlier = useLoadEarlierPosts(clusterId)
  const myMutes = useMyMutes(clusterId != null)
  const mutedSet = useMemo(() => mutedIds(myMutes.data), [myMutes.data])
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  function toggleReveal(id: string) {
    setRevealed((prev) => toggleRevealedId(prev, id))
  }

  useClusterChannel(clusterId)

  const memberById = useMemo(
    () => new Map((members.data ?? []).map((m) => [m.id, m])),
    [members.data],
  )
  const countByPost = useMemo(() => {
    const map = new Map<string, { likes: number; comments: number }>()
    for (const c of counts.data ?? []) {
      map.set(c.post_id, { likes: c.likes_count, comments: c.comments_count })
    }
    return map
  }, [counts.data])
  const mineByPost = useMemo(() => {
    const set = new Set<string>()
    for (const l of likes.data ?? []) {
      if (l.user_id === userId) set.add(l.post_id)
    }
    return set
  }, [likes.data, userId])
  const likesMap = useMemo(() => {
    const byPost = new Map<string, { count: number; mine: boolean }>()
    for (const [postId, c] of countByPost) {
      byPost.set(postId, { count: c.likes, mine: mineByPost.has(postId) })
    }
    for (const postId of mineByPost) {
      const entry = byPost.get(postId) ?? { count: 0, mine: false }
      entry.mine = true
      byPost.set(postId, entry)
    }
    return byPost
  }, [countByPost, mineByPost])
  const commentCount = useMemo(() => {
    const byPost = new Map<string, number>()
    for (const [postId, c] of countByPost) byPost.set(postId, c.comments)
    return byPost
  }, [countByPost])

  const sorted = useMemo(
    () =>
      sortPostsForFeed(
        posts.data ?? [],
        sort,
        (p) => ({ likes: likesMap.get(p.id)?.count ?? 0, comments: commentCount.get(p.id) ?? 0 }),
      ),
    [posts.data, sort, likesMap, commentCount],
  )

  // Likes/comments are whole-cluster caches (S-09 cluster_id), so earlier pages
  // are already covered; the live channel patches arrivals.
  const selected = (clusters.data ?? []).find((c) => c.cluster.id === selectedId)
  const hasMore =
    (posts.data?.length ?? 0) >= POSTS_PAGE_SIZE && loadEarlier.data?.hasMore !== false

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-semibold text-on-surface">Posts</h1>
        <div
          role="group"
          aria-label="Sort posts"
          className="inline-flex items-center gap-1 rounded-pill bg-surface-container p-1"
        >
          {(['new', 'top'] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={sort === option}
              onClick={() => setSort(option)}
              className={cn(
                'min-h-[44px] rounded-pill px-4 py-2.5 text-xs font-semibold capitalize transition-colors',
                sort === option
                  ? 'bg-surface-lowest text-on-surface shadow-soft dark:bg-surface-highest'
                  : 'text-on-surface-variant hover:text-on-surface',
              )}
            >
              {option}
            </button>
          ))}
        </div>
      </div>

      {clusters.isLoading ? (
        <div role="status" className="flex items-center gap-2 text-sm text-on-surface-variant">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> Loading…
        </div>
      ) : clusters.isError ? (
        <div role="alert" className="flex items-center gap-3 rounded-2xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
          <span className="min-w-0 flex-1">Couldn’t load your clusters. Please try again.</span>
          <button
            type="button"
            onClick={() => void clusters.refetch()}
            className="shrink-0 rounded-lg px-3 py-2 text-[13px] font-semibold text-primary hover:underline min-h-[44px]"
          >
            Try again
          </button>
        </div>
      ) : (clusters.data ?? []).length === 0 ? (
        <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container/40 p-8 text-center text-sm text-on-surface-variant">
          You aren’t in a cluster yet. Join a matching mode to start sharing posts.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Choose a cluster">
            {(clusters.data ?? []).map((c) => {
              const active = c.cluster.id === selectedId
              // The open cluster is being read now, so hide its count before
              // the mark-seen refetch lands.
              const newCount = active ? 0 : (newPosts.data?.get(c.cluster.id) ?? 0)
              return (
                <button
                  key={c.cluster.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-label={
                    newCount > 0
                      ? `${c.cluster.name}, ${newCount} new ${newCount === 1 ? 'post' : 'posts'}`
                      : undefined
                  }
                  onClick={() => setSelectedId(c.cluster.id)}
                  className={cn(
                    'inline-flex min-h-[48px] items-center gap-1.5 rounded-pill px-4 py-3 text-sm font-semibold transition-colors',
                    active
                      ? 'bg-surface-container text-primary'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
                  )}
                >
                  {c.cluster.name}
                  {newCount > 0 && (
                    <span
                      data-e2e={`cluster-new-posts-${c.cluster.id}`}
                      className="grid min-h-[20px] min-w-[20px] place-items-center rounded-full bg-error px-1 text-[11px] font-semibold leading-4 text-on-error"
                    >
                      {newCount > 9 ? '9+' : newCount}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {clusterId && <PostComposer clusterId={clusterId} />}

          {/* Cards appear once with their real author and counts instead of
              filling in afterwards. */}
          {[posts, myMutes, members, counts, likes].some((q) => q.isPending) || !selected ? (
            <div role="status" aria-label="Loading posts" className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  aria-hidden
                  className="animate-pulse rounded-xl bg-surface-lowest p-4 shadow-soft motion-reduce:animate-none"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-surface-container" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-32 rounded-pill bg-surface-container" />
                      <div className="h-3 w-16 rounded-pill bg-surface-container" />
                    </div>
                  </div>
                  <div className="mt-4 space-y-2">
                    <div className="h-3.5 w-full rounded-pill bg-surface-container" />
                    <div className="h-3.5 w-4/5 rounded-pill bg-surface-container" />
                  </div>
                  <div className="mt-4 h-8 rounded-pill bg-surface-container/60" />
                </div>
              ))}
            </div>
          ) : posts.isError || myMutes.isError ? (
            <div role="alert" className="flex items-center gap-3 rounded-2xl border border-error/30 bg-error/10 px-4 py-3 text-sm text-error">
              <span className="min-w-0 flex-1">Couldn’t load posts. Please try again.</span>
              <button
                type="button"
                onClick={() => {
                  void posts.refetch()
                  void myMutes.refetch()
                  void members.refetch()
                  void likes.refetch()
                  void counts.refetch()
                }}
                className="shrink-0 rounded-lg px-3 py-2 text-[13px] font-semibold text-primary hover:underline min-h-[44px]"
              >
                Try again
              </button>
            </div>
          ) : (posts.data ?? []).length === 0 ? (
            <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container/40 p-8 text-center text-sm text-on-surface-variant">
              No posts in {selected.cluster.name} yet. Share the first one.
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {sorted.map((post) => {
                  const postMuted = isMutedAuthor(mutedSet, post.author_id)
                  if (postMuted && !revealed.has(post.id)) {
                    const author = memberById.get(post.author_id)
                    return (
                      <MutedPlaceholder
                        key={post.id}
                        name={author?.display_name ?? 'Member'}
                        onToggle={() => toggleReveal(post.id)}
                        kind="post"
                      />
                    )
                  }
                  const like = likesMap.get(post.id)
                  return (
                    <div key={post.id} className="space-y-2">
                      {postMuted ? (
                        <MutedHideBar
                          name={memberById.get(post.author_id)?.display_name ?? 'Member'}
                          onToggle={() => toggleReveal(post.id)}
                          kind="post"
                        />
                      ) : null}
                      <PostCard
                        post={post}
                        clusterId={clusterId!}
                        compact
                        author={memberById.get(post.author_id)}
                        likeCount={like?.count ?? 0}
                        likedByMe={like?.mine ?? false}
                        commentCount={commentCount.get(post.id) ?? 0}
                        onLike={(postId) => void toggle.mutateAsync(postId)}
                      />
                    </div>
                  )
                })}
              </div>
              {hasMore && (
                <button
                  type="button"
                  onClick={() => void loadEarlier.mutate()}
                  disabled={loadEarlier.isPending}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-pill border border-outline-variant/70 px-5 py-2.5 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-60"
                >
                  {loadEarlier.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <ChevronUp className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                  )}
                  {loadEarlier.isPending ? 'Loading…' : 'Load earlier posts'}
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  )
}
