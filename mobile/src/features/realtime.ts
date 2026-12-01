import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import { requireSupabase } from '../lib/supabase'
import type { Database } from '../lib/database.types'
type PostRealtime = Database['public']['Tables']['posts']['Row']
type PostCommentRealtime = Database['public']['Tables']['post_comments']['Row']
type PostLikeRealtime = Database['public']['Tables']['post_likes']['Row']
type CommentLikeRealtime = Database['public']['Tables']['comment_likes']['Row']

type Message = Database['public']['Tables']['messages']['Row']
type Reaction = Database['public']['Tables']['message_reactions']['Row']
type Signal = Database['public']['Tables']['signals']['Row']
type SignalReply = Database['public']['Tables']['signal_replies']['Row']
type Vote = Database['public']['Tables']['votes']['Row']


const byCreatedAsc = (a: Message, b: Message) =>
  a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)

/**
 * Route a message INSERT into the room cache. When there is no cache yet the
 * initial fetch is still in flight or failed (cold start from a push tap):
 * dropping the event would lose the message, so refetch instead.
 */
export function patchMessageInsert(
  queryClient: ReturnType<typeof useQueryClient>,
  clusterId: string,
  row: Message,
) {
  const key = ['cluster-messages', clusterId]
  if (!queryClient.getQueryData<Message[]>(key)) {
    void queryClient.invalidateQueries({ queryKey: key })
    return
  }
  queryClient.setQueryData<Message[]>(key, (cur) => {
    if (!cur || cur.some((m) => m.id === row.id)) return cur
    return [...cur, row].sort(byCreatedAsc)
  })
}

/** Route a reaction event to the query cache of the cluster its message belongs to. */
async function patchReaction(
  queryClient: ReturnType<typeof useQueryClient>,
  reaction: Reaction,
  kind: 'insert' | 'delete',
) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('messages')
    .select('cluster_id')
    .eq('id', reaction.message_id)
    .maybeSingle()
  if (error || !data) return
  queryClient.setQueryData<Reaction[]>(['cluster-reactions', data.cluster_id], (cur) => {
    if (!cur) return cur
    if (kind === 'insert') {
      const dup = cur.some(
        (r) =>
          r.message_id === reaction.message_id &&
          r.user_id === reaction.user_id &&
          r.emoji === reaction.emoji,
      )
      return dup ? cur : [...cur, reaction]
    }
    return cur.filter(
      (r) =>
        !(
          r.message_id === reaction.message_id &&
          r.user_id === reaction.user_id &&
          r.emoji === reaction.emoji
        ),
    )
  })
}

/**
 * Route a signal-reply INSERT to the caches of the cluster its signal belongs to
 * (replies carry no cluster id). Patches only caches that already exist.
 */
async function patchSignalReply(queryClient: ReturnType<typeof useQueryClient>, reply: SignalReply) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('signals')
    .select('cluster_id')
    .eq('id', reply.signal_id)
    .maybeSingle()
  if (error || !data) return
  const clusterId = data.cluster_id
  const keys: Array<[string, string, string]> = [
    ['signal-replies', clusterId, reply.signal_id],
    ['signal-replies', clusterId, 'all'],
  ]
  for (const key of keys) {
    queryClient.setQueryData<SignalReply[]>(key, (cur) => {
      if (!cur || cur.some((r) => r.id === reply.id)) return cur
      return [...cur, reply].sort((a, b) => a.created_at.localeCompare(b.created_at))
    })
  }
}

/**
 * Patch post-scoped 'many' caches (profile pages) whose key lists the given
 * post id. Patch-only-existing, like the single-cluster handlers below.
 */
function patchManyByPost<T>(
  queryClient: ReturnType<typeof useQueryClient>,
  prefix: string,
  postId: string,
  apply: (cur?: T[]) => T[] | undefined,
) {
  for (const [key] of queryClient.getQueriesData<T[]>({ queryKey: [prefix, 'many'] })) {
    if (String(key[2] ?? '').split(',').includes(postId)) {
      queryClient.setQueryData<T[]>(key, apply)
    }
  }
}

/**
 * Revalidate post-scoped 'many' count caches covering the given cluster.
 * Counts keys list cluster ids, so they match on cluster, not post.
 */
function invalidateManyByCluster(
  queryClient: ReturnType<typeof useQueryClient>,
  prefix: string,
  clusterId: string,
) {
  for (const [key] of queryClient.getQueriesData({ queryKey: [prefix, 'many'] })) {
    if (String(key[2] ?? '').split(',').includes(clusterId)) {
      void queryClient.invalidateQueries({ queryKey: key })
    }
  }
}

/**
 * Route a post-like INSERT/DELETE to the cache of the cluster its post belongs to
 * (likes carry no cluster id). Patches only caches that already exist. The Home
 * preview reads per-post ['post-likes', 'single', postId] caches, so patch those
 * too (mirrors how patchPostComment patches both comment cache keys).
 */
async function patchPostLike(
  queryClient: ReturnType<typeof useQueryClient>,
  like: PostLikeRealtime,
  kind: 'insert' | 'delete',
) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('posts')
    .select('cluster_id')
    .eq('id', like.post_id)
    .maybeSingle()
  if (error || !data) return
  const clusterId = data.cluster_id
  const apply = (cur?: PostLikeRealtime[]) => {
    if (!cur) return cur
    if (kind === 'insert') {
      const dup = cur.some((r) => r.post_id === like.post_id && r.user_id === like.user_id)
      return dup ? cur : [...cur, like]
    }
    return cur.filter((r) => !(r.post_id === like.post_id && r.user_id === like.user_id))
  }
  queryClient.setQueriesData<PostLikeRealtime[]>({ queryKey: ['post-likes', clusterId] }, apply)
  queryClient.setQueryData<PostLikeRealtime[]>(['post-likes', 'single', like.post_id], apply)
  patchManyByPost<PostLikeRealtime>(queryClient, 'post-likes', like.post_id, apply)
  void queryClient.invalidateQueries({ queryKey: ['post-counts', clusterId] })
  invalidateManyByCluster(queryClient, 'post-counts', clusterId)
}

/** Route a post-comment INSERT/UPDATE to the cache of the cluster its post belongs to. */
async function patchPostComment(
  queryClient: ReturnType<typeof useQueryClient>,
  comment: PostCommentRealtime,
  kind: 'insert' | 'update' = 'insert',
) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('posts')
    .select('cluster_id')
    .eq('id', comment.post_id)
    .maybeSingle()
  if (error || !data) return
  const clusterId = data.cluster_id
  // Feed reads ['post-comments', clusterId, 'all']; the detail page reads
  // ['post-comments', 'single', postId], so patch both to keep them in sync.
  const apply = (cur?: PostCommentRealtime[]) => {
    if (!cur) return cur
    if (kind === 'insert') {
      if (cur.some((c) => c.id === comment.id)) return cur
      return [...cur, comment].sort((a, b) => a.created_at.localeCompare(b.created_at))
    }
    return cur.map((c) => (c.id === comment.id ? comment : c))
  }
  queryClient.setQueryData<PostCommentRealtime[]>(['post-comments', clusterId, 'all'], apply)
  queryClient.setQueryData<PostCommentRealtime[]>(['post-comments', clusterId, comment.post_id], apply)
  queryClient.setQueryData<PostCommentRealtime[]>(['post-comments', 'single', comment.post_id], apply)
  patchManyByPost<PostCommentRealtime>(queryClient, 'post-comments', comment.post_id, apply)
  if (kind === 'insert') {
    void queryClient.invalidateQueries({ queryKey: ['post-counts', clusterId] })
    invalidateManyByCluster(queryClient, 'post-counts', clusterId)
  }
}

/** Route a comment-like INSERT/DELETE to the cache of the cluster its comment belongs to. */
async function patchCommentLike(
  queryClient: ReturnType<typeof useQueryClient>,
  like: CommentLikeRealtime,
  kind: 'insert' | 'delete',
) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('post_comments')
    .select('post_id, posts(cluster_id)')
    .eq('id', like.comment_id)
    .maybeSingle()
  if (error || !data) return
  const clusterId = (data.posts as { cluster_id: string } | null)?.cluster_id
  if (!clusterId) return
  queryClient.setQueryData<CommentLikeRealtime[]>(['comment-likes', clusterId], (cur) => {
    if (!cur) return cur
    if (kind === 'insert') {
      const dup = cur.some((l) => l.comment_id === like.comment_id && l.user_id === like.user_id)
      return dup ? cur : [...cur, like]
    }
    return cur.filter((l) => !(l.comment_id === like.comment_id && l.user_id === like.user_id))
  })
}

/**
 * Route a call-participant INSERT/UPDATE/DELETE to the caches of the cluster
 * its call belongs to (participants carry no cluster id).
 */
async function patchCallParticipants(
  queryClient: ReturnType<typeof useQueryClient>,
  participant: { call_id: string },
) {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('calls')
    .select('cluster_id')
    .eq('id', participant.call_id)
    .maybeSingle()
  if (error || !data) return
  const clusterId = (data as { cluster_id: string }).cluster_id
  void queryClient.invalidateQueries({ queryKey: ['active-call', clusterId] })
  void queryClient.invalidateQueries({ queryKey: ['call-participants', participant.call_id] })
}

/**
 * Subscribes to Postgres Changes for one cluster and patches the TanStack caches in
 * place (docs 04 §1 / §3). Safe to mount once per cluster shell - RLS keeps locked
 * clusters from delivering anything. Message-reaction and signal-reply events carry no
 * cluster id, so they are routed via a lookup to whatever cluster cache they belong to.
 *
  * MOBILE DIVERGENCE (pinned — do not overwrite with the web copy via sync):
 * bottom tabs keep every screen mounted, so Room and Posts can subscribe to the
 * same cluster at once. supabase-js reuses channel instances by topic and throws
 * if `.on()` is called after `subscribe()`, so subscriptions are ref-counted
 * here: the first mounter owns the channel, later ones just bump the ref.
 */
interface ClusterChannelEntry {
  refs: number
  teardown: () => void
}

const clusterChannelEntries = new Map<string, ClusterChannelEntry>()

// Backgrounds shorter than a heartbeat interval never drop the socket, so
// skip the catch-up fetch on instant app switches and only heal real sleeps.
export const FOREGROUND_HEAL_MIN_BACKGROUND_MS = 5_000

export function shouldHealOnForeground(backgroundedAt: number | null, now = Date.now()) {
  if (backgroundedAt === null) return false
  return now - backgroundedAt > FOREGROUND_HEAL_MIN_BACKGROUND_MS
}

/** Pull the room window realtime never replays after a drop (missed messages,
 * reactions, signals, votes). Used by both the subscribe-failure and the
 * foreground paths so the two heal the same keys. */
export function invalidateClusterRoomKeys(
  queryClient: ReturnType<typeof useQueryClient>,
  clusterId: string,
) {
  void queryClient.invalidateQueries({ queryKey: ['cluster-messages', clusterId] })
  void queryClient.invalidateQueries({ queryKey: ['cluster-reactions', clusterId] })
  void queryClient.invalidateQueries({ queryKey: ['cluster-signals', clusterId] })
  void queryClient.invalidateQueries({ queryKey: ['cluster-votes', clusterId] })
}

export function useClusterChannel(clusterId: string | null) {  const queryClient = useQueryClient()

  useEffect(() => {
    if (!clusterId) return
    const existing = clusterChannelEntries.get(clusterId)
    if (existing) {
      existing.refs += 1
      return () => {
        existing.refs -= 1
        if (existing.refs <= 0) {
          clusterChannelEntries.delete(clusterId)
          existing.teardown()
        }
      }
    }
    const entry: ClusterChannelEntry = { refs: 1, teardown: () => {} }
    clusterChannelEntries.set(clusterId, entry)
    const supabase = requireSupabase()

    const messagesKey = ['cluster-messages', clusterId]
    const signalsKey = ['cluster-signals', clusterId]
    const votesKey = ['cluster-votes', clusterId]
    const postsKey = ['cluster-posts', clusterId]

    // Private: only active members may join (realtime.messages policy, 0219),
    // and only the database broadcasts message_deleted.
    const channel = supabase
      .channel(`cluster:${clusterId}`, { config: { private: true } })
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          patchMessageInsert(queryClient, clusterId, payload.new as Message)
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          const row = payload.new as Message
          queryClient.setQueryData<Message[]>(messagesKey, (cur) =>
            cur ? cur.map((m) => (m.id === row.id ? row : m)) : cur,
          )
        },
      )
      .on('broadcast', { event: 'message_deleted' }, ({ payload }) => {
        // Soft-deletes never arrive as postgres_changes: the deleted row fails
        // the SELECT policy, so the server filters the event out. The database
        // broadcasts message_deleted on this private channel instead (0219).
        const id = (payload as { message_id?: unknown } | null)?.message_id
        if (typeof id === 'string') {
          queryClient.setQueryData<Message[]>(messagesKey, (cur) =>
            (cur ?? []).filter((m) => m.id !== id),
          )
        }
      })
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'message_reactions',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          void patchReaction(queryClient, payload.new as Reaction, 'insert')
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'message_reactions',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          void patchReaction(queryClient, payload.old as Reaction, 'delete')
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'signals',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          const row = payload.new as Signal
          queryClient.setQueryData<Signal[]>(signalsKey, (cur) => {
            if (!cur || cur.some((s) => s.id === row.id)) return cur
            return [row, ...cur]
          })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'signals',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          const row = payload.new as Signal
          queryClient.setQueryData<Signal[]>(signalsKey, (cur) =>
            cur ? cur.map((s) => (s.id === row.id ? row : s)) : cur,
          )
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'signal_replies',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          void patchSignalReply(queryClient, payload.new as SignalReply)
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'votes',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          const row = payload.new as Vote
          queryClient.setQueryData<Vote[]>(votesKey, (cur) => {
            if (!cur || cur.some((v) => v.id === row.id)) return cur
            return [row, ...cur]
          })
          void queryClient.invalidateQueries({ queryKey: ['vote-counts', clusterId] })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'votes',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          const row = payload.new as Vote
          queryClient.setQueryData<Vote[]>(votesKey, (cur) =>
            cur ? cur.map((v) => (v.id === row.id ? row : v)) : cur,
          )
          void queryClient.invalidateQueries({ queryKey: ['vote-counts', clusterId] })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'replacement_rounds',
          filter: `cluster_id=eq.${clusterId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['replacement-round', clusterId] })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'cluster_members',
          filter: `cluster_id=eq.${clusterId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['cluster-members', clusterId] })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'cluster_members',
          filter: `cluster_id=eq.${clusterId}`,
        },
        () => {
          // A leave sets left_at (UPDATE); refresh the count so the room reflects it live.
          void queryClient.invalidateQueries({ queryKey: ['cluster-members', clusterId] })
          // A read advances last_read_message_at; refresh any open receipt dialog
          // (its per-message read rows are the source, so invalidate those too).
          void queryClient.invalidateQueries({ queryKey: ['message-reads', clusterId] })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'replacement_rounds',
          filter: `cluster_id=eq.${clusterId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['replacement-round', clusterId] })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'posts',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          const row = payload.new as PostRealtime
          queryClient.setQueryData<PostRealtime[]>(postsKey, (cur) => {
            if (!cur || cur.some((p) => p.id === row.id)) return cur
            return [row, ...cur]
          })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'posts',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          const row = payload.new as PostRealtime
          queryClient.setQueryData<PostRealtime[]>(postsKey, (cur) =>
            cur ? cur.map((p) => (p.id === row.id ? row : p)) : cur,
          )
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'post_likes',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          void patchPostLike(queryClient, payload.new as PostLikeRealtime, 'insert')
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'post_likes',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          void patchPostLike(queryClient, payload.old as PostLikeRealtime, 'delete')
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'posts',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          const row = payload.old as PostRealtime
          queryClient.setQueryData<PostRealtime[]>(postsKey, (cur) =>
            cur ? cur.filter((p) => p.id !== row.id) : cur,
          )
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'post_comments',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          void patchPostComment(queryClient, payload.new as PostCommentRealtime)
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'post_comments',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          // Edits keep deleted_at null, so the updated row stays visible to RLS
          // and reaches this handler; a soft delete fails the SELECT policy and
          // is intentionally not delivered.
          void patchPostComment(queryClient, payload.new as PostCommentRealtime, 'update')
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'comment_likes',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          void patchCommentLike(queryClient, payload.new as CommentLikeRealtime, 'insert')
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'comment_likes',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          void patchCommentLike(queryClient, payload.old as CommentLikeRealtime, 'delete')
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'calls',
          filter: `cluster_id=eq.${clusterId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['active-call', clusterId] })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'calls',
          filter: `cluster_id=eq.${clusterId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['active-call', clusterId] })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'call_participants',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          void patchCallParticipants(queryClient, payload.new as { call_id: string })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'call_participants',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          void patchCallParticipants(queryClient, payload.new as { call_id: string })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table: 'call_participants',
          filter: `cluster_id=eq.${clusterId}`,
        },
        (payload) => {
          void patchCallParticipants(queryClient, payload.old as { call_id: string })
        },
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetups', filter: `cluster_id=eq.${clusterId}` }, () => {
        void queryClient.invalidateQueries({ queryKey: ['cluster-meetups', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['meetup-state'] })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetup_slots' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['cluster-meetups', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['meetup-state'] })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetup_votes' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['cluster-meetups', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['meetup-state'] })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetup_rsvps' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['meetup-state'] })
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetup_feedback' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['meetup-state'] })
      })
      .subscribe((status, err) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('Cluster channel subscribe failed', clusterId, status, err)
          invalidateClusterRoomKeys(queryClient, clusterId)
        }
      })

    // Sleep/wake drops the socket and realtime never replays what was missed
    // while asleep, so pull the missed window on foreground after a real
    // background (instant switches keep a live socket and need no refetch).
    let backgroundedAt: number | null = null
    const foregroundSub = AppState.addEventListener('change', (status) => {
      if (status === 'background' || status === 'inactive') {
        backgroundedAt = Date.now()
      } else if (status === 'active') {
        if (shouldHealOnForeground(backgroundedAt)) {
          invalidateClusterRoomKeys(queryClient, clusterId)
        }
        backgroundedAt = null
      }
    })

    entry.teardown = () => {
      foregroundSub.remove()
      supabase.removeChannel(channel)
    }

    return () => {
      entry.refs -= 1
      if (entry.refs <= 0) {
        clusterChannelEntries.delete(clusterId)
        entry.teardown()
      }
    }
  }, [clusterId, queryClient])
}
