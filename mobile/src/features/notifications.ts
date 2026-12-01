import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth-context'
import type { Database } from '../lib/database.types'
import { requireSupabase } from '../lib/supabase'
import { useMyClusters } from './matching'

type NotificationRow = Database['public']['Tables']['notifications']['Row']
type NotificationPrefsRow = Database['public']['Tables']['notification_prefs']['Row']
export type NotificationType = Database['public']['Enums']['notification_type']
export type MyNotification = Database['public']['Functions']['get_my_notifications']['Returns'][number]
export type NotificationPrefs = NotificationPrefsRow

/** The caller's notifications, newest first, already filtered by their prefs. Plain chat is excluded (unread lives on the cluster cards); only mentions and other events show here. Includes read history up to the 3-day retention window; Clear all empties it early. */
export function useMyNotifications(enabled = true) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  return useQuery({
    queryKey: ['notifications', userId ?? 'signed-out'],
    enabled: enabled && userId !== null,
    // Realtime INSERT invalidation (useNotificationsChannel) keeps the list
    // live. A slow background-paused poll heals a dropped realtime event
    // without waking hidden tabs; focus/reconnect refetches cover the
    // "came back" case.
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async () => {
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_my_notifications')
      if (error) throw error
      return (data ?? []) as MyNotification[]
    },
  })
}

/** Unread count after prefs filtering (header badge). Stored rows only (mentions and other events); unread chat lives on the cluster cards. */
export function useUnreadCount(enabled = true) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  return useQuery({
    queryKey: ['notifications', 'unread', userId ?? 'signed-out'],
    enabled: enabled && userId !== null,
    // Same realtime + focus/reconnect strategy as useMyNotifications, with the
    // same background-paused healing poll.
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async () => {
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_unread_notification_count')
      if (error) throw error
      return (data ?? 0) as number
    },
  })
}

export type UnreadChatCount = Database['public']['Functions']['get_unread_chat_counts']['Returns'][number]

/**
 * Per-cluster unread chat counts (one row per cluster with unread, missing
 * means 0). Single batched RPC for all clusters, capped at display time.
 * Rides the same realtime + focus/reconnect invalidations as useUnreadCount.
 */
export function useUnreadChatCounts(enabled = true) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  return useQuery({
    queryKey: ['notifications', 'unread-chat', userId ?? 'signed-out'],
    enabled: enabled && userId !== null,
    // Same realtime + focus/reconnect strategy as useUnreadCount, with the
    // same background-paused healing poll. Invalidated everywhere the unread
    // badge is bumped (mark-read mutations, prefs changes, channel bumps).
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async () => {
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_unread_chat_counts')
      if (error) throw error
      return new Map((data ?? []).map((r) => [r.cluster_id, r.unread_count] as const))
    },
  })
}

export type StaffNotificationType = 'report_new' | 'appeal_new'

export type StaffUnreadCounts = {
  reports: number
  appeals: number
}

/** Staff unread counts for the Reports/Appeals tab badges (RLS: own rows). */
export function useStaffUnreadCounts(enabled = true) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  return useQuery({
    queryKey: ['staff', 'unread', userId ?? 'signed-out'],
    enabled: enabled && userId !== null,
    // No poll: staff are few but never idle, and a 30s read per staff member is
    // a meaningful share of a free-tier request budget. Realtime INSERT
    // invalidation (useNotificationsChannel) keeps the badge live, and the
    // focus/reconnect refetches cover the "came back to the tab" case.
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async () => {
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_staff_unread_counts')
      if (error) throw error
      return (data?.[0] ?? { reports: 0, appeals: 0 }) as StaffUnreadCounts
    },
  })
}

/** Mark the caller's unread staff notifications of one type as read (RLS: own rows). */
export function useMarkStaffNotificationsRead() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (type: StaffNotificationType) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('mark_staff_notifications_read', { p_type: type })
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff', 'unread'] })
    },
  })
}

function useNotificationsQueryKeys() {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  return userId ? (['notifications', userId] as const) : null
}

/** Mark a single notification read (RLS: own row). The row stays visible as read history until it ages out. */
export function useMarkNotificationRead() {
  const queryClient = useQueryClient()
  const key = useNotificationsQueryKeys()

  return useMutation({
    mutationFn: async (notificationId: string) => {
      const supabase = requireSupabase()
      const { error } = await supabase
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('id', notificationId)
      if (error) throw error
    },
    onSuccess: () => {
      if (key) {
        void queryClient.invalidateQueries({ queryKey: key })
        void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread'] })
      }
    },
  })
}

/** Mark all of the caller's notifications read (rows stay as read history until they age out), plus chat in every cluster. */
export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async () => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('mark_all_read')
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-chat'] })
    },
  })
}

/** Permanently delete all of the caller's notifications, plus chat in every cluster. */
export function useClearAllNotifications() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async () => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('clear_all_notifications')
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-chat'] })
    },
  })
}

/**
 * Mark the caller's chat read in one cluster (advances last_read_message_at).
 * Chat unread lives on the cluster cards (useUnreadChatCounts), so advancing
 * the watermark must refresh those counts too.
 */
export function useMarkClusterRead() {
  const queryClient = useQueryClient()
  const key = useNotificationsQueryKeys()

  return useMutation({
    mutationFn: async (clusterId: string) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('mark_cluster_read', { p_cluster_id: clusterId })
      if (error) throw error
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread'] })
      void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-chat'] })
      if (key) void queryClient.invalidateQueries({ queryKey: key })
    },
  })
}

/** The caller's notification prefs across all clusters (RLS: own rows). */
export function useNotificationPrefs(enabled = true) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  return useQuery({
    queryKey: ['notification-prefs', userId ?? 'signed-out'],
    enabled: enabled && userId !== null,
    queryFn: async () => {
      if (!userId) throw new Error('Not signed in')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('notification_prefs')
        .select('*')
        .eq('user_id', userId)
      if (error) throw error
      return (data ?? []) as NotificationPrefsRow[]
    },
  })
}

export type PrefToggle =
  | 'messages'
  | 'mentions'
  | 'reactions'
  | 'votes'
  | 'meetups'
  | 'invitations'
  | 'signals'
  | 'post_comment'
  | 'post_like'

export const PREF_TOGGLES: PrefToggle[] = [
  'messages',
  'mentions',
  'reactions',
  'votes',
  'meetups',
  'invitations',
  'signals',
  'post_comment',
  'post_like',
]

export const PREF_LABELS: Record<PrefToggle, string> = {
  messages: 'Messages',
  mentions: 'Mentions',
  reactions: 'Reactions',
  votes: 'Votes & replacements',
  meetups: 'Meetups',
  invitations: 'Invitations',
  signals: 'Signals',
  post_comment: 'Comments & replies',
  post_like: 'Likes',
}

/**
 * Upsert the caller's prefs for one cluster; re-reads notifications (prefs filter the list).
 * push_muted_until sets the push-only mute expiry (null clears it); it never
 * touches the per-type toggles, so timed card mutes leave Settings intact.
 */
export function useUpsertNotificationPrefs() {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      clusterId,
      toggles,
      push_muted_until,
    }: {
      clusterId: string
      toggles: Partial<Record<PrefToggle, boolean>>
      push_muted_until?: string | null
    }) => {
      if (!userId) throw new Error('Not signed in')
      const supabase = requireSupabase()
      const { error } = await supabase
        .from('notification_prefs')
        .upsert(
          {
            user_id: userId,
            cluster_id: clusterId,
            ...toggles,
            ...(push_muted_until !== undefined ? { push_muted_until } : {}),
          },
          { onConflict: 'user_id,cluster_id' },
        )
      if (error) throw error
    },
    onMutate: async ({ clusterId, toggles, push_muted_until }) => {
      if (!userId) return
      await queryClient.cancelQueries({ queryKey: ['notification-prefs', userId] })
      const prev = queryClient.getQueryData<NotificationPrefsRow[]>(['notification-prefs', userId])
      const optimistic =
        push_muted_until !== undefined ? { ...toggles, push_muted_until } : toggles
      queryClient.setQueryData<NotificationPrefsRow[]>(['notification-prefs', userId], (cur) => {
        const base = cur ?? prev ?? []
        if (base.some((p) => p.cluster_id === clusterId)) {
          return base.map((p) => (p.cluster_id === clusterId ? { ...p, ...optimistic } : p))
        }
        return [...base, { user_id: userId, cluster_id: clusterId, ...optimistic } as NotificationPrefsRow]
      })
      return { prev }
    },
    onError: (_e, _v, ctx) => {
      if (userId && ctx) {
        queryClient.setQueryData(['notification-prefs', userId], ctx.prev)
      }
    },
    onSettled: () => {
      if (userId) {
        void queryClient.invalidateQueries({ queryKey: ['notification-prefs', userId] })
        void queryClient.invalidateQueries({ queryKey: ['notifications'] })
        void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread'] })
        void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-chat'] })
      }
    },
  })
}

/** Realtime `in` filters accept at most 100 values. */
const MAX_FILTER_VALUES = 100

/**
 * Builds the `cluster_id=in.(...)` filter for the user's clusters, or null when
 * there is nothing to subscribe to. Sorted so the filter (and the effect that
 * owns the channel) only changes when membership does.
 */
export function clusterInFilter(clusterIds: readonly string[]): string | null {
  const ids = [...new Set(clusterIds)].sort().slice(0, MAX_FILTER_VALUES)
  return ids.length ? `cluster_id=in.(${ids.join(',')})` : null
}

/**
 * Subscribes to the signed-in user's realtime channels (docs 04 §1):
 * notification INSERT bumps the badge + list; invitation INSERT refreshes the
 * Home banner. Plain chat writes no notification row and is excluded from the
 * badge (counts come from get_unread_chat_counts), so message INSERTs bump only
 * the counts or cross-cluster chat only appears on poll/focus. Mentions still
 * reach the list + badge through the notifications INSERT handler below.
 *
 * Message and post INSERTs are filtered to the user's own clusters
 * (clusterInFilter). Realtime authorizes every change against RLS once per
 * matching subscriber, so an unfiltered subscription made each insert cost an
 * RLS check for every connected user on the platform. RLS still applies on top.
 * The cluster channel resubscribes when membership changes (my-clusters is
 * invalidated by the replacement / cluster_formed notifications below).
 *
 * Chat bumps are throttled: each one runs a security-definer RPC, so a chat
 * burst would otherwise fan out a refetch per message per member. The first
 * event bumps immediately and a trailing bump runs if more arrived during the
 * 300ms window. The per-cluster channel (useClusterChannel) additionally bumps
 * viewers of that cluster; the 60s background-paused poll heals a dropped
 * event. Mount once in the app shell.
 */
export function useNotificationsChannel(userId: string | null) {
  const queryClient = useQueryClient()
  const myClusters = useMyClusters(userId !== null)
  const clusterFilter = clusterInFilter((myClusters.data ?? []).map((c) => c.cluster.id))

  useEffect(() => {
    if (!userId) return
    const supabase = requireSupabase()

    const channel = supabase
      .channel(`user:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        (payload?: { new?: { cluster_id?: unknown; type?: unknown } }) => {
          void queryClient.invalidateQueries({ queryKey: ['notifications', userId] })
          void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread'] })
          void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-chat'] })
          void queryClient.invalidateQueries({ queryKey: ['staff', 'unread'] })
          // Membership-change fan-outs (joins, leaves, activation) must bust
          // the roster cache too. Otherwise a tap on the "X joined" notice
          // lands on a profile screen reading a stale roster (staleTime 2m)
          // whenever the viewer wasn't subscribed to that cluster's channel,
          // and the new member wrongly reads as "isn't in your cluster".
          // The creator's pending-invite list goes stale the same way (an
          // accept/decline changes it), and any join grows the eligible
          // co-member pool - so bust those as well. Over-busting on
          // declines/expiries (same type, no roster change) is harmless.
          const row = payload?.new
          const changedClusterId =
            typeof row?.cluster_id === 'string' && row.cluster_id ? row.cluster_id : null
          const changedType = typeof row?.type === 'string' ? row.type : null
          if (changedClusterId && (changedType === 'replacement' || changedType === 'cluster_formed')) {
            void queryClient.invalidateQueries({ queryKey: ['cluster-members', changedClusterId] })
            void queryClient.invalidateQueries({ queryKey: ['my-clusters', userId] })
            void queryClient.invalidateQueries({ queryKey: ['created-pending-invites', changedClusterId] })
            void queryClient.invalidateQueries({ queryKey: ['eligible-comembers', userId] })
          }
        },
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'invitations', filter: `user_id=eq.${userId}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['my-invitations'] })
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId, queryClient])

  useEffect(() => {
    if (!userId || !clusterFilter) return
    const supabase = requireSupabase()

    let chatCooldown: ReturnType<typeof setTimeout> | null = null
    let chatPending = false
    const bumpChat = (payload?: { new?: { author_id?: unknown } }) => {
      // Own sends can never change our unread (author_id <> auth.uid() in the
      // counts RPC), so skip the security-definer refetch.
      if (payload?.new?.author_id === userId) return
      if (chatCooldown !== null) {
        chatPending = true
        return
      }
      void queryClient.invalidateQueries({ queryKey: ['notifications', 'unread-chat'] })
      chatCooldown = setTimeout(() => {
        chatCooldown = null
        if (chatPending) {
          chatPending = false
          bumpChat()
        }
      }, 300)
    }

    const channel = supabase
      .channel(`user-clusters:${userId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: clusterFilter }, bumpChat)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'posts', filter: clusterFilter },
        () => {
          // New posts bump the mobile Posts tab badge; own posts are excluded
          // by the count.
          void queryClient.invalidateQueries({ queryKey: ['posts', 'new-count'] })
        },
      )
      .subscribe()

    return () => {
      if (chatCooldown !== null) clearTimeout(chatCooldown)
      supabase.removeChannel(channel)
    }
  }, [userId, clusterFilter, queryClient])
}

/** Where a notification should deep-link when tapped (null = no navigation). */
export function payloadMessageId(n: MyNotification | NotificationRow): string | null {
  const payload = (n.payload ?? {}) as Record<string, unknown>
  const id = payload.message_id
  return typeof id === 'string' && id.length > 0 ? id : null
}

/** Comment id for post_comment deep links (0162 added it; legacy rows lack it). */
export function payloadCommentId(n: MyNotification | NotificationRow): string | null {
  const payload = (n.payload ?? {}) as Record<string, unknown>
  const id = payload.comment_id
  return typeof id === 'string' && id.length > 0 ? id : null
}

/** Where a notification should deep-link when tapped (null = no navigation). */
export function notificationTarget(
  n: MyNotification | NotificationRow,
): { to: string } | null {
  const clusterId = n.cluster_id
  const payload = (n.payload ?? {}) as Record<string, unknown>
  const signalId = typeof payload.signal_id === 'string' ? payload.signal_id : null
  const postId = typeof payload.post_id === 'string' ? payload.post_id : null
  const messageId = payloadMessageId(n)
  const commentId = payloadCommentId(n)

  switch (n.type) {
    case 'post_comment':
      if (postId && commentId) return { to: `/posts/${postId}?comment=${commentId}` }
      return postId ? { to: `/posts/${postId}` } : clusterId ? { to: `/cluster/${clusterId}` } : null
    case 'post_like':
      return postId ? { to: `/posts/${postId}` } : clusterId ? { to: `/cluster/${clusterId}` } : null
    case 'message':
    case 'reaction':
      if (clusterId && messageId) return { to: `/cluster/${clusterId}?message=${messageId}` }
      return clusterId ? { to: `/cluster/${clusterId}` } : null
    case 'mention':
      if (postId && commentId) return { to: `/posts/${postId}?comment=${commentId}` }
      if (postId) return { to: `/posts/${postId}` }
      if (clusterId && signalId) return { to: `/cluster/${clusterId}/signals/${signalId}` }
      if (clusterId && messageId) return { to: `/cluster/${clusterId}?message=${messageId}` }
      return clusterId ? { to: `/cluster/${clusterId}` } : null
    case 'unlocked':
      return clusterId ? { to: `/cluster/${clusterId}` } : null
    case 'signal_new':
    case 'signal_reply':
    case 'signal_status':
      return clusterId && signalId ? { to: `/cluster/${clusterId}/signals/${signalId}` } : clusterId ? { to: `/cluster/${clusterId}/signals` } : null
    case 'vote_started':
    case 'vote_result':
      return clusterId ? { to: `/cluster/${clusterId}/votes` } : null
    case 'meetup_invite':
    case 'meetup_confirmed':
    case 'meetup_reminder_24h':
    case 'meetup_reminder_15m':
    case 'meetup_starting':
      return clusterId ? { to: `/cluster/${clusterId}/meetups` } : null
    case 'replacement': {
      const newMemberId = typeof payload.new_member_id === 'string' ? payload.new_member_id : null
      if (newMemberId) {
        return clusterId ? { to: `/profile/${newMemberId}?cluster=${clusterId}` } : null
      }
      if (n.title === 'A new member has joined') {
        return clusterId ? { to: `/cluster/${clusterId}/members` } : null
      }
      return clusterId ? { to: `/cluster/${clusterId}/votes` } : null
    }
    case 'invitation_received':
      return { to: '/home' }
    case 'cluster_formed':
      return clusterId ? { to: `/cluster/${clusterId}` } : { to: '/home' }
    case 'queue_update':
      return { to: '/clusters' }
    default:
      return clusterId ? { to: `/cluster/${clusterId}` } : null
  }
}

function getTimeFormatter(): Intl.RelativeTimeFormat | null {
  try {
    return new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
  } catch {
    return null
  }
}
const timeFormatter = getTimeFormatter()

function formatRelative(value: number, unit: Intl.RelativeTimeFormatUnit): string {
  if (timeFormatter) return timeFormatter.format(value, unit)
  const abs = Math.abs(value)
  const label = unit === 'minute' ? 'min' : unit
  return abs + ' ' + label + (abs === 1 ? '' : 's') + ' ago'
}

/** Future-aware relative time, e.g. "in 3 days" or "2h ago", for due dates and expiries. */
export function timeUntil(iso: string): string {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1000)
  if (Math.abs(seconds) < 60) return seconds >= 0 ? 'due now' : 'overdue'
  const minutes = Math.round(seconds / 60)
  if (Math.abs(minutes) < 60) return formatRelative(minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (Math.abs(hours) < 48) return formatRelative(hours, 'hour')
  const days = Math.round(hours / 24)
  if (Math.abs(days) < 30) return formatRelative(days, 'day')
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

/** Compact relative time, e.g. "2h ago", for notification cards. */
export function timeAgo(iso: string): string {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 60) return 'just now'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return formatRelative(-minutes, 'minute')
  const hours = Math.round(minutes / 60)
  if (hours < 24) return formatRelative(-hours, 'hour')
  const days = Math.round(hours / 24)
  if (days < 30) return formatRelative(-days, 'day')
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
