export type FeedEngagement = { likes: number; comments: number; mine: boolean }

const NONE: FeedEngagement = { likes: 0, comments: 0, mine: false }

/** The cluster whose feed is open: the picked one while the caller still
 * belongs to it, otherwise the first cluster. Derived during render so the
 * posts query starts on the same render the cluster list arrives. */
export function resolveFeedClusterId(selectedId: string | null, clusterIds: string[]): string | null {
  if (selectedId && clusterIds.includes(selectedId)) return selectedId
  return clusterIds[0] ?? null
}

/** Per-post counts from the aggregate RPC, plus the caller's own likes from
 * the likes rows (which carry the optimistic toggle). */
export function buildFeedEngagement(
  counts: { post_id: string; likes_count: number; comments_count: number }[] | undefined,
  likes: { post_id: string; user_id: string }[] | undefined,
  userId: string | null,
): (postId: string) => FeedEngagement {
  const byPost = new Map<string, FeedEngagement>()
  for (const c of counts ?? []) {
    byPost.set(c.post_id, { likes: c.likes_count, comments: c.comments_count, mine: false })
  }
  if (userId) {
    for (const l of likes ?? []) {
      if (l.user_id !== userId) continue
      const entry = byPost.get(l.post_id)
      // A like the aggregate has not seen yet still counts the caller's own.
      byPost.set(l.post_id, entry ? { ...entry, mine: true } : { likes: 1, comments: 0, mine: true })
    }
  }
  return (postId) => byPost.get(postId) ?? NONE
}

type Pending = { isPending: boolean }

/** True until everything a post card renders has settled, so cards appear
 * once with their real author and counts instead of filling in afterwards.
 * Settled includes failed: a failed secondary read falls back to defaults
 * rather than pinning the skeleton. */
export function isFeedPending(args: {
  clusters: Pending
  hasClusters: boolean
  clusterId: string | null
  card: Pending[]
}): boolean {
  if (args.clusters.isPending) return true
  if (!args.hasClusters) return false
  if (!args.clusterId) return true
  return args.card.some((q) => q.isPending)
}
