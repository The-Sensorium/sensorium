import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useAuth } from '../app/auth-context'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  notificationTarget,
  PREF_LABELS,
  PREF_TOGGLES,
  clusterInFilter,
  timeAgo,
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

describe('notificationTarget', () => {
  const n = (type: MyNotification['type'], clusterId: string | null, signalId?: string): MyNotification =>
    ({
      id: 'n1',
      type,
      user_id: 'u1',
      cluster_id: clusterId,
      payload: signalId ? { signal_id: signalId } : {},
      read_at: null,
      created_at: null,
    }) as unknown as MyNotification

  const withPayload = (type: MyNotification['type'], clusterId: string | null, payload: Record<string, unknown>): MyNotification =>
    ({
      id: 'n1',
      type,
      user_id: 'u1',
      cluster_id: clusterId,
      payload,
      read_at: null,
      created_at: null,
    }) as unknown as MyNotification

  it('deep-links message-type notifications to the cluster', () => {
    expect(notificationTarget(n('message', 'c1'))).toEqual({ to: '/cluster/c1' })
  })

  it('deep-links mention and reaction rows to the exact message', () => {
    expect(notificationTarget(withPayload('mention', 'c1', { message_id: 'm1' }))).toEqual({
      to: '/cluster/c1?message=m1',
    })
    expect(notificationTarget(withPayload('reaction', 'c1', { message_id: 'm2', emoji: '👍' }))).toEqual({
      to: '/cluster/c1?message=m2',
    })
    expect(notificationTarget(n('mention', 'c1'))).toEqual({ to: '/cluster/c1' })
    expect(notificationTarget(withPayload('mention', 'c1', { message_id: 42 }))).toEqual({ to: '/cluster/c1' })
  })

  it('deep-links signal mentions to the signal thread', () => {
    expect(notificationTarget(withPayload('mention', 'c1', { signal_id: 'sig7' }))).toEqual({
      to: '/cluster/c1/signals/sig7',
    })
    expect(notificationTarget(withPayload('mention', null, { signal_id: 'sig7' }))).toBeNull()
  })

  it('deep-links post comments to the exact comment, likes to the post', () => {
    expect(notificationTarget(withPayload('post_comment', 'c1', { post_id: 'p1', comment_id: 'cm1' }))).toEqual({
      to: '/posts/p1?comment=cm1',
    })
    expect(notificationTarget(withPayload('post_comment', 'c1', { post_id: 'p1' }))).toEqual({ to: '/posts/p1' })
    expect(notificationTarget(withPayload('post_like', 'c1', { post_id: 'p1' }))).toEqual({ to: '/posts/p1' })
  })

  it('deep-links post comment mentions to the exact comment', () => {
    expect(notificationTarget(withPayload('mention', 'c1', { post_id: 'p1', comment_id: 'cm1' }))).toEqual({
      to: '/posts/p1?comment=cm1',
    })
    expect(notificationTarget(withPayload('mention', 'c1', { post_id: 'p1' }))).toEqual({ to: '/posts/p1' })
  })

  it('links signal_new to the signal thread when present', () => {
    expect(notificationTarget(n('signal_new', 'c1', 'sig9'))).toEqual({ to: '/cluster/c1/signals/sig9' })
    expect(notificationTarget(n('signal_new', 'c1'))).toEqual({ to: '/cluster/c1/signals' })
    expect(notificationTarget(n('signal_reply', 'c1', 'sig9'))).toEqual({ to: '/cluster/c1/signals/sig9' })
    expect(notificationTarget(n('signal_status', 'c1', 'sig9'))).toEqual({ to: '/cluster/c1/signals/sig9' })
    expect(notificationTarget(n('signal_reply', 'c1'))).toEqual({ to: '/cluster/c1/signals' })
    expect(notificationTarget(n('signal_status', null, 'sig9'))).toBeNull()
  })

  it('links vote notifications to the votes view', () => {
    expect(notificationTarget(n('vote_started', 'c1'))?.to).toContain('/votes')
  })

  it('links meetup notifications to the meetups view', () => {
    for (const type of ['meetup_invite', 'meetup_confirmed', 'meetup_reminder_24h', 'meetup_reminder_15m', 'meetup_starting'] as Array<MyNotification['type']>) {
      expect(notificationTarget(n(type, 'c1'))).toEqual({ to: '/cluster/c1/meetups' })
    }
    expect(notificationTarget(n('meetup_confirmed', null))).toBeNull()
  })

  it('links new-member-joined replacement notices to the joiner profile', () => {
    const joined = {
      ...n('replacement', 'c1'),
      title: 'A new member has joined',
      payload: { new_member_id: 'u9' },
    } as MyNotification
    expect(notificationTarget(joined)).toEqual({ to: '/profile/u9?cluster=c1' })
  })

  it('links legacy join notices without payload to members by title', () => {
    const legacy = {
      ...n('replacement', 'c1'),
      title: 'A new member has joined',
      payload: null,
    } as unknown as MyNotification
    expect(notificationTarget(legacy)).toEqual({ to: '/cluster/c1/members' })
  })

  it('keeps other replacement notices on the votes view', () => {
    const other = {
      ...n('replacement', 'c1'),
      title: 'A spot just opened',
      payload: {},
    } as unknown as MyNotification
    expect(notificationTarget(other)).toEqual({ to: '/cluster/c1/votes' })
  })

  it('links invitations and queue updates', () => {
    expect(notificationTarget(n('invitation_received', 'c1'))).toEqual({ to: '/home' })
    expect(notificationTarget(n('queue_update', 'c1'))).toEqual({ to: '/clusters' })
  })

  it('links cluster_formed directly to the open room', () => {
    expect(notificationTarget(n('cluster_formed', 'c1'))).toEqual({ to: '/cluster/c1' })
  })

  it('falls back to the cluster, or null when unmappable and clusterless', () => {
    expect(notificationTarget(n('reaction', null))).toBeNull()
    expect(notificationTarget(n('some_unknown_type' as MyNotification['type'], 'c1'))).toEqual({
      to: '/cluster/c1',
    })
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

describe('pref constants', () => {
  it('exposes the full toggle set and labels', () => {
    expect(PREF_TOGGLES).toHaveLength(9)
    expect(PREF_LABELS.votes).toBe('Votes & replacements')
    expect(PREF_LABELS.meetups).toBe('Meetups')
  })
})

describe('hooks', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    useAuthMock.mockReset()
    useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.test' } as never)
  })

  it('useMyNotifications fetches via get_my_notifications', async () => {
    mockResult.value = { data: [{ id: 'n1' }], error: null }
    const { result } = renderHook(() => useMyNotifications(), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([{ id: 'n1' }]))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_my_notifications')
  })

  it('useUnreadCount returns a count or 0', async () => {
    mockResult.value = { data: 4, error: null }
    const { result } = renderHook(() => useUnreadCount(), { wrapper })
    await waitFor(() => expect(result.current.data).toBe(4))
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
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_unread_chat_counts')
  })

  it('useUnreadChatCounts is disabled while signed out', async () => {
    useAuthMock.mockReturnValue({ state: 'signedOut' } as never)
    const { result } = renderHook(() => useUnreadChatCounts(), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useNotificationPrefs is disabled while signed out', () => {
    useAuthMock.mockReturnValue({ state: 'signedOut' } as never)
    const { result } = renderHook(() => useNotificationPrefs(), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useMarkNotificationRead marks its own row read and re-reads (row stays as history)', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkNotificationRead(), { wrapper })
    result.current.mutate('n1')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const client = requireSupabaseMock.mock.results[0].value
    expect(client.from('notifications').update).toHaveBeenCalledWith({ read_at: expect.any(String) })
    expect(client.from('notifications').eq).toHaveBeenCalledWith('id', 'n1')
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'u1'] })
  })

  it('useMarkAllNotificationsRead marks read via mark_all_read (history stays)', async () => {
    const { result } = renderHook(() => useMarkAllNotificationsRead(), { wrapper })
    result.current.mutate()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('mark_all_read')
  })

  it('useClearAllNotifications deletes via clear_all_notifications', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useClearAllNotifications(), { wrapper })
    result.current.mutate()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('clear_all_notifications')
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
  })

  it('useMarkAllNotificationsRead also refreshes per-cluster chat counts', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkAllNotificationsRead(), { wrapper })
    result.current.mutate()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
  })

  it('useMarkClusterRead advances the cluster read marker via RPC', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkClusterRead(), { wrapper })
    result.current.mutate('c1')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('mark_cluster_read', {
      p_cluster_id: 'c1',
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'u1'] })
  })

  it('useMarkClusterRead also refreshes per-cluster chat counts', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkClusterRead(), { wrapper })
    result.current.mutate('c1')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
  })

  it('useUpsertNotificationPrefs upserts with a conflict target', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useUpsertNotificationPrefs(), { wrapper })
    result.current.mutate({ clusterId: 'c1', toggles: { messages: false } })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const client = requireSupabaseMock.mock.results[0].value
    expect(client.from('notification_prefs').upsert).toHaveBeenCalledWith(
      { user_id: 'u1', cluster_id: 'c1', messages: false },
      { onConflict: 'user_id,cluster_id' },
    )
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
  })

  it('useStaffUnreadCounts reads the first row from get_staff_unread_counts', async () => {
    mockResult.value = { data: [{ reports: 3, appeals: 1 }], error: null }
    const { result } = renderHook(() => useStaffUnreadCounts(), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual({ reports: 3, appeals: 1 }))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_staff_unread_counts')
  })

  it('useMarkStaffNotificationsRead marks the type read and re-reads staff unread', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkStaffNotificationsRead(), { wrapper })
    result.current.mutate('report_new')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'mark_staff_notifications_read',
      { p_type: 'report_new' },
    )
    expect(spy).toHaveBeenCalledWith({ queryKey: ['staff', 'unread'] })
  })

  it('useMyNotifications propagates an RPC error', async () => {
    mockResult.value = asError('pg down')
    const { result } = renderHook(() => useMyNotifications(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('pg down')
  })
})

describe('useNotificationsChannel', () => {
  it('subscribes to the user channel and removes it on unmount', () => {
    const channelMock = {
      on: vi.fn(() => channelMock),
      subscribe: vi.fn(() => ({})),
    }
    const removeChannel = vi.fn()
    const client = {
      channel: vi.fn(() => channelMock),
      removeChannel,
    } as unknown as SupabaseClient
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
    expect(tables).toContain('messages')
    unmount()
    expect(removeChannel).toHaveBeenCalledTimes(2)
  })

  it('filters message and post INSERTs to the user clusters', () => {
    const channelMock = {
      on: vi.fn(() => channelMock),
      subscribe: vi.fn(() => ({})),
    }
    const client = {
      channel: vi.fn(() => channelMock),
      removeChannel: vi.fn(),
    } as unknown as SupabaseClient
    requireSupabaseMock.mockReturnValue(client)

    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    for (const table of ['messages', 'posts']) {
      const call = channelMock.on.mock.calls.find((c) => (c[1] as { table?: string }).table === table)
      expect((call![1] as { filter?: string }).filter).toBe('cluster_id=in.(c1,c2)')
    }
  })

  it('skips the cluster channel when the user has no clusters', () => {
    myClusterIds.value = []
    try {
      const channelMock = {
        on: vi.fn(() => channelMock),
        subscribe: vi.fn(() => ({})),
      }
      const client = {
        channel: vi.fn(() => channelMock),
        removeChannel: vi.fn(),
      } as unknown as SupabaseClient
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

  it('bumps notifications on notification INSERT', async () => {
    const channelMock = {
      on: vi.fn(() => channelMock),
      subscribe: vi.fn(() => ({})),
    }
    const client = {
      channel: vi.fn(() => channelMock),
      removeChannel: vi.fn(),
    } as unknown as SupabaseClient
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')

    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    const notificationCall = channelMock.on.mock.calls.find(
      (c) => (c[1] as { table?: string }).table === 'notifications',
    )
    expect(notificationCall).toBeDefined()
    ;(notificationCall![2] as () => void)()
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'u1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
    })
  })

  it('bumps only the chat counts on message INSERT (plain chat writes no row, badge excludes chat)', async () => {
    const channelMock = {
      on: vi.fn(() => channelMock),
      subscribe: vi.fn(() => ({})),
    }
    const client = {
      channel: vi.fn(() => channelMock),
      removeChannel: vi.fn(),
    } as unknown as SupabaseClient
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    spy.mockClear()

    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    const messageCall = channelMock.on.mock.calls.find(
      (c) => (c[1] as { table?: string }).table === 'messages',
    )
    expect(messageCall).toBeDefined()
    expect((messageCall![1] as { event?: string }).event).toBe('INSERT')
    ;(messageCall![2] as () => void)()
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
    })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['notifications', 'u1'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
  })

  it('ignores our own sends (they cannot change our unread)', async () => {
    const channelMock = {
      on: vi.fn(() => channelMock),
      subscribe: vi.fn(() => ({})),
    }
    const client = {
      channel: vi.fn(() => channelMock),
      removeChannel: vi.fn(),
    } as unknown as SupabaseClient
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    spy.mockClear()

    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    const messageCall = channelMock.on.mock.calls.find(
      (c) => (c[1] as { table?: string }).table === 'messages',
    )
    expect(messageCall).toBeDefined()
    ;(messageCall![2] as (payload: unknown) => void)({ new: { author_id: 'u1' } })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['notifications', 'u1'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['notifications', 'unread'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
  })

  it('bumps invitations on invitation INSERT', async () => {
    const channelMock = {
      on: vi.fn(() => channelMock),
      subscribe: vi.fn(() => ({})),
    }
    const client = {
      channel: vi.fn(() => channelMock),
      removeChannel: vi.fn(),
    } as unknown as SupabaseClient
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')

    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    const invitationCall = channelMock.on.mock.calls.find(
      (c) => (c[1] as { table?: string }).table === 'invitations',
    )
    expect(invitationCall).toBeDefined()
    ;(invitationCall![2] as () => void)()
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-invitations'] })
    })
  })

  it('bumps the Posts badge on post INSERT', async () => {
    const channelMock = {
      on: vi.fn(() => channelMock),
      subscribe: vi.fn(() => ({})),
    }
    const client = {
      channel: vi.fn(() => channelMock),
      removeChannel: vi.fn(),
    } as unknown as SupabaseClient
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    spy.mockClear()

    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    const postCall = channelMock.on.mock.calls.find(
      (c) => (c[1] as { table?: string }).table === 'posts',
    )
    expect(postCall).toBeDefined()
    expect((postCall![1] as { event?: string }).event).toBe('INSERT')
    ;(postCall![2] as () => void)()
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({ queryKey: ['posts', 'new-count'] })
    })
  })

  it('does not subscribe when there is no user', () => {
    const client = makeSupabaseClient(initialMockResult())
    const channelSpy = client.channel
    requireSupabaseMock.mockReturnValue(client as never)
    renderHook(() => useNotificationsChannel(null), { wrapper })
    expect(channelSpy).not.toHaveBeenCalled()
  })

  it('busts the roster cache on membership-change notices (join/leave/activation)', async () => {
    const channelMock = {
      on: vi.fn(() => channelMock),
      subscribe: vi.fn(() => ({})),
    }
    const client = {
      channel: vi.fn(() => channelMock),
      removeChannel: vi.fn(),
    } as unknown as SupabaseClient
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    spy.mockClear()

    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    const notificationCall = channelMock.on.mock.calls.find(
      (c) => (c[1] as { table?: string }).table === 'notifications',
    )
    expect(notificationCall).toBeDefined()
    const handler = notificationCall![2] as (payload?: unknown) => void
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
      expect(spy).toHaveBeenCalledWith({ queryKey: ['eligible-comembers', 'u1'] })
    })
  })

  it('does not bust the roster cache for non-membership notices', async () => {
    const channelMock = {
      on: vi.fn(() => channelMock),
      subscribe: vi.fn(() => ({})),
    }
    const client = {
      channel: vi.fn(() => channelMock),
      removeChannel: vi.fn(),
    } as unknown as SupabaseClient
    requireSupabaseMock.mockReturnValue(client)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    spy.mockClear()

    renderHook(() => useNotificationsChannel('u1'), { wrapper })
    const notificationCall = channelMock.on.mock.calls.find(
      (c) => (c[1] as { table?: string }).table === 'notifications',
    )
    expect(notificationCall).toBeDefined()
    const handler = notificationCall![2] as (payload?: unknown) => void
    handler({ new: { cluster_id: 'c1', type: 'mention' } })
    handler({ new: { cluster_id: null, type: 'replacement' } })
    handler()
    await waitFor(() => {
      expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'u1'] })
    })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['cluster-members', 'c1'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['my-clusters', 'u1'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['created-pending-invites', 'c1'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['eligible-comembers', 'u1'] })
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
    expect(clusterInFilter(ids)!.split(',')).toHaveLength(100)
  })
})
