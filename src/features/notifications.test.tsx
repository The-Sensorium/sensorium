import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useAuth } from '../app/auth-context'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import {
  clusterInFilter,
  notificationTarget,
  payloadCommentId,
  payloadMessageId,
  PREF_LABELS,
  PREF_TOGGLES,
  timeAgo,
  timeUntil,
  useClearAllNotifications,
  useMarkAllNotificationsRead,
  useMarkClusterRead,
  useMarkNotificationRead,
  useMarkStaffNotificationsRead,
  useMyNotifications,
  useNotificationPrefs,
  useNotificationsChannel,
  useStaffUnreadCounts,
  useUnreadChatCounts,
  useUpsertNotificationPrefs,
  useUnreadCount,
} from './notifications'
import type { MyNotification } from './notifications'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))
const myClusterIds = vi.hoisted(() => ({ value: ['c2', 'c1'] as string[] }))
vi.mock('./matching', () => ({
  useMyClusters: () => ({ data: myClusterIds.value.map((id) => ({ cluster: { id } })) }),
}))
vi.mock('../app/auth-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../app/auth-context')>()
  return {
    ...actual,
    useAuth: vi.fn(() => ({ state: 'signedIn', userId: 'u1', email: 'a@b.test' })),
  }
})

const requireSupabaseMock = vi.mocked(requireSupabase)
const useAuthMock = vi.mocked(useAuth)

let mockResult: { value: MockSupabaseResult }
let queryClient: QueryClient

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
}

function wrapper({ children }: { children?: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

function signedIn() {
  useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.test' } as never)
}

function signedOut() {
  useAuthMock.mockReturnValue({ state: 'signedOut' } as never)
}

function notification(
  type: MyNotification['type'],
  clusterId: string | null,
  payload: Record<string, unknown> | null = {},
  title: string | null = null,
): MyNotification {
  return {
    id: 'n1',
    type,
    user_id: 'u1',
    cluster_id: clusterId,
    payload,
    title,
    read_at: null,
    created_at: null,
  } as unknown as MyNotification
}

interface ChannelMock {
  on: ReturnType<typeof vi.fn>
  subscribe: ReturnType<typeof vi.fn>
}

function channelClient() {
  const channelMock: ChannelMock = {
    on: vi.fn(() => channelMock),
    subscribe: vi.fn(() => ({})),
  }
  const removeChannel = vi.fn()
  const client = {
    channel: vi.fn(() => channelMock),
    removeChannel,
  } as unknown as SupabaseClient
  return { client, channelMock, removeChannel }
}

function eventHandler(channelMock: ChannelMock, table: string): (payload?: unknown) => void {
  const call = channelMock.on.mock.calls.find(
    ([kind, config]) =>
      kind === 'postgres_changes' && (config as { table?: string }).table === table,
  )
  if (!call) throw new Error(`No handler for ${table}`)
  return call[2] as (payload?: unknown) => void
}

describe('notificationTarget', () => {
  it('deep-links message-type notifications to the cluster', () => {
    expect(notificationTarget(notification('message', 'c1'))).toEqual({ to: '/cluster/c1' })
  })

  it('deep-links message and reaction rows to the exact message', () => {
    expect(notificationTarget(notification('message', 'c1', { message_id: 'm1' }))).toEqual({
      to: '/cluster/c1?message=m1',
    })
    expect(notificationTarget(notification('reaction', 'c1', { message_id: 'm2' }))).toEqual({
      to: '/cluster/c1?message=m2',
    })
    expect(notificationTarget(notification('reaction', 'c1'))).toEqual({ to: '/cluster/c1' })
    expect(notificationTarget(notification('reaction', null, { message_id: 'm2' }))).toBeNull()
  })

  it('deep-links signal mentions to the signal thread', () => {
    expect(notificationTarget(notification('mention', 'c1', { signal_id: 'sig7' }))).toEqual({
      to: '/cluster/c1/signals/sig7',
    })
    expect(notificationTarget(notification('mention', null, { signal_id: 'sig7' }))).toBeNull()
  })

  it('deep-links message mentions to the message and falls back to the cluster', () => {
    expect(notificationTarget(notification('mention', 'c1', { message_id: 'm4' }))).toEqual({
      to: '/cluster/c1?message=m4',
    })
    expect(notificationTarget(notification('mention', 'c1'))).toEqual({ to: '/cluster/c1' })
    expect(notificationTarget(notification('mention', 'c1', { message_id: 42 }))).toEqual({
      to: '/cluster/c1',
    })
  })

  it('deep-links post comments to the exact comment, likes to the post', () => {
    expect(
      notificationTarget(notification('post_comment', 'c1', { post_id: 'p1', comment_id: 'cm1' })),
    ).toEqual({ to: '/posts/p1?comment=cm1' })
    expect(notificationTarget(notification('post_comment', 'c1', { post_id: 'p1' }))).toEqual({
      to: '/posts/p1',
    })
    expect(notificationTarget(notification('post_like', 'c1', { post_id: 'p1' }))).toEqual({
      to: '/posts/p1',
    })
  })

  it('falls back to the cluster or null for post notifications without a post id', () => {
    expect(notificationTarget(notification('post_like', 'c1'))).toEqual({ to: '/cluster/c1' })
    expect(notificationTarget(notification('post_comment', 'c1'))).toEqual({ to: '/cluster/c1' })
    expect(notificationTarget(notification('post_like', null, {}))).toBeNull()
    expect(notificationTarget(notification('post_comment', null, {}))).toBeNull()
  })

  it('deep-links post mention variants', () => {
    expect(
      notificationTarget(notification('mention', 'c1', { post_id: 'p1', comment_id: 'cm1' })),
    ).toEqual({ to: '/posts/p1?comment=cm1' })
    expect(notificationTarget(notification('mention', 'c1', { post_id: 'p1' }))).toEqual({
      to: '/posts/p1',
    })
  })

  it('links signal notifications to the thread or the signals list', () => {
    expect(notificationTarget(notification('signal_new', 'c1', { signal_id: 'sig9' }))).toEqual({
      to: '/cluster/c1/signals/sig9',
    })
    expect(notificationTarget(notification('signal_new', 'c1'))).toEqual({
      to: '/cluster/c1/signals',
    })
    expect(notificationTarget(notification('signal_reply', 'c1', { signal_id: 'sig9' }))).toEqual({
      to: '/cluster/c1/signals/sig9',
    })
    expect(notificationTarget(notification('signal_status', 'c1', { signal_id: 'sig9' }))).toEqual({
      to: '/cluster/c1/signals/sig9',
    })
    expect(notificationTarget(notification('signal_reply', 'c1'))).toEqual({
      to: '/cluster/c1/signals',
    })
    expect(notificationTarget(notification('signal_status', null, { signal_id: 'sig9' }))).toBeNull()
  })

  it('links vote notifications to the votes view', () => {
    expect(notificationTarget(notification('vote_started', 'c1'))).toEqual({
      to: '/cluster/c1/votes',
    })
    expect(notificationTarget(notification('vote_result', 'c1'))).toEqual({
      to: '/cluster/c1/votes',
    })
    expect(notificationTarget(notification('vote_result', null))).toBeNull()
  })

  it('links meetup notifications to the meetups view', () => {
    for (const type of [
      'meetup_invite',
      'meetup_confirmed',
      'meetup_reminder_24h',
      'meetup_reminder_15m',
      'meetup_starting',
    ] as Array<MyNotification['type']>) {
      expect(notificationTarget(notification(type, 'c1'))).toEqual({ to: '/cluster/c1/meetups' })
    }
    expect(notificationTarget(notification('meetup_confirmed', null))).toBeNull()
  })

  it('links new-member-joined replacement notices to the joiner profile', () => {
    expect(
      notificationTarget(
        notification('replacement', 'c1', { new_member_id: 'u9' }, 'A new member has joined'),
      ),
    ).toEqual({ to: '/profile/u9?cluster=c1' })
    expect(notificationTarget(notification('replacement', null, { new_member_id: 'u9' }))).toBeNull()
  })

  it('links legacy join notices without a payload to members by title', () => {
    expect(
      notificationTarget(notification('replacement', 'c1', null, 'A new member has joined')),
    ).toEqual({ to: '/cluster/c1/members' })
  })

  it('keeps other replacement notices on the votes view', () => {
    expect(notificationTarget(notification('replacement', 'c1', {}, 'A spot just opened'))).toEqual({
      to: '/cluster/c1/votes',
    })
    expect(notificationTarget(notification('replacement', null, {}, 'A spot just opened'))).toBeNull()
  })

  it('links invitations and queue updates', () => {
    expect(notificationTarget(notification('invitation_received', 'c1'))).toEqual({ to: '/home' })
    expect(notificationTarget(notification('queue_update', 'c1'))).toEqual({ to: '/clusters' })
    expect(notificationTarget(notification('queue_update', null))).toEqual({ to: '/clusters' })
  })

  it('links unlocked notifications to the cluster', () => {
    expect(notificationTarget(notification('unlocked', 'c1'))).toEqual({ to: '/cluster/c1' })
    expect(notificationTarget(notification('unlocked', null))).toBeNull()
  })

  it('links cluster_formed directly to the open room, else home', () => {
    expect(notificationTarget(notification('cluster_formed', 'c1'))).toEqual({ to: '/cluster/c1' })
    expect(notificationTarget(notification('cluster_formed', null))).toEqual({ to: '/home' })
  })

  it('falls back to the cluster, or null when unmappable and clusterless', () => {
    expect(notificationTarget(notification('moderation_notice', 'c1'))).toEqual({
      to: '/cluster/c1',
    })
    expect(notificationTarget(notification('moderation_notice', null))).toBeNull()
    expect(
      notificationTarget(notification('some_unknown_type' as MyNotification['type'], 'c1')),
    ).toEqual({ to: '/cluster/c1' })
    expect(
      notificationTarget(notification('some_unknown_type' as MyNotification['type'], null)),
    ).toBeNull()
  })
})

describe('payload helpers', () => {
  it('extracts a non-empty message id', () => {
    expect(payloadMessageId(notification('message', 'c1', { message_id: 'm1' }))).toBe('m1')
    expect(payloadMessageId(notification('message', 'c1', { message_id: '' }))).toBeNull()
    expect(payloadMessageId(notification('message', 'c1', { message_id: 7 }))).toBeNull()
    expect(payloadMessageId(notification('message', 'c1', null))).toBeNull()
  })

  it('extracts a non-empty comment id (legacy rows lack it)', () => {
    expect(payloadCommentId(notification('post_comment', 'c1', { comment_id: 'cm1' }))).toBe('cm1')
    expect(payloadCommentId(notification('post_comment', 'c1', { comment_id: '' }))).toBeNull()
    expect(payloadCommentId(notification('post_comment', 'c1', { comment_id: false }))).toBeNull()
    expect(payloadCommentId(notification('post_comment', 'c1', null))).toBeNull()
  })
})

describe('timeAgo', () => {
  it('says just now for under a minute', () => {
    expect(timeAgo(new Date(Date.now() - 5_000).toISOString())).toBe('just now')
  })

  it('renders relative minutes, hours, and days', () => {
    expect(timeAgo(new Date(Date.now() - 10 * 60_000).toISOString())).toContain('10')
    expect(timeAgo(new Date(Date.now() - 3 * 3_600_000).toISOString())).toContain('3')
    expect(timeAgo(new Date(Date.now() - 12 * 86_400_000).toISOString())).toContain('12')
  })

  it('falls back to a calendar date beyond a month', () => {
    const out = timeAgo(new Date(Date.now() - 40 * 86_400_000).toISOString())
    expect(out).not.toBe('just now')
    expect(out).not.toMatch(/minute|hour|day/)
  })
})

describe('timeUntil', () => {
  it('treats the next minute as due now and the last minute as overdue', () => {
    expect(timeUntil(new Date(Date.now() + 30_000).toISOString())).toBe('due now')
    expect(timeUntil(new Date(Date.now() - 30_000).toISOString())).toBe('overdue')
  })

  it('renders future minutes, hours, and days', () => {
    expect(timeUntil(new Date(Date.now() + 10 * 60_000).toISOString())).toContain('10')
    expect(timeUntil(new Date(Date.now() - 10 * 60_000).toISOString())).toContain('10')
    expect(timeUntil(new Date(Date.now() + 3 * 3_600_000).toISOString())).toContain('3')
    expect(timeUntil(new Date(Date.now() + 2 * 86_400_000).toISOString())).toContain('2')
  })

  it('falls back to a calendar date beyond a month', () => {
    const out = timeUntil(new Date(Date.now() + 40 * 86_400_000).toISOString())
    expect(out).not.toMatch(/minute|hour|day|due now|overdue/)
  })
})

describe('pref constants', () => {
  it('exposes the full toggle set and labels', () => {
    expect(PREF_TOGGLES).toHaveLength(9)
    expect(PREF_TOGGLES).toContain('post_like')
    expect(PREF_LABELS.votes).toBe('Votes & replacements')
    expect(PREF_LABELS.meetups).toBe('Meetups')
    expect(PREF_LABELS.post_comment).toBe('Comments & replies')
    for (const toggle of PREF_TOGGLES) expect(PREF_LABELS[toggle]).toBeTruthy()
  })
})

describe('hooks', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    useAuthMock.mockReset()
    signedIn()
  })

  it('useMyNotifications fetches via get_my_notifications', async () => {
    mockResult.value = { data: [{ id: 'n1' }], error: null }
    const { result } = renderHook(() => useMyNotifications(), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([{ id: 'n1' }]))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'get_my_notifications',
    )
  })

  it('useMyNotifications propagates an RPC error', async () => {
    mockResult.value = asError('pg down')
    const { result } = renderHook(() => useMyNotifications(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('pg down')
  })

  it('useMyNotifications honours the enabled flag', () => {
    const { result } = renderHook(() => useMyNotifications(false), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useMyNotifications is disabled while signed out', () => {
    signedOut()
    const { result } = renderHook(() => useMyNotifications(), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useUnreadCount returns the RPC count or 0', async () => {
    mockResult.value = { data: 4, error: null }
    const first = renderHook(() => useUnreadCount(), { wrapper })
    await waitFor(() => expect(first.result.current.data).toBe(4))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'get_unread_notification_count',
    )
    first.unmount()

    queryClient = makeQueryClient()
    mockResult.value = { data: null, error: null }
    const second = renderHook(() => useUnreadCount(), { wrapper })
    await waitFor(() => expect(second.result.current.data).toBe(0))
  })

  it('useUnreadCount propagates an RPC error', async () => {
    mockResult.value = asError('no badge')
    const { result } = renderHook(() => useUnreadCount(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('no badge')
  })

  it('useUnreadCount honours the enabled flag', () => {
    const { result } = renderHook(() => useUnreadCount(false), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('useUnreadChatCounts fetches per-cluster counts via get_unread_chat_counts', async () => {
    mockResult.value = {
      data: [
        { cluster_id: 'c1', unread_count: 3 },
        { cluster_id: 'c2', unread_count: 1 },
      ],
      error: null,
    }
    const { result } = renderHook(() => useUnreadChatCounts(), { wrapper })
    await waitFor(() => expect(result.current.data?.get('c1')).toBe(3))
    expect(result.current.data?.get('c2')).toBe(1)
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'get_unread_chat_counts',
    )
  })

  it('useUnreadChatCounts returns an empty map for no rows', async () => {
    const { result } = renderHook(() => useUnreadChatCounts(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.size).toBe(0)
  })

  it('useUnreadChatCounts propagates an RPC error', async () => {
    mockResult.value = asError('chat down')
    const { result } = renderHook(() => useUnreadChatCounts(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('chat down')
  })

  it('useUnreadChatCounts is disabled while signed out or when disabled', () => {
    signedOut()
    const { result } = renderHook(() => useUnreadChatCounts(), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useStaffUnreadCounts reads the first row from get_staff_unread_counts', async () => {
    mockResult.value = { data: [{ reports: 3, appeals: 1 }], error: null }
    const { result } = renderHook(() => useStaffUnreadCounts(), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual({ reports: 3, appeals: 1 }))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'get_staff_unread_counts',
    )
  })

  it('useStaffUnreadCounts defaults to zero counts when no rows exist', async () => {
    const { result } = renderHook(() => useStaffUnreadCounts(), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual({ reports: 0, appeals: 0 }))
  })

  it('useStaffUnreadCounts propagates an RPC error', async () => {
    mockResult.value = asError('staff down')
    const { result } = renderHook(() => useStaffUnreadCounts(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('staff down')
  })

  it('useStaffUnreadCounts is disabled while signed out', () => {
    signedOut()
    const { result } = renderHook(() => useStaffUnreadCounts(), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('useMarkNotificationRead marks its own row read and re-reads (row stays as history)', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkNotificationRead(), { wrapper })
    await result.current.mutateAsync('n1')
    const client = requireSupabaseMock.mock.results[0].value
    expect(client.from('notifications').update).toHaveBeenCalledWith({
      read_at: expect.any(String),
    })
    expect(client.from('notifications').eq).toHaveBeenCalledWith('id', 'n1')
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'u1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
  })

  it('useMarkNotificationRead propagates an update error', async () => {
    mockResult.value = asError('read failed')
    const { result } = renderHook(() => useMarkNotificationRead(), { wrapper })
    await expect(result.current.mutateAsync('n1')).rejects.toThrow('read failed')
  })

  it('useMarkNotificationRead skips invalidation while signed out', async () => {
    signedOut()
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkNotificationRead(), { wrapper })
    await result.current.mutateAsync('n1')
    expect(spy).not.toHaveBeenCalled()
  })

  it('useMarkAllNotificationsRead marks read via mark_all_read and refreshes every badge', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkAllNotificationsRead(), { wrapper })
    await result.current.mutateAsync()
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('mark_all_read')
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
  })

  it('useMarkAllNotificationsRead propagates an RPC error', async () => {
    mockResult.value = asError('mark all failed')
    const { result } = renderHook(() => useMarkAllNotificationsRead(), { wrapper })
    await expect(result.current.mutateAsync()).rejects.toThrow('mark all failed')
  })

  it('useClearAllNotifications deletes via clear_all_notifications', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useClearAllNotifications(), { wrapper })
    await result.current.mutateAsync()
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'clear_all_notifications',
    )
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
  })

  it('useClearAllNotifications propagates an RPC error', async () => {
    mockResult.value = asError('clear failed')
    const { result } = renderHook(() => useClearAllNotifications(), { wrapper })
    await expect(result.current.mutateAsync()).rejects.toThrow('clear failed')
  })

  it('useMarkClusterRead advances the cluster read marker via RPC', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkClusterRead(), { wrapper })
    await result.current.mutateAsync('c1')
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'mark_cluster_read',
      { p_cluster_id: 'c1' },
    )
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'u1'] })
  })

  it('useMarkClusterRead skips the list key while signed out', async () => {
    signedOut()
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkClusterRead(), { wrapper })
    await result.current.mutateAsync('c1')
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['notifications', 'u1'] })
  })

  it('useMarkClusterRead propagates an RPC error', async () => {
    mockResult.value = asError('mark cluster failed')
    const { result } = renderHook(() => useMarkClusterRead(), { wrapper })
    await expect(result.current.mutateAsync('c1')).rejects.toThrow('mark cluster failed')
  })

  it('useNotificationPrefs selects the caller own prefs', async () => {
    const rows = [{ user_id: 'u1', cluster_id: 'c1', messages: true }]
    mockResult.value = { data: rows, error: null }
    const { result } = renderHook(() => useNotificationPrefs(), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual(rows))
    const client = requireSupabaseMock.mock.results[0].value
    expect(client.from).toHaveBeenCalledWith('notification_prefs')
    expect(client.from('notification_prefs').select).toHaveBeenCalledWith('*')
    expect(client.from('notification_prefs').eq).toHaveBeenCalledWith('user_id', 'u1')
  })

  it('useNotificationPrefs propagates a query error', async () => {
    mockResult.value = asError('prefs down')
    const { result } = renderHook(() => useNotificationPrefs(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('prefs down')
  })

  it('useNotificationPrefs is disabled while signed out or when disabled', () => {
    signedOut()
    const first = renderHook(() => useNotificationPrefs(), { wrapper })
    expect(first.result.current.fetchStatus).toBe('idle')

    signedIn()
    const second = renderHook(() => useNotificationPrefs(false), { wrapper })
    expect(second.result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useUpsertNotificationPrefs upserts with a conflict target and no mute when omitted', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useUpsertNotificationPrefs(), { wrapper })
    await result.current.mutateAsync({ clusterId: 'c1', toggles: { messages: false } })
    const client = requireSupabaseMock.mock.results[0].value
    const payload = client.from('notification_prefs').upsert.mock.calls[0][0] as Record<
      string,
      unknown
    >
    expect(payload).toEqual({ user_id: 'u1', cluster_id: 'c1', messages: false })
    expect('push_muted_until' in payload).toBe(false)
    expect(client.from('notification_prefs').upsert).toHaveBeenCalledWith(payload, {
      onConflict: 'user_id,cluster_id',
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notification-prefs', 'u1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
  })

  it('useUpsertNotificationPrefs optimistically updates an existing pref row', async () => {
    queryClient.setQueryData(['notification-prefs', 'u1'], [
      { user_id: 'u1', cluster_id: 'c1', messages: true },
      { user_id: 'u1', cluster_id: 'c2', messages: true },
    ])
    const { result } = renderHook(() => useUpsertNotificationPrefs(), { wrapper })
    await result.current.mutateAsync({
      clusterId: 'c1',
      toggles: { messages: false },
      push_muted_until: '2026-02-01T00:00:00Z',
    })
    expect(queryClient.getQueryData(['notification-prefs', 'u1'])).toEqual([
      { user_id: 'u1', cluster_id: 'c1', messages: false, push_muted_until: '2026-02-01T00:00:00Z' },
      { user_id: 'u1', cluster_id: 'c2', messages: true },
    ])
    expect(
      requireSupabaseMock.mock.results[0].value.from('notification_prefs').upsert,
    ).toHaveBeenCalledWith(
      {
        user_id: 'u1',
        cluster_id: 'c1',
        messages: false,
        push_muted_until: '2026-02-01T00:00:00Z',
      },
      { onConflict: 'user_id,cluster_id' },
    )
  })

  it('useUpsertNotificationPrefs inserts a new pref row into an empty cache', async () => {
    const { result } = renderHook(() => useUpsertNotificationPrefs(), { wrapper })
    await result.current.mutateAsync({ clusterId: 'c1', toggles: { votes: false } })
    expect(queryClient.getQueryData(['notification-prefs', 'u1'])).toEqual([
      { user_id: 'u1', cluster_id: 'c1', votes: false },
    ])
  })

  it('useUpsertNotificationPrefs rolls the cache back on failure', async () => {
    const previous = [{ user_id: 'u1', cluster_id: 'c1', messages: true }]
    queryClient.setQueryData(['notification-prefs', 'u1'], previous)
    mockResult.value = asError('upsert failed')
    const { result } = renderHook(() => useUpsertNotificationPrefs(), { wrapper })
    await expect(
      result.current.mutateAsync({ clusterId: 'c1', toggles: { messages: false } }),
    ).rejects.toThrow('upsert failed')
    expect(queryClient.getQueryData(['notification-prefs', 'u1'])).toEqual(previous)
  })

  it('useUpsertNotificationPrefs rejects while signed out', async () => {
    signedOut()
    const { result } = renderHook(() => useUpsertNotificationPrefs(), { wrapper })
    await expect(
      result.current.mutateAsync({ clusterId: 'c1', toggles: { messages: false } }),
    ).rejects.toThrow('Not signed in')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useMarkStaffNotificationsRead marks the type read and re-reads staff unread', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkStaffNotificationsRead(), { wrapper })
    await result.current.mutateAsync('report_new')
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'mark_staff_notifications_read',
      { p_type: 'report_new' },
    )
    expect(spy).toHaveBeenCalledWith({ queryKey: ['staff', 'unread'] })
  })

  it('useMarkStaffNotificationsRead propagates an RPC error', async () => {
    mockResult.value = asError('staff mark failed')
    const { result } = renderHook(() => useMarkStaffNotificationsRead(), { wrapper })
    await expect(result.current.mutateAsync('appeal_new')).rejects.toThrow('staff mark failed')
  })
})

describe('useNotificationsChannel', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    useAuthMock.mockReset()
    signedIn()
  })

  it('subscribes to both user channels and removes them on unmount', () => {
    const { client, channelMock, removeChannel } = channelClient()
    requireSupabaseMock.mockReturnValue(client)
    const { unmount } = renderHook(() => useNotificationsChannel('u1'), { wrapper })
    expect(client.channel).toHaveBeenCalledWith('user:u1')
    expect(client.channel).toHaveBeenCalledWith('user-clusters:u1')
    expect(channelMock.subscribe).toHaveBeenCalledTimes(2)
    expect(channelMock.on).toHaveBeenCalledWith(
      'postgres_changes',
      expect.objectContaining({ table: 'notifications' }),
      expect.any(Function),
    )
    expect(channelMock.on).toHaveBeenCalledWith(
      'postgres_changes',
      expect.objectContaining({ table: 'invitations' }),
      expect.any(Function),
    )
    const tables = channelMock.on.mock.calls.map((c) => (c[1] as { table?: string }).table)
    expect(tables).toEqual(expect.arrayContaining(['notifications', 'invitations', 'messages', 'posts']))
    unmount()
    expect(removeChannel).toHaveBeenCalledTimes(2)
  })

  it('filters message and post INSERTs to the user clusters', () => {
    const { client, channelMock } = channelClient()
    requireSupabaseMock.mockReturnValue(client)
    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    for (const table of ['messages', 'posts']) {
      const call = channelMock.on.mock.calls.find(
        (c) => (c[1] as { table?: string }).table === table,
      )
      expect((call![1] as { filter?: string }).filter).toBe('cluster_id=in.(c1,c2)')
      expect((call![1] as { event?: string }).event).toBe('INSERT')
    }
  })

  it('skips the cluster channel when the user has no clusters', () => {
    myClusterIds.value = []
    try {
      const { client, channelMock } = channelClient()
      requireSupabaseMock.mockReturnValue(client)
      renderHook(() => useNotificationsChannel('u1'), { wrapper })
      expect(client.channel).toHaveBeenCalledTimes(1)
      const tables = channelMock.on.mock.calls.map((c) => (c[1] as { table?: string }).table)
      expect(tables).not.toContain('messages')
      expect(tables).not.toContain('posts')
    } finally {
      myClusterIds.value = ['c2', 'c1']
    }
  })

  it('does not subscribe when there is no user', () => {
    const { client } = channelClient()
    const channelSpy = client.channel as unknown as ReturnType<typeof vi.fn>
    requireSupabaseMock.mockReturnValue(client)
    renderHook(() => useNotificationsChannel(null), { wrapper })
    expect(channelSpy).not.toHaveBeenCalled()
  })

  it('bumps every notification badge on a notification INSERT', async () => {
    const { client, channelMock } = channelClient()
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    const handler = eventHandler(channelMock, 'notifications')
    handler({ new: { cluster_id: 'c1', type: 'mention' } })
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'u1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['staff', 'unread'] })
    })
  })

  it('busts the roster cache on membership-change notices', async () => {
    const { client, channelMock } = channelClient()
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    spy.mockClear()
    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    const handler = eventHandler(channelMock, 'notifications')
    handler({ new: { cluster_id: 'c1', type: 'replacement' } })
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-members', 'c1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-clusters', 'u1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['created-pending-invites', 'c1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['eligible-comembers', 'u1'] })
    })
    handler({ new: { cluster_id: 'c1', type: 'cluster_formed' } })
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-members', 'c1'] })
    })
  })

  it('does not bust the roster cache for non-membership notices', async () => {
    const { client, channelMock } = channelClient()
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    spy.mockClear()
    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    const handler = eventHandler(channelMock, 'notifications')
    handler({ new: { cluster_id: 'c1', type: 'mention' } })
    handler({ new: { cluster_id: null, type: 'replacement' } })
    handler({ new: { type: 'replacement' } })
    handler()
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'u1'] })
    })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['cluster-members', 'c1'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['my-clusters', 'u1'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['created-pending-invites', 'c1'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['eligible-comembers', 'u1'] })
  })

  it('bumps only the chat counts on a message INSERT (plain chat writes no row)', async () => {
    const { client, channelMock } = channelClient()
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    spy.mockClear()
    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    eventHandler(channelMock, 'messages')()
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
    })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['notifications', 'u1'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
  })

  it('ignores our own sends (they cannot change our unread)', () => {
    const { client, channelMock } = channelClient()
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    spy.mockClear()
    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    eventHandler(channelMock, 'messages')({ new: { author_id: 'u1' } })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
  })

  it('throttles chat bumps to one leading and one trailing refresh', () => {
    vi.useFakeTimers()
    try {
      const { client, channelMock } = channelClient()
      requireSupabaseMock.mockReturnValue(client)
      const { unmount } = renderHook(() => useNotificationsChannel('u1'), { wrapper })
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      spy.mockClear()
      const handler = eventHandler(channelMock, 'messages')
      act(() => {
        handler({ new: { author_id: 'u2' } })
      })
      expect(spy).toHaveBeenCalledTimes(1)
      act(() => {
        handler({ new: { author_id: 'u3' } })
      })
      expect(spy).toHaveBeenCalledTimes(1)
      act(() => {
        vi.advanceTimersByTime(300)
      })
      expect(spy).toHaveBeenCalledTimes(2)
      unmount()
      act(() => {
        vi.advanceTimersByTime(600)
      })
      expect(spy).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('bumps invitations on invitation INSERT', async () => {
    const { client, channelMock } = channelClient()
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    eventHandler(channelMock, 'invitations')()
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-invitations'] })
    })
  })

  it('bumps the Posts badge on post INSERT', async () => {
    const { client, channelMock } = channelClient()
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    spy.mockClear()
    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    eventHandler(channelMock, 'posts')()
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({ queryKey: ['posts', 'new-count'] })
    })
  })
})

describe('clusterInFilter', () => {
  it('builds a sorted, de-duplicated in filter', () => {
    expect(clusterInFilter(['b', 'a', 'b'])).toBe('cluster_id=in.(a,b)')
  })

  it('returns null for no clusters', () => {
    expect(clusterInFilter([])).toBeNull()
  })

  it('caps the filter at 100 values', () => {
    const ids = Array.from({ length: 150 }, (_, i) => String(i).padStart(3, '0'))
    const filter = clusterInFilter(ids)!
    expect(filter.startsWith('cluster_id=in.(000,')).toBe(true)
    expect(filter.endsWith(',099)')).toBe(true)
    expect(filter).not.toContain('100')
    expect(filter.split(',')).toHaveLength(100)
  })
})
