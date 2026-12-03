import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../app/auth-context'
import type { Database } from '../lib/database.types'
import { requireSupabase } from '../lib/supabase'
import { prepareImage } from '../lib/image'

export type Post = Database['public']['Tables']['posts']['Row']
export type PostComment = Database['public']['Tables']['post_comments']['Row']
export type PostLike = Database['public']['Tables']['post_likes']['Row']
export type CommentLike = Database['public']['Tables']['comment_likes']['Row']

export const POSTS_PAGE_SIZE = 30
export const POST_CONTENT_MAX = 2000
export const POST_TITLE_MAX = 200
export const COMMENT_CONTENT_MAX = 1000

const byNewest = (a: Post, b: Post) =>
  b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id)
const byOldest = (a: PostComment, b: PostComment) =>
  a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)

export type PostSort = 'new' | 'top'

/** Reorder a loaded feed slice for display. "top" ranks a post by likes + comments
 * (client-side: the data is already fetched) and falls back to newest on ties. */
export function sortPostsForFeed(
  posts: Post[],
  sort: PostSort,
  engagement: (post: Post) => { likes: number; comments: number },
): Post[] {
  if (sort === 'new') return posts
  return [...posts].sort((a, b) => {
    const rank = (p: Post) => {
      const e = engagement(p)
      return e.likes + e.comments
    }
    const diff = rank(b) - rank(a)
    return diff !== 0 ? diff : byNewest(a, b)
  })
}

/** Posts of one cluster, newest first (RLS: active members of an unlocked cluster).
 * A refetch returns the newest page but merge-preserves any earlier pages already
 * loaded via useLoadEarlierPosts, so cache invalidations don't truncate the feed.
 * Posts inside the freshly-fetched window that are no longer returned (soft-deleted
 * or moderation-hidden, so RLS hides them) are pruned instead of resurrected. */
export function useClusterPosts(clusterId: string | null, enabled = true) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: ['cluster-posts', clusterId ?? 'none'],
    enabled: enabled && clusterId !== null,
    queryFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('posts')
        .select('*')
        .eq('cluster_id', clusterId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(POSTS_PAGE_SIZE)
      if (error) throw error
      const fresh = ((data ?? []) as Post[]).sort(byNewest)
      if (fresh.length === 0) return fresh
      const freshIds = new Set(fresh.map((p) => p.id))
      const cutoff = fresh[fresh.length - 1]
      const existing = queryClient.getQueryData<Post[]>(['cluster-posts', clusterId]) ?? []
      const byId = new Map<string, Post>()
      for (const p of existing) {
        // Posts older than the fresh page live in an earlier page; keep them (we
        // cannot tell from this fetch whether they still exist). Posts at/after the
        // cutoff must appear in fresh; if they don't, RLS no longer returns them.
        if (byNewest(p, cutoff) <= 0 && !freshIds.has(p.id)) continue
        byId.set(p.id, p)
      }
      for (const p of fresh) byId.set(p.id, p)
      return [...byId.values()].sort(byNewest)
    },
  })
}

/** Load one earlier page of posts and append it to the feed (dedupe by id). */
export function useLoadEarlierPosts(clusterId: string | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (): Promise<{ added: number; hasMore: boolean }> => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const key: ['cluster-posts', string] = ['cluster-posts', clusterId]
      const current = queryClient.getQueryData<Post[]>(key) ?? []
      const oldest = current[current.length - 1]
      let query = supabase
        .from('posts')
        .select('*')
        .eq('cluster_id', clusterId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(POSTS_PAGE_SIZE)
      if (oldest)
        query = query.or(
          `created_at.lt.${oldest.created_at},and(created_at.eq.${oldest.created_at},id.lt.${oldest.id})`,
        )
      const { data, error } = await query
      if (error) throw error
      const older = ((data ?? []) as Post[]).sort(byNewest)
      queryClient.setQueryData<Post[]>(key, (existing) => {
        const byId = new Map<string, Post>()
        for (const p of [...(existing ?? current), ...older]) byId.set(p.id, p)
        return [...byId.values()].sort(byNewest)
      })
      const added = older.filter((p) => !current.some((c) => c.id === p.id)).length
      return { added, hasMore: added === POSTS_PAGE_SIZE }
    },
  })
}

const POST_LIST_PREFIXES = ['cluster-posts', 'recent-posts', 'user-posts'] as const

/** The post as already loaded by a feed, home preview or profile list, with
 * when that list was fetched, so a detail page opened from a list renders at
 * once and refetches in the background like any stale query. */
export function findListedPost(
  queryClient: ReturnType<typeof useQueryClient>,
  postId: string,
): { post: Post; updatedAt: number } | null {
  let best: { post: Post; updatedAt: number } | null = null
  for (const prefix of POST_LIST_PREFIXES) {
    for (const [key, data] of queryClient.getQueriesData<unknown>({ queryKey: [prefix] })) {
      if (!Array.isArray(data)) continue
      const post = (data as Post[]).find((p) => p.id === postId)
      if (!post) continue
      const updatedAt = queryClient.getQueryState(key)?.dataUpdatedAt ?? 0
      if (!best || updatedAt > best.updatedAt) best = { post, updatedAt }
    }
  }
  return best
}

/** A single post by id (RLS: caller must be an active member of its cluster).
 * Seeded from any list cache holding it (TanStack's initial-data-from-cache
 * pattern); the fetch still runs to confirm it is current and visible. */
export function usePost(postId: string | null) {
  const queryClient = useQueryClient()
  return useQuery({
    queryKey: ['cluster-posts', 'single', postId ?? 'none'],
    enabled: postId !== null,
    initialData: () => (postId ? findListedPost(queryClient, postId)?.post : undefined),
    initialDataUpdatedAt: () => (postId ? findListedPost(queryClient, postId)?.updatedAt : undefined),
    queryFn: async () => {
      if (!postId) throw new Error('No post')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('posts')
        .select('*')
        .eq('id', postId)
        .maybeSingle()
      if (error) throw error
      return (data ?? null) as Post | null
    },
  })
}

export const RECENT_POSTS_LIMIT = 5

/** Recent posts across the caller's clusters, newest first (RLS scopes it).
 * Home preview only; the Posts page remains the full per-cluster experience. */
export function useRecentClusterPosts(clusterIds: string[], limit = RECENT_POSTS_LIMIT) {
  const key = [...clusterIds].sort().join(',')
  return useQuery({
    queryKey: ['recent-posts', key, limit],
    enabled: clusterIds.length > 0,
    queryFn: async () => {
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('posts')
        .select('*')
        .in('cluster_id', clusterIds)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(limit)
      if (error) throw error
      return ((data ?? []) as Post[]).sort(byNewest)
    },
  })
}

/** Posts authored by a user across clusters the caller can see (RLS scopes it). */
export function useUserPosts(authorId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['user-posts', authorId ?? 'none'],
    enabled: enabled && authorId !== null,
    queryFn: async () => {
      if (!authorId) throw new Error('No author')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('posts')
        .select('*')
        .eq('author_id', authorId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(POSTS_PAGE_SIZE)
      if (error) throw error
      return ((data ?? []) as Post[]).sort(byNewest)
    },
  })
}

/** Likes in a cluster (RLS: active members). One filtered query; the live
 * channel patches new likes into this cache. */
export function useClusterPostLikes(clusterId: string | null) {
  return useQuery({
    queryKey: ['post-likes', clusterId ?? 'none'],
    enabled: clusterId !== null,
    staleTime: 30_000,
    queryFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('post_likes')
        .select('post_id,user_id')
        .eq('cluster_id', clusterId)
        .limit(2000)
      if (error) throw error
      return (data ?? []) as PostLike[]
    },
  })
}

/** The caller's own likes in a cluster: at most one row per post, for feeds
 * that take counts from get_post_counts and only need the filled heart. Keyed
 * under ['post-likes', clusterId] so the optimistic toggle and the live
 * channel patch it with the cluster cache; readers filter by user. */
export function useMyClusterPostLikes(clusterId: string | null) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  return useQuery({
    queryKey: ['post-likes', clusterId ?? 'none', 'mine'],
    enabled: clusterId !== null && userId !== null,
    staleTime: 30_000,
    queryFn: async () => {
      if (!clusterId || !userId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('post_likes')
        .select('post_id,user_id')
        .eq('cluster_id', clusterId)
        .eq('user_id', userId)
      if (error) throw error
      return (data ?? []) as PostLike[]
    },
  })
}

/** Likes rows for exactly the given posts (profile pages list posts from every
 * visible cluster while useClusterPostLikes covers one). One PK-backed
 * post_id IN read instead of whole-cluster row fetches; RLS scopes it. */
export function usePostLikesForPosts(postIds: string[]) {
  const ids = [...new Set(postIds.filter(Boolean))].sort()
  const key = ids.join(',')
  return useQuery({
    queryKey: ['post-likes', 'many', key],
    enabled: ids.length > 0,
    queryFn: async () => {
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('post_likes')
        .select('post_id,user_id')
        .in('post_id', ids)
      if (error) throw error
      return (data ?? []) as PostLike[]
    },
  })
}

/** Likes on a single post, keyed by post. The Home preview mounts one card
 * per post (possibly sharing a cluster); the feed/detail/profile pages use
 * the id-set-keyed useClusterPostLikes above. */
export function usePostLikes(postId: string | null) {
  return useQuery({
    queryKey: ['post-likes', 'single', postId ?? 'none'],
    enabled: postId !== null,
    queryFn: async () => {
      if (!postId) throw new Error('No post')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('post_likes')
        .select('*')
        .eq('post_id', postId)
      if (error) throw error
      return (data ?? []) as PostLike[]
    },
  })
}

/** Likes on the comments currently loaded (one filtered query per cluster). */
export function useClusterCommentLikes(clusterId: string | null) {
  return useQuery({
    queryKey: ['comment-likes', clusterId ?? 'none'],
    enabled: clusterId !== null,
    staleTime: 30_000,
    queryFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('comment_likes')
        .select('comment_id,user_id')
        .eq('cluster_id', clusterId)
        .limit(2000)
      if (error) throw error
      return (data ?? []) as CommentLike[]
    },
  })
}

/** Likes on one post's comments (RLS: active members). Filtered through the
 * comment's post, so a detail page reads only its own rows and counts stay
 * exact however busy the cluster is. Keyed under ['comment-likes', clusterId]
 * so the optimistic toggle and the live channel patch it with the cluster
 * cache; readers key by comment id. */
export function usePostCommentLikes(clusterId: string | null, postId: string | null) {
  return useQuery({
    queryKey: ['comment-likes', clusterId ?? 'none', 'post', postId ?? 'none'],
    enabled: clusterId !== null && postId !== null,
    queryFn: async () => {
      if (!clusterId || !postId) throw new Error('No post')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('comment_likes')
        .select('comment_id,user_id,post_comments!inner(post_id)')
        .eq('cluster_id', clusterId)
        .eq('post_comments.post_id', postId)
      if (error) throw error
      return (data ?? []).map((l) => ({ comment_id: l.comment_id, user_id: l.user_id })) as CommentLike[]
    },
  })
}

/** Toggle the caller's like on a comment/reply optimistically (mirrors post likes). */
export function useToggleCommentLike(clusterId: string | null) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (commentId: string) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('toggle_comment_like', { p_comment_id: commentId })
      if (error) throw error
    },
    onMutate: async (commentId) => {
      if (!clusterId || !userId) return
      // Cluster-wide and per-post caches share this prefix; toggle them all.
      const prefix = { queryKey: ['comment-likes', clusterId] } as const
      await queryClient.cancelQueries(prefix)
      const prev = queryClient.getQueriesData<CommentLike[]>(prefix)
      const toggle = (base: CommentLike[]) => {
        const liked = base.some((l) => l.comment_id === commentId && l.user_id === userId)
        if (liked) return base.filter((l) => !(l.comment_id === commentId && l.user_id === userId))
        return [...base, { comment_id: commentId, user_id: userId, cluster_id: clusterId, liked_at: new Date().toISOString() }]
      }
      if (prev.length === 0) {
        queryClient.setQueryData<CommentLike[]>(['comment-likes', clusterId], (cur) => toggle(cur ?? []))
      } else {
        queryClient.setQueriesData<CommentLike[]>(prefix, (cur) => toggle(cur ?? []))
      }
      return { prev }
    },
    onError: (_e, _commentId, ctx) => {
      if (ctx?.prev) {
        for (const [key, data] of ctx.prev) queryClient.setQueryData(key, data)
      }
    },
    onSettled: () => {
      if (clusterId) {
        void queryClient.invalidateQueries({ queryKey: ['comment-likes', clusterId] })
      }
    },
  })
}

/** All comments in a cluster (feed list grouping). */
export function useClusterPostComments(clusterId: string | null) {  return useQuery({
    queryKey: ['post-comments', clusterId ?? 'none', 'all'],
    enabled: clusterId !== null,
    staleTime: 30_000,
    queryFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('post_comments')
        .select('*')
        .eq('cluster_id', clusterId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(1000)
      if (error) throw error
      return ((data ?? []) as PostComment[]).sort(byOldest)
    },
  })
}

/** Comments for exactly the given posts (profile pages list posts from every
 * visible cluster). One index-backed post_id IN read; same RLS visibility as
 * the single-cluster query. */
export function usePostCommentsForPosts(postIds: string[]) {
  const ids = [...new Set(postIds.filter(Boolean))].sort()
  const key = ids.join(',')
  return useQuery({
    queryKey: ['post-comments', 'many', key, 'all'],
    enabled: ids.length > 0,
    queryFn: async () => {
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('post_comments')
        .select('*')
        .in('post_id', ids)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
      if (error) throw error
      return ((data ?? []) as PostComment[]).sort(byOldest)
    },
  })
}

/** Comments for a single post (detail page). Keyed by post only so the query
 * starts from the route param in parallel with the post fetch, and mutations
 * invalidate one stable key regardless of when cluster_id resolves. */
export function usePostComments(clusterId: string | null, postId: string | null) {
  void clusterId
  return useQuery({
    queryKey: ['post-comments', 'single', postId ?? 'none'],
    enabled: postId !== null,
    queryFn: async () => {
      if (!postId) throw new Error('No post')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('post_comments')
        .select('*')
        .eq('post_id', postId)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
      if (error) throw error
      return ((data ?? []) as PostComment[]).sort(byOldest)
    },
  })
}

export type PostCount = { post_id: string; likes_count: number; comments_count: number }

/** Per-post engagement counts across several clusters. Profile pages list posts
 * from every visible cluster while usePostCounts covers one. One batch RPC
 * for all distinct clusters, merged by post_id. */
export function usePostCountsForClusters(clusterIds: string[]) {
  const ids = [...new Set(clusterIds.filter(Boolean))].sort()
  const key = ids.join(',')
  return useQuery({
    queryKey: ['post-counts', 'many', key],
    enabled: ids.length > 0,
    staleTime: 30_000,
    queryFn: async () => {
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_post_counts_many', { p_cluster_ids: ids })
      if (error) throw error
      return (data ?? []) as PostCount[]
    },
  })
}

/** Per-post engagement counts (bounded GROUP BY; RLS: active members of an
 * unlocked cluster). Feed/profile rank from this instead of downloading every
 * like and comment row; detail pages keep row queries for threads and flags. */
export function usePostCounts(clusterId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['post-counts', clusterId ?? 'none'],
    enabled: enabled && clusterId !== null,
    staleTime: 30_000,
    queryFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_post_counts', {
        p_cluster_id: clusterId,
      })
      if (error) throw error
      return (data ?? []) as PostCount[]
    },
  })
}

export function useCreatePost(clusterId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      content,
      imageUrl,
      gifUrl,
      title,
    }: {
      content: string | null
      imageUrl?: string
      gifUrl?: string
      title?: string | null
    }) => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('create_post', {
        p_cluster_id: clusterId,
        p_content: content ?? undefined,
        p_image_url: imageUrl ?? undefined,
        p_gif_url: gifUrl ?? undefined,
        p_title: title ?? undefined,
      })
      if (error) throw error
      return data as string
    },
    onSuccess: () => {
      if (clusterId) {
        void queryClient.invalidateQueries({ queryKey: ['cluster-posts', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['post-counts', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['recent-posts'] })
      }
    },
  })
}

export function useEditPost(clusterId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      postId,
      content,
      title,
    }: {
      postId: string
      content: string
      title?: string | null
    }) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('edit_post', {
        p_post_id: postId,
        p_content: content,
        p_title: title ?? undefined,
      })
      if (error) throw error
    },
    onSuccess: (_data, variables) => {
      if (clusterId) {
        void queryClient.invalidateQueries({ queryKey: ['cluster-posts', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['cluster-posts', 'single', variables.postId] })
        void queryClient.invalidateQueries({ queryKey: ['recent-posts'] })
      }
    },
  })
}

export function useDeletePost(clusterId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (postId: string) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('delete_post', { p_post_id: postId })
      if (error) throw error
    },
    onSuccess: (_data, postId) => {
      if (clusterId) {
        // useClusterPosts merge-preserves earlier pages on refetch, so invalidating
        // alone would keep the deleted row from the existing cache. Drop it first.
        queryClient.setQueryData<Post[]>(['cluster-posts', clusterId], (cur) =>
          (cur ?? []).filter((p) => p.id !== postId),
        )
        queryClient.setQueryData<Post | null>(['cluster-posts', 'single', postId], () => null)
        void queryClient.invalidateQueries({ queryKey: ['cluster-posts', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['cluster-posts', 'single', postId] })
        void queryClient.invalidateQueries({ queryKey: ['recent-posts'] })
        void queryClient.invalidateQueries({ queryKey: ['post-likes', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['post-counts', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['post-comments'] })
        void queryClient.invalidateQueries({ queryKey: ['post-comments', 'single', postId] })
      }
    },
  })
}

/** Toggle the caller's like on a post optimistically: the heart fills/counts
 * immediately, rolls back on error, then reconciles with the server. */
export function useTogglePostLike(clusterId: string | null) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (postId: string) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('toggle_post_like', { p_post_id: postId })
      if (error) throw error
    },
    onMutate: async (postId) => {
      if (!clusterId || !userId) return
      const prefix = { queryKey: ['post-likes', clusterId] } as const
      await queryClient.cancelQueries(prefix)
      // Every likes cache for this cluster (feed/detail/profile share one key)
      // gets the same toggle so no screen's counts go stale on refetch.
      const prev = queryClient.getQueriesData<PostLike[]>(prefix)
      const isMine = (l: PostLike) => l.post_id === postId && l.user_id === userId
      const toggleLike = (base: PostLike[]) => {
        if (base.some(isMine)) return base.filter((l) => !isMine(l))
        return [...base, { post_id: postId, user_id: userId, cluster_id: clusterId, liked_at: new Date().toISOString() }]
      }
      const singleKey = ['post-likes', 'single', postId] as const
      const prevSingle = queryClient.getQueryData<PostLike[]>(singleKey)
      const known = prev.find(([, data]) => data)?.[1] ?? prevSingle
      const wasLiked = known ? known.some(isMine) : undefined
      queryClient.setQueriesData<PostLike[]>(prefix, (cur) => toggleLike(cur ?? []))
      queryClient.setQueryData<PostLike[]>(singleKey, (cur) => toggleLike(cur ?? []))
      // Feeds read like counts from the aggregate, so move it with the heart.
      const countsKey = ['post-counts', clusterId] as const
      await queryClient.cancelQueries({ queryKey: countsKey })
      const prevCounts = queryClient.getQueryData<PostCount[]>(countsKey)
      if (prevCounts && wasLiked !== undefined) {
        const delta = wasLiked ? -1 : 1
        queryClient.setQueryData<PostCount[]>(countsKey, (cur) =>
          (cur ?? []).map((c) =>
            c.post_id === postId ? { ...c, likes_count: Math.max(0, c.likes_count + delta) } : c,
          ),
        )
      }
      return { prev, prevSingle, prevCounts }
    },
    onError: (_e, postId, ctx) => {
      if (ctx?.prev) {
        for (const [key, data] of ctx.prev) queryClient.setQueryData(key, data)
      }
      if (ctx) {
        queryClient.setQueryData(['post-likes', 'single', postId], ctx.prevSingle)
        if (clusterId && ctx.prevCounts) queryClient.setQueryData(['post-counts', clusterId], ctx.prevCounts)
      }
    },
    onSettled: (_d, _e, postId) => {
      if (clusterId) {
        void queryClient.invalidateQueries({ queryKey: ['post-likes', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['post-counts', clusterId] })
      }
      void queryClient.invalidateQueries({ queryKey: ['post-likes', 'single', postId] })
    },
  })
}

/** Cluster-agnostic post-like toggle for screens showing posts from several
 * clusters (e.g. member profiles). The RPC only needs the post, but the
 * single-cluster optimistic cache is keyed by cluster, so each call carries
 * the post's own clusterId to route that patch + invalidation, mirroring
 * useTogglePostLike (which stays the single-cluster default). Post-scoped
 * 'many' caches are matched by post id. */
export function useTogglePostLikeForPost() {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  const keySegmentIncludes = (key: readonly unknown[], value: string) =>
    String(key[2] ?? '')
      .split(',')
      .includes(value)

  return useMutation({
    mutationFn: async ({ postId }: { postId: string; clusterId: string }) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('toggle_post_like', { p_post_id: postId })
      if (error) throw error
    },
    onMutate: async ({ postId, clusterId }) => {
      if (!userId) return
      const singlePrefix = { queryKey: ['post-likes', clusterId] } as const
      const manyPrefix = { queryKey: ['post-likes', 'many'] } as const
      const prevMany = queryClient.getQueriesData<PostLike[]>(manyPrefix)
      const matchingMany = prevMany.map(([key]) => key).filter((key) => keySegmentIncludes(key, postId))
      await queryClient.cancelQueries(singlePrefix)
      await Promise.all(matchingMany.map((key) => queryClient.cancelQueries({ queryKey: key })))
      const toggleLike = (base: PostLike[]) => {
        const liked = base.some((l) => l.post_id === postId && l.user_id === userId)
        if (liked) return base.filter((l) => !(l.post_id === postId && l.user_id === userId))
        return [...base, { post_id: postId, user_id: userId, cluster_id: clusterId, liked_at: new Date().toISOString() }]
      }
      const prevSingle = queryClient.getQueriesData<PostLike[]>(singlePrefix)
      queryClient.setQueriesData<PostLike[]>(singlePrefix, (cur) => toggleLike(cur ?? []))
      for (const key of matchingMany) {
        queryClient.setQueryData<PostLike[]>(key, (cur) => toggleLike(cur ?? []))
      }
      const singleKey = ['post-likes', 'single', postId] as const
      const prevPost = queryClient.getQueryData<PostLike[]>(singleKey)
      queryClient.setQueryData<PostLike[]>(singleKey, (cur) => toggleLike(cur ?? []))
      return { prevSingle, prevMany, prevPost }
    },
    onError: (_e, variables, ctx) => {
      if (ctx?.prevSingle) {
        for (const [key, data] of ctx.prevSingle) queryClient.setQueryData(key, data)
      }
      if (ctx?.prevMany) {
        for (const [key, data] of ctx.prevMany) queryClient.setQueryData(key, data)
      }
      if (ctx) {
        queryClient.setQueryData(['post-likes', 'single', variables.postId], ctx.prevPost)
      }
    },
    onSettled: (_d, _e, { postId, clusterId }) => {
      void queryClient.invalidateQueries({ queryKey: ['post-likes', clusterId] })
      void queryClient.invalidateQueries({ queryKey: ['post-likes', 'single', postId] })
      void queryClient.invalidateQueries({ queryKey: ['post-counts', clusterId] })
      const manyLikes = queryClient.getQueriesData({ queryKey: ['post-likes', 'many'] })
      for (const [key] of manyLikes) {
        if (keySegmentIncludes(key, postId)) {
          void queryClient.invalidateQueries({ queryKey: key })
        }
      }
      const manyCounts = queryClient.getQueriesData({ queryKey: ['post-counts', 'many'] })
      for (const [key] of manyCounts) {
        if (keySegmentIncludes(key, clusterId)) {
          void queryClient.invalidateQueries({ queryKey: key })
        }
      }
    },
  })
}

export function useCreateComment(clusterId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      postId,
      content,
      imageUrl,
      gifUrl,
      parentCommentId,
    }: {
      postId: string
      content: string | null
      imageUrl?: string
      gifUrl?: string
      parentCommentId?: string
    }) => {
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('create_post_comment', {
        p_post_id: postId,
        p_content: content ?? undefined,
        p_image_url: imageUrl ?? undefined,
        p_gif_url: gifUrl ?? undefined,
        p_parent_comment_id: parentCommentId ?? undefined,
      })
      if (error) throw error
      return data as string
    },
    onSuccess: (_data, variables) => {
      if (clusterId) {
        void queryClient.invalidateQueries({ queryKey: ['post-comments'] })
        void queryClient.invalidateQueries({ queryKey: ['post-counts', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['comment-likes', clusterId] })
      }
      void queryClient.invalidateQueries({
        queryKey: ['post-comments', 'single', variables.postId],
      })
    },
  })
}

export function useDeleteComment(clusterId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (commentId: string) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('delete_post_comment', { p_comment_id: commentId })
      if (error) throw error
    },
    onSuccess: (_data, commentId) => {
      if (clusterId) {
        // delete_post_comment removes the whole reply subtree; drop it from cache
        // too so the thread disappears immediately (and stays gone after refetch).
        // Prefix key covers both the cluster list and per-post single keys.
        queryClient.setQueriesData<PostComment[]>(
          { queryKey: ['post-comments'] },
          (cur) => {
            const base = cur ?? []
            const remove = new Set<string>([commentId])
            let added = true
            while (added) {
              added = false
              for (const c of base) {
                if (c.parent_comment_id && remove.has(c.parent_comment_id) && !remove.has(c.id)) {
                  remove.add(c.id)
                  added = true
                }
              }
            }
            return base.filter((c) => !remove.has(c.id))
          },
        )
        void queryClient.invalidateQueries({ queryKey: ['post-comments'] })
        void queryClient.invalidateQueries({ queryKey: ['post-counts', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['comment-likes', clusterId] })
      }
    },
  })
}

/** Edit the caller's own comment via edit_post_comment (0208): the RPC re-checks
 * authorship + content length and stamps edited_at server-side. No optimistic
 * patch: the text is small and the refetch is the reconciliation. */
export function useEditComment(clusterId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ commentId, content }: { commentId: string; content: string }) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('edit_post_comment', {
        p_comment_id: commentId,
        p_content: content,
      })
      if (error) throw error
    },
    onSuccess: () => {
      void clusterId
      // Prefix key covers the cluster list, per-post singles, and 'many' caches.
      void queryClient.invalidateQueries({ queryKey: ['post-comments'] })
    },
  })
}

export function useReportPost(clusterId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      postId,
      reason,
      details,
    }: {
      postId: string
      reason: Database['public']['Enums']['report_reason']
      details?: string
    }) => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('report_post', {
        p_cluster_id: clusterId,
        p_post_id: postId,
        p_reason: reason,
        p_details: details ?? undefined,
      })
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['reports'] })
      void queryClient.invalidateQueries({ queryKey: ['my-reports'] })
    },
  })
}

export function useReportComment(clusterId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({
      commentId,
      reason,
      details,
    }: {
      commentId: string
      reason: Database['public']['Enums']['report_reason']
      details?: string
    }) => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('report_post_comment', {
        p_cluster_id: clusterId,
        p_comment_id: commentId,
        p_reason: reason,
        p_details: details ?? undefined,
      })
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['reports'] })
      void queryClient.invalidateQueries({ queryKey: ['my-reports'] })
    },
  })
}

const POST_IMAGE_TTL_SECONDS = 3600
const POST_IMAGE_STALE_MS = POST_IMAGE_TTL_SECONDS * 1000 - 60_000

/** Recover the storage path of a post image from a stored value (URL or bare path). */
export function postImageStoragePath(stored: string | null | undefined): string | null {
  if (!stored) return null
  if (stored.includes('..')) return null
  const pathRe = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\.[a-z0-9]+$/
  const sanitize = (raw: string | null): string | null => {
    if (!raw) return null
    if (raw.includes('..')) return null
    if (!pathRe.test(raw)) return null
    return raw
  }
  if (!stored.includes('/')) return sanitize(stored)
  const marker = '/posts-images/'
  const idx = stored.indexOf(marker)
  if (idx !== -1) {
    const raw = stored.slice(idx + marker.length).split('?')[0].split('#')[0]
    try {
      return sanitize(decodeURIComponent(raw))
    } catch {
      return sanitize(raw)
    }
  }
  return sanitize(stored)
}

/** Delete a post-image object (member scoped by the 0075 storage policy). */
export async function deletePostImage(stored: string | null | undefined): Promise<void> {
  const path = postImageStoragePath(stored)
  if (!path) return
  const supabase = requireSupabase()
  const { error } = await supabase.storage.from('posts-images').remove([path])
  if (error) throw error
}

/** A short-lived signed URL for a post image, refreshed before it expires. */
export function usePostImageUrl(path: string | null) {
  return useQuery({
    queryKey: ['post-image-url', path ?? 'none'],
    enabled: Boolean(path),
    queryFn: async () => {
      if (!path) throw new Error('No image path')
      const supabase = requireSupabase()
      const { data, error } = await supabase.storage
        .from('posts-images')
        .createSignedUrl(path, POST_IMAGE_TTL_SECONDS)
      if (error) throw error
      if (!data?.signedUrl) throw new Error('No signed URL')
      return data.signedUrl
    },
    staleTime: POST_IMAGE_STALE_MS,
    gcTime: POST_IMAGE_TTL_SECONDS * 1000,
    refetchInterval: POST_IMAGE_STALE_MS,
    refetchIntervalInBackground: false,
  })
}

/** Upload an image to the cluster's posts-images bucket; returns the storage path. */
export async function uploadPostImage(clusterId: string, file: File): Promise<string> {
  const supabase = requireSupabase()
  const prepared = await prepareImage(file, { maxDimension: 1600 })
  const ext = (prepared.name.split('.').pop() || 'webp').toLowerCase()
  const path = `${clusterId}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('posts-images').upload(path, prepared, {
    contentType: prepared.type,
  })
  if (error) throw error
  return path
}
