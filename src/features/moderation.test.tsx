import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { requireSupabase } from '../lib/supabase'
import { useAuth } from '../app/auth-context'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import { REPORT_REASONS, blockedIds, isBlockedAuthor, isMutedAuthor, mutedIds, toggleRevealedId, useBlockUser, useDeleteAccount, useIsBlocked, useMuteUser, useMyBlocks, useMyMutes, useMyReports, useReportMember, useUnblockUser, useUnmuteUser } from './moderation'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))
vi.mock('../app/auth-context', () => ({ useAuth: vi.fn() }))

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

describe('moderation', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.c' })
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
  })

  it('exposes the canonical report reasons', () => {
    expect(REPORT_REASONS.map((r) => r.value)).toEqual([
      'harassment',
      'hate_speech',
      'spam',
      'inappropriate_content',
      'other',
    ])
  })

  it('useReportMember calls report_member and invalidates reports', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useReportMember(), { wrapper })
    result.current.mutate({
      clusterId: 'c1',
      targetUserId: 'm2',
      reason: 'harassment',
      details: 'kept pinging me',
    })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('report_member', {
      p_cluster_id: 'c1',
      p_target_user_id: 'm2',
      p_reason: 'harassment',
      p_details: 'kept pinging me',
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['reports'] })
  })

  it('useReportMember omits details when absent', async () => {
    const { result } = renderHook(() => useReportMember(), { wrapper })
    result.current.mutate({
      clusterId: 'c1',
      targetUserId: 'm2',
      reason: 'spam',
    })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('report_member', {
      p_cluster_id: 'c1',
      p_target_user_id: 'm2',
      p_reason: 'spam',
      p_details: undefined,
    })
  })

  it('useReportMember propagates an RPC error', async () => {
    mockResult.value = asError('self report')
    const { result } = renderHook(() => useReportMember(), { wrapper })
    await expect(
      result.current.mutateAsync({ clusterId: 'c1', targetUserId: 'm2', reason: 'other' }),
    ).rejects.toThrow('self report')
  })

  it('useDeleteAccount signs out and clears the cache', async () => {
    mockResult.value = { data: [], error: null }
    const client = makeSupabaseClient(mockResult)
    const signOut = vi.fn()
    client.auth = { signOut } as never
    requireSupabaseMock.mockReturnValue(client as never)
    queryClient.setQueryData(['anything'], { keep: true })
    const { result } = renderHook(() => useDeleteAccount(), { wrapper })
    result.current.mutate()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    // No stored objects: the edge function is skipped and only the RPC runs.
    expect(requireSupabaseMock.mock.results[0].value.functions.invoke).not.toHaveBeenCalled()
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('delete_my_account')
    expect(signOut).toHaveBeenCalled()
    expect(queryClient.getQueryState(['anything'])).toBeUndefined()
  })

  it('useDeleteAccount runs storage cleanup before deleting the account when objects exist', async () => {
    const invoke = vi.fn(() => Promise.resolve({ data: { ok: true, deleted: 5 }, error: null }))
    const deleteAccount = vi.fn(() => Promise.resolve({ data: null, error: null }))
    const calls: string[] = []
    const record = (name: string) => (value: unknown) => {
      calls.push(name)
      return Promise.resolve(value)
    }
    requireSupabaseMock.mockReturnValue({
      functions: { invoke: vi.fn((fn: string) => record(fn)(invoke())) },
      rpc: vi.fn((fn: string) =>
        fn === 'get_my_storage_objects'
          ? record(fn)([ { bucket: 'avatars', path: 'u1/av.png' } ])
          : record(fn)(deleteAccount()),
      ),
      auth: { signOut: vi.fn(() => Promise.resolve()) },
    } as never)

    const { result } = renderHook(() => useDeleteAccount(), { wrapper })
    result.current.mutate()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.functions.invoke).toHaveBeenCalledWith(
      'delete-account-storage',
    )
    expect(calls).toEqual([
      'get_my_storage_objects',
      'delete-account-storage',
      'delete_my_account',
    ])
  })

  it('useDeleteAccount aborts before deleting the account when cleanup reports failure', async () => {
    const deleteAccount = vi.fn(() => Promise.resolve({ data: null, error: null }))
    requireSupabaseMock.mockReturnValue({
      rpc: vi.fn((fn: string) =>
        fn === 'get_my_storage_objects'
          ? Promise.resolve({ data: [{ bucket: 'posts-images', path: 'c1/p.png' }], error: null })
          : deleteAccount(),
      ),
      functions: {
        invoke: vi.fn(() =>
          Promise.resolve({ data: { ok: false, error: 'object_still_exists' }, error: null }),
        ),
      },
      auth: { signOut: vi.fn(() => Promise.resolve()) },
    } as never)

    const { result } = renderHook(() => useDeleteAccount(), { wrapper })
    result.current.mutate()
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(String(result.current.error)).toContain('object_still_exists')
    expect(deleteAccount).not.toHaveBeenCalled()
  })

  it('useDeleteAccount aborts before deleting the account when the cleanup call fails', async () => {
    const deleteAccount = vi.fn(() => Promise.resolve({ data: null, error: null }))
    requireSupabaseMock.mockReturnValue({
      rpc: vi.fn((fn: string) =>
        fn === 'get_my_storage_objects'
          ? Promise.resolve({ data: [{ bucket: 'avatars', path: 'u1/av.png' }], error: null })
          : deleteAccount(),
      ),
      functions: {
        invoke: vi.fn(() => Promise.resolve({ data: null, error: new Error('edge down') })),
      },
      auth: { signOut: vi.fn(() => Promise.resolve()) },
    } as never)

    const { result } = renderHook(() => useDeleteAccount(), { wrapper })
    result.current.mutate()
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(String(result.current.error)).toContain('edge down')
    expect(deleteAccount).not.toHaveBeenCalled()
  })

  it('isMutedAuthor matches only muted ids', () => {
    const muted = new Set(['u2'])
    expect(isMutedAuthor(muted, 'u2')).toBe(true)
    expect(isMutedAuthor(muted, 'u3')).toBe(false)
  })

  it('useMyMutes returns muted users with profile data', async () => {
    const rows = [
      { muted_user_id: 'u2', display_name: 'Bo', avatar_url: null },
      { muted_user_id: 'u3', display_name: null, avatar_url: null },
    ]
    mockResult.value = { data: rows, error: null }
    const { result } = renderHook(() => useMyMutes(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(rows)
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_my_mutes')
  })

  it('mutedIds maps rows to an id set', () => {
    expect(mutedIds([{ muted_user_id: 'u2', display_name: 'Bo', avatar_url: null }])).toEqual(new Set(['u2']))
    expect(mutedIds(undefined)).toEqual(new Set())
  })

  it('toggleRevealedId adds then removes the id', () => {
    expect(toggleRevealedId(new Set(), 'a')).toEqual(new Set(['a']))
    expect(toggleRevealedId(new Set(['a']), 'a')).toEqual(new Set())
    expect(toggleRevealedId(new Set(['a']), 'b')).toEqual(new Set(['a', 'b']))
  })

  it('useMyMutes is disabled while signed out', () => {
    useAuthMock.mockReturnValue({ state: 'signedOut' })
    const { result } = renderHook(() => useMyMutes(), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('mute inserts and updates the cache optimistically', async () => {
    queryClient.setQueryData(['my-mutes', 'u1'], [])
    const { result } = renderHook(() => useMuteUser(), { wrapper })
    result.current.mutate({ targetUserId: 'u2', displayName: 'Bo' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryData(['my-mutes', 'u1'])).toEqual([
      { muted_user_id: 'u2', display_name: 'Bo', avatar_url: '', avatar_thumb_url: '' },
    ])
  })

  it('mute rejects self-mute without a network call', async () => {
    const { result } = renderHook(() => useMuteUser(), { wrapper })
    result.current.mutate({ targetUserId: 'u1' })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(String(result.current.error)).toContain('cannot_mute_self')
  })

  it('unmute removes the id from the cache', async () => {
    queryClient.setQueryData(
      ['my-mutes', 'u1'],
      [
        { muted_user_id: 'u2', display_name: 'Bo', avatar_url: null },
        { muted_user_id: 'u3', display_name: null, avatar_url: null },
      ],
    )
    const { result } = renderHook(() => useUnmuteUser(), { wrapper })
    result.current.mutate({ targetUserId: 'u2' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryData(['my-mutes', 'u1'])).toEqual([
      { muted_user_id: 'u3', display_name: null, avatar_url: null },
    ])
    const client = requireSupabaseMock.mock.results[0].value
    expect(client.from('user_mutes').eq).toHaveBeenCalledWith('user_id', 'u1')
    expect(client.from('user_mutes').eq).toHaveBeenCalledWith('muted_user_id', 'u2')
  })

  it('isBlockedAuthor matches only blocked ids', () => {
    const blocked = new Set(['u2'])
    expect(isBlockedAuthor(blocked, 'u2')).toBe(true)
    expect(isBlockedAuthor(blocked, 'u3')).toBe(false)
  })

  it('blockedIds maps rows to an id set', () => {
    expect(blockedIds([{ blocked_id: 'u2', display_name: 'Bo', avatar_url: null }])).toEqual(new Set(['u2']))
    expect(blockedIds(undefined)).toEqual(new Set())
  })

  it('useMyBlocks returns blocked users with profile data', async () => {
    const rows = [
      { blocked_id: 'u2', display_name: 'Bo', avatar_url: null },
      { blocked_id: 'u3', display_name: null, avatar_url: null },
    ]
    mockResult.value = { data: rows, error: null }
    const { result } = renderHook(() => useMyBlocks(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(rows)
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_my_blocks')
  })

  it('useMyBlocks is disabled while signed out', () => {
    useAuthMock.mockReturnValue({ state: 'signedOut' })
    const { result } = renderHook(() => useMyBlocks(), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('useIsBlocked reports membership from the block list', async () => {
    mockResult.value = { data: [{ blocked_id: 'u2', display_name: 'Bo', avatar_url: null }], error: null }
    const { result } = renderHook(() => useIsBlocked('u2'), { wrapper })
    await waitFor(() => expect(result.current).toBe(true))
  })

  it('block inserts and updates the cache optimistically', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    queryClient.setQueryData(['my-blocks', 'u1'], [])
    const { result } = renderHook(() => useBlockUser(), { wrapper })
    result.current.mutate({ targetUserId: 'u2', displayName: 'Bo' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryData(['my-blocks', 'u1'])).toEqual([
      { blocked_id: 'u2', display_name: 'Bo', avatar_url: '' },
    ])
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-messages'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-posts'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications'] })
  })

  it('block rejects self-block without a network call', async () => {
    const { result } = renderHook(() => useBlockUser(), { wrapper })
    result.current.mutate({ targetUserId: 'u1' })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(String(result.current.error)).toContain('cannot_block_self')
  })

  it('unblock removes the id from the cache', async () => {
    queryClient.setQueryData(
      ['my-blocks', 'u1'],
      [
        { blocked_id: 'u2', display_name: 'Bo', avatar_url: null },
        { blocked_id: 'u3', display_name: null, avatar_url: null },
      ],
    )
    const { result } = renderHook(() => useUnblockUser(), { wrapper })
    result.current.mutate({ targetUserId: 'u2' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryData(['my-blocks', 'u1'])).toEqual([
      { blocked_id: 'u3', display_name: null, avatar_url: null },
    ])
    const client = requireSupabaseMock.mock.results[0].value
    expect(client.from('user_blocks').eq).toHaveBeenCalledWith('blocker_id', 'u1')
    expect(client.from('user_blocks').eq).toHaveBeenCalledWith('blocked_id', 'u2')
  })

  it('useMyReports calls get_my_reports_v2', async () => {
    const rows = [
      {
        id: 'r1',
        cluster_id: 'c1',
        cluster_name: 'Aurora',
        target_kind: 'member',
        target_display_name: 'Bo',
        reason: 'spam',
        details: null,
        status: 'pending',
        created_at: '2026-01-01T00:00:00Z',
      },
    ]
    mockResult.value = { data: rows, error: null }
    const { result } = renderHook(() => useMyReports(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(rows)
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_my_reports_v2')
  })
})