import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useAuth } from '../app/auth-context'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import {
  REPORT_REASONS,
  blockedIds,
  isBlockedAuthor,
  isMutedAuthor,
  mutedIds,
  toggleRevealedId,
  useBlockUser,
  useDeleteAccount,
  useIsBlocked,
  useIsMuted,
  useMuteUser,
  useMyBlocks,
  useMyMutes,
  useMyReports,
  useReportMember,
  useUnblockUser,
  useUnmuteUser,
} from './moderation'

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

function signedIn() {
  useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.c' } as never)
}

function signedOut() {
  useAuthMock.mockReturnValue({ state: 'signedOut' } as never)
}

function rpcResult(data: unknown) {
  mockResult.value = { data, error: null }
}

function deleteAccountClient(options: {
  owned?: { data?: unknown; error?: unknown }
  invoke?: { data?: unknown; error?: unknown }
  del?: { data?: unknown; error?: unknown }
}) {
  const rpc = vi.fn((fn: string) => {
    if (fn === 'get_my_storage_objects') {
      return Promise.resolve(options.owned ?? { data: [], error: null })
    }
    if (fn === 'delete_my_account') {
      return Promise.resolve(options.del ?? { data: null, error: null })
    }
    return Promise.resolve({ data: null, error: null })
  })
  const invoke = vi.fn(() =>
    Promise.resolve(options.invoke ?? { data: { ok: true, deleted: 1 }, error: null }),
  )
  const signOut = vi.fn(() => Promise.resolve())
  return {
    rpc,
    invoke,
    signOut,
    client: { rpc, functions: { invoke }, auth: { signOut } } as unknown as SupabaseClient,
  }
}

describe('moderation', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    useAuthMock.mockReset()
    signedIn()
  })

  describe('pure helpers', () => {
    it('exposes the canonical report reasons with labels', () => {
      expect(REPORT_REASONS).toEqual([
        { value: 'harassment', label: 'Harassment' },
        { value: 'hate_speech', label: 'Hate Speech' },
        { value: 'spam', label: 'Spam' },
        { value: 'inappropriate_content', label: 'Inappropriate Content' },
        { value: 'other', label: 'Other' },
      ])
    })

    it('isMutedAuthor matches only muted ids', () => {
      const muted = new Set(['u2'])
      expect(isMutedAuthor(muted, 'u2')).toBe(true)
      expect(isMutedAuthor(muted, 'u3')).toBe(false)
    })

    it('mutedIds maps rows to an id set', () => {
      expect(
        mutedIds([{ muted_user_id: 'u2', display_name: 'Bo', avatar_url: null }]),
      ).toEqual(new Set(['u2']))
      expect(mutedIds(undefined)).toEqual(new Set())
    })

    it('isBlockedAuthor matches only blocked ids', () => {
      const blocked = new Set(['u2'])
      expect(isBlockedAuthor(blocked, 'u2')).toBe(true)
      expect(isBlockedAuthor(blocked, 'u3')).toBe(false)
    })

    it('blockedIds maps rows to an id set', () => {
      expect(
        blockedIds([{ blocked_id: 'u2', display_name: 'Bo', avatar_url: null }]),
      ).toEqual(new Set(['u2']))
      expect(blockedIds(undefined)).toEqual(new Set())
    })

    it('toggleRevealedId adds then removes the id', () => {
      expect(toggleRevealedId(new Set(), 'a')).toEqual(new Set(['a']))
      expect(toggleRevealedId(new Set(['a']), 'a')).toEqual(new Set())
      expect(toggleRevealedId(new Set(['a']), 'b')).toEqual(new Set(['a', 'b']))
    })
  })

  describe('mutes', () => {
    it('useMyMutes returns muted users with profile data', async () => {
      const rows = [
        { muted_user_id: 'u2', display_name: 'Bo', avatar_url: null },
        { muted_user_id: 'u3', display_name: null, avatar_url: null },
      ]
      rpcResult(rows)
      const { result } = renderHook(() => useMyMutes(), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual(rows)
      expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_my_mutes')
    })

    it('useMyMutes propagates an RPC error', async () => {
      mockResult.value = asError('mutes down')
      const { result } = renderHook(() => useMyMutes(), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('mutes down')
    })

    it('useMyMutes is disabled while signed out or when disabled', () => {
      signedOut()
      const first = renderHook(() => useMyMutes(), { wrapper })
      expect(first.result.current.fetchStatus).toBe('idle')
      signedIn()
      const second = renderHook(() => useMyMutes(false), { wrapper })
      expect(second.result.current.fetchStatus).toBe('idle')
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('useIsMuted reports membership from the mute list', async () => {
      rpcResult([{ muted_user_id: 'u2', display_name: 'Bo', avatar_url: null }])
      const { result } = renderHook(() => useIsMuted('u2'), { wrapper })
      await waitFor(() => expect(result.current).toBe(true))
    })

    it('useIsMuted is false for an unmuted user', async () => {
      rpcResult([{ muted_user_id: 'u2', display_name: 'Bo', avatar_url: null }])
      const { result } = renderHook(() => useIsMuted('u3'), { wrapper })
      await waitFor(() =>
        expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_my_mutes'),
      )
      expect(result.current).toBe(false)
    })

    it('useIsMuted does not query without a user', () => {
      const { result } = renderHook(() => useIsMuted(null), { wrapper })
      expect(result.current).toBe(false)
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('useMuteUser inserts and updates the cache optimistically', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      queryClient.setQueryData(['my-mutes', 'u1'], [])
      const { result } = renderHook(() => useMuteUser(), { wrapper })
      await result.current.mutateAsync({ targetUserId: 'u2', displayName: 'Bo' })
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.from).toHaveBeenCalledWith('user_mutes')
      expect(client.from('user_mutes').insert).toHaveBeenCalledWith({
        user_id: 'u1',
        muted_user_id: 'u2',
      })
      expect(queryClient.getQueryData(['my-mutes', 'u1'])).toEqual([
        { muted_user_id: 'u2', display_name: 'Bo', avatar_url: '', avatar_thumb_url: '' },
      ])
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-mutes', 'u1'] })
    })

    it('useMuteUser defaults a missing display name', async () => {
      queryClient.setQueryData(['my-mutes', 'u1'], [])
      const { result } = renderHook(() => useMuteUser(), { wrapper })
      await result.current.mutateAsync({ targetUserId: 'u2' })
      expect(queryClient.getQueryData(['my-mutes', 'u1'])).toEqual([
        { muted_user_id: 'u2', display_name: '', avatar_url: '', avatar_thumb_url: '' },
      ])
    })

    it('useMuteUser treats an existing mute (23505) as success', async () => {
      mockResult.value = { data: null, error: { code: '23505', message: 'duplicate' } }
      const { result } = renderHook(() => useMuteUser(), { wrapper })
      await expect(result.current.mutateAsync({ targetUserId: 'u2' })).resolves.toBeUndefined()
    })

    it('useMuteUser does not duplicate an already muted user in the cache', async () => {
      const existing = { muted_user_id: 'u2', display_name: 'Bo', avatar_url: null }
      queryClient.setQueryData(['my-mutes', 'u1'], [existing])
      const { result } = renderHook(() => useMuteUser(), { wrapper })
      await result.current.mutateAsync({ targetUserId: 'u2' })
      expect(queryClient.getQueryData(['my-mutes', 'u1'])).toEqual([existing])
    })

    it('useMuteUser rolls the cache back on failure', async () => {
      const previous = [{ muted_user_id: 'u3', display_name: 'Cy', avatar_url: null }]
      queryClient.setQueryData(['my-mutes', 'u1'], previous)
      mockResult.value = asError('mute failed')
      const { result } = renderHook(() => useMuteUser(), { wrapper })
      await expect(result.current.mutateAsync({ targetUserId: 'u2' })).rejects.toThrow(
        'mute failed',
      )
      expect(queryClient.getQueryData(['my-mutes', 'u1'])).toEqual(previous)
    })

    it('useMuteUser rejects self-mute without a network call', async () => {
      const { result } = renderHook(() => useMuteUser(), { wrapper })
      await expect(result.current.mutateAsync({ targetUserId: 'u1' })).rejects.toThrow(
        'cannot_mute_self',
      )
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('useMuteUser rejects while signed out', async () => {
      signedOut()
      const { result } = renderHook(() => useMuteUser(), { wrapper })
      await expect(result.current.mutateAsync({ targetUserId: 'u2' })).rejects.toThrow(
        'Not signed in',
      )
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('useUnmuteUser deletes the row and removes the id from the cache', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      queryClient.setQueryData(
        ['my-mutes', 'u1'],
        [
          { muted_user_id: 'u2', display_name: 'Bo', avatar_url: null },
          { muted_user_id: 'u3', display_name: null, avatar_url: null },
        ],
      )
      const { result } = renderHook(() => useUnmuteUser(), { wrapper })
      await result.current.mutateAsync({ targetUserId: 'u2' })
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.from('user_mutes').delete).toHaveBeenCalled()
      expect(client.from('user_mutes').eq).toHaveBeenCalledWith('user_id', 'u1')
      expect(client.from('user_mutes').eq).toHaveBeenCalledWith('muted_user_id', 'u2')
      expect(queryClient.getQueryData(['my-mutes', 'u1'])).toEqual([
        { muted_user_id: 'u3', display_name: null, avatar_url: null },
      ])
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-mutes', 'u1'] })
    })

    it('useUnmuteUser rolls the cache back on failure', async () => {
      const previous = [
        { muted_user_id: 'u2', display_name: 'Bo', avatar_url: null },
        { muted_user_id: 'u3', display_name: null, avatar_url: null },
      ]
      queryClient.setQueryData(['my-mutes', 'u1'], previous)
      mockResult.value = asError('unmute failed')
      const { result } = renderHook(() => useUnmuteUser(), { wrapper })
      await expect(result.current.mutateAsync({ targetUserId: 'u2' })).rejects.toThrow(
        'unmute failed',
      )
      expect(queryClient.getQueryData(['my-mutes', 'u1'])).toEqual(previous)
    })

    it('useUnmuteUser rejects while signed out', async () => {
      signedOut()
      const { result } = renderHook(() => useUnmuteUser(), { wrapper })
      await expect(result.current.mutateAsync({ targetUserId: 'u2' })).rejects.toThrow(
        'Not signed in',
      )
    })
  })

  describe('blocks', () => {
    it('useMyBlocks returns blocked users with profile data', async () => {
      const rows = [
        { blocked_id: 'u2', display_name: 'Bo', avatar_url: null },
        { blocked_id: 'u3', display_name: null, avatar_url: null },
      ]
      rpcResult(rows)
      const { result } = renderHook(() => useMyBlocks(), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual(rows)
      expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_my_blocks')
    })

    it('useMyBlocks propagates an RPC error', async () => {
      mockResult.value = asError('blocks down')
      const { result } = renderHook(() => useMyBlocks(), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('blocks down')
    })

    it('useMyBlocks is disabled while signed out or when disabled', () => {
      signedOut()
      const first = renderHook(() => useMyBlocks(), { wrapper })
      expect(first.result.current.fetchStatus).toBe('idle')
      signedIn()
      const second = renderHook(() => useMyBlocks(false), { wrapper })
      expect(second.result.current.fetchStatus).toBe('idle')
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('useIsBlocked reports membership from the block list', async () => {
      rpcResult([{ blocked_id: 'u2', display_name: 'Bo', avatar_url: null }])
      const { result } = renderHook(() => useIsBlocked('u2'), { wrapper })
      await waitFor(() => expect(result.current).toBe(true))
    })

    it('useIsBlocked is false for an unblocked user', async () => {
      rpcResult([{ blocked_id: 'u2', display_name: 'Bo', avatar_url: null }])
      const { result } = renderHook(() => useIsBlocked('u3'), { wrapper })
      await waitFor(() =>
        expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_my_blocks'),
      )
      expect(result.current).toBe(false)
    })

    it('useIsBlocked does not query without a user', () => {
      const { result } = renderHook(() => useIsBlocked(undefined), { wrapper })
      expect(result.current).toBe(false)
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('useBlockUser inserts, updates the cache optimistically, and busts affected caches', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      queryClient.setQueryData(['my-blocks', 'u1'], [])
      const { result } = renderHook(() => useBlockUser(), { wrapper })
      await result.current.mutateAsync({
        targetUserId: 'u2',
        displayName: 'Bo',
        avatarUrl: 'https://img.test/bo.png',
      })
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.from).toHaveBeenCalledWith('user_blocks')
      expect(client.from('user_blocks').insert).toHaveBeenCalledWith({
        blocker_id: 'u1',
        blocked_id: 'u2',
      })
      expect(queryClient.getQueryData(['my-blocks', 'u1'])).toEqual([
        {
          blocked_id: 'u2',
          display_name: 'Bo',
          avatar_url: 'https://img.test/bo.png',
        },
      ])
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-blocks', 'u1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-messages'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-posts'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['post-comments'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications'] })
    })

    it('useBlockUser treats an existing block (23505) as success', async () => {
      mockResult.value = { data: null, error: { code: '23505', message: 'duplicate' } }
      const { result } = renderHook(() => useBlockUser(), { wrapper })
      await expect(result.current.mutateAsync({ targetUserId: 'u2' })).resolves.toBeUndefined()
    })

    it('useBlockUser does not duplicate an already blocked user in the cache', async () => {
      const existing = { blocked_id: 'u2', display_name: 'Bo', avatar_url: null }
      queryClient.setQueryData(['my-blocks', 'u1'], [existing])
      const { result } = renderHook(() => useBlockUser(), { wrapper })
      await result.current.mutateAsync({ targetUserId: 'u2' })
      expect(queryClient.getQueryData(['my-blocks', 'u1'])).toEqual([existing])
    })

    it('useBlockUser rolls the cache back on failure', async () => {
      const previous = [{ blocked_id: 'u3', display_name: 'Cy', avatar_url: null }]
      queryClient.setQueryData(['my-blocks', 'u1'], previous)
      mockResult.value = asError('block failed')
      const { result } = renderHook(() => useBlockUser(), { wrapper })
      await expect(result.current.mutateAsync({ targetUserId: 'u2' })).rejects.toThrow(
        'block failed',
      )
      expect(queryClient.getQueryData(['my-blocks', 'u1'])).toEqual(previous)
    })

    it('useBlockUser rejects self-block without a network call', async () => {
      const { result } = renderHook(() => useBlockUser(), { wrapper })
      await expect(result.current.mutateAsync({ targetUserId: 'u1' })).rejects.toThrow(
        'cannot_block_self',
      )
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('useBlockUser rejects while signed out', async () => {
      signedOut()
      const { result } = renderHook(() => useBlockUser(), { wrapper })
      await expect(result.current.mutateAsync({ targetUserId: 'u2' })).rejects.toThrow(
        'Not signed in',
      )
    })

    it('useUnblockUser deletes the row, removes the id, and busts affected caches', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      queryClient.setQueryData(
        ['my-blocks', 'u1'],
        [
          { blocked_id: 'u2', display_name: 'Bo', avatar_url: null },
          { blocked_id: 'u3', display_name: null, avatar_url: null },
        ],
      )
      const { result } = renderHook(() => useUnblockUser(), { wrapper })
      await result.current.mutateAsync({ targetUserId: 'u2' })
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.from('user_blocks').delete).toHaveBeenCalled()
      expect(client.from('user_blocks').eq).toHaveBeenCalledWith('blocker_id', 'u1')
      expect(client.from('user_blocks').eq).toHaveBeenCalledWith('blocked_id', 'u2')
      expect(queryClient.getQueryData(['my-blocks', 'u1'])).toEqual([
        { blocked_id: 'u3', display_name: null, avatar_url: null },
      ])
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-blocks', 'u1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-signals'] })
    })

    it('useUnblockUser rolls the cache back on failure', async () => {
      const previous = [{ blocked_id: 'u2', display_name: 'Bo', avatar_url: null }]
      queryClient.setQueryData(['my-blocks', 'u1'], previous)
      mockResult.value = asError('unblock failed')
      const { result } = renderHook(() => useUnblockUser(), { wrapper })
      await expect(result.current.mutateAsync({ targetUserId: 'u2' })).rejects.toThrow(
        'unblock failed',
      )
      expect(queryClient.getQueryData(['my-blocks', 'u1'])).toEqual(previous)
    })

    it('useUnblockUser rejects while signed out', async () => {
      signedOut()
      const { result } = renderHook(() => useUnblockUser(), { wrapper })
      await expect(result.current.mutateAsync({ targetUserId: 'u2' })).rejects.toThrow(
        'Not signed in',
      )
    })
  })

  describe('reports', () => {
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
      rpcResult(rows)
      const { result } = renderHook(() => useMyReports(), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual(rows)
      expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
        'get_my_reports_v2',
      )
    })

    it('useMyReports propagates an RPC error', async () => {
      mockResult.value = asError('reports down')
      const { result } = renderHook(() => useMyReports(), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('reports down')
    })

    it('useMyReports is disabled while signed out or when disabled', () => {
      signedOut()
      const first = renderHook(() => useMyReports(), { wrapper })
      expect(first.result.current.fetchStatus).toBe('idle')
      signedIn()
      const second = renderHook(() => useMyReports(false), { wrapper })
      expect(second.result.current.fetchStatus).toBe('idle')
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('useReportMember calls report_member and invalidates reports', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => useReportMember(), { wrapper })
      await result.current.mutateAsync({
        clusterId: 'c1',
        targetUserId: 'm2',
        reason: 'harassment',
        details: 'kept pinging me',
      })
      expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('report_member', {
        p_cluster_id: 'c1',
        p_target_user_id: 'm2',
        p_reason: 'harassment',
        p_details: 'kept pinging me',
        p_message_id: undefined,
      })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['reports'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-reports'] })
    })

    it('useReportMember includes the reported message id', async () => {
      const { result } = renderHook(() => useReportMember(), { wrapper })
      await result.current.mutateAsync({
        clusterId: 'c1',
        targetUserId: 'm2',
        reason: 'spam',
        messageId: 'msg-1',
      })
      expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('report_member', {
        p_cluster_id: 'c1',
        p_target_user_id: 'm2',
        p_reason: 'spam',
        p_details: undefined,
        p_message_id: 'msg-1',
      })
    })

    it('useReportMember propagates an RPC error', async () => {
      mockResult.value = asError('self report')
      const { result } = renderHook(() => useReportMember(), { wrapper })
      await expect(
        result.current.mutateAsync({ clusterId: 'c1', targetUserId: 'm2', reason: 'other' }),
      ).rejects.toThrow('self report')
    })
  })

  describe('useDeleteAccount', () => {
    it('signs out and clears the cache when nothing is stored', async () => {
      const { client, invoke, signOut } = deleteAccountClient({})
      requireSupabaseMock.mockReturnValue(client)
      queryClient.setQueryData(['anything'], { keep: true })
      const { result } = renderHook(() => useDeleteAccount(), { wrapper })
      await result.current.mutateAsync()
      expect(invoke).not.toHaveBeenCalled()
      expect(client.rpc).toHaveBeenCalledWith('get_my_storage_objects')
      expect(client.rpc).toHaveBeenCalledWith('delete_my_account')
      expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
      expect(queryClient.getQueryState(['anything'])).toBeUndefined()
    })

    it('runs storage cleanup before deleting the account when objects exist', async () => {
      const calls: string[] = []
      const { client, rpc, invoke } = deleteAccountClient({
        owned: { data: [{ bucket: 'avatars', path: 'u1/av.png' }], error: null },
      })
      rpc.mockImplementation((fn: string) => {
        calls.push(fn)
        return Promise.resolve({ data: null, error: null })
      })
      invoke.mockImplementation(() => {
        calls.push('delete-account-storage')
        return Promise.resolve({ data: { ok: true, deleted: 5 }, error: null })
      })
      requireSupabaseMock.mockReturnValue(client)
      const { result } = renderHook(() => useDeleteAccount(), { wrapper })
      await result.current.mutateAsync()
      expect(invoke).toHaveBeenCalledWith('delete-account-storage')
      expect(calls).toEqual([
        'get_my_storage_objects',
        'delete-account-storage',
        'delete_my_account',
      ])
    })

    it('runs cleanup when the owned-object lookup fails', async () => {
      const { client, invoke } = deleteAccountClient({
        owned: { data: null, error: { message: 'lookup failed' } },
      })
      requireSupabaseMock.mockReturnValue(client)
      const { result } = renderHook(() => useDeleteAccount(), { wrapper })
      await result.current.mutateAsync()
      expect(invoke).toHaveBeenCalledWith('delete-account-storage')
      expect(client.rpc).toHaveBeenCalledWith('delete_my_account')
    })

    it('runs cleanup when the owned-object result is not an array', async () => {
      const { client, invoke } = deleteAccountClient({ owned: { data: null, error: null } })
      requireSupabaseMock.mockReturnValue(client)
      const { result } = renderHook(() => useDeleteAccount(), { wrapper })
      await result.current.mutateAsync()
      expect(invoke).toHaveBeenCalledWith('delete-account-storage')
    })

    it('aborts before deleting the account when cleanup reports failure', async () => {
      const { client, rpc } = deleteAccountClient({
        owned: { data: [{ bucket: 'posts-images', path: 'c1/p.png' }], error: null },
        invoke: { data: { ok: false, error: 'object_still_exists' }, error: null },
      })
      requireSupabaseMock.mockReturnValue(client)
      const { result } = renderHook(() => useDeleteAccount(), { wrapper })
      await expect(result.current.mutateAsync()).rejects.toThrow('object_still_exists')
      expect(rpc).not.toHaveBeenCalledWith('delete_my_account')
    })

    it('aborts when the cleanup edge function call fails', async () => {
      const { client, rpc } = deleteAccountClient({
        owned: { data: [{ bucket: 'avatars', path: 'u1/av.png' }], error: null },
        invoke: { data: null, error: new Error('edge down') },
      })
      requireSupabaseMock.mockReturnValue(client)
      const { result } = renderHook(() => useDeleteAccount(), { wrapper })
      await expect(result.current.mutateAsync()).rejects.toThrow('edge down')
      expect(rpc).not.toHaveBeenCalledWith('delete_my_account')
    })

    it('falls back to a generic message when cleanup returns no payload', async () => {
      const { client } = deleteAccountClient({
        owned: { data: [{ bucket: 'avatars', path: 'u1/av.png' }], error: null },
        invoke: { data: null, error: null },
      })
      requireSupabaseMock.mockReturnValue(client)
      const { result } = renderHook(() => useDeleteAccount(), { wrapper })
      await expect(result.current.mutateAsync()).rejects.toThrow('Storage cleanup failed')
    })

    it('propagates a delete_my_account error and does not sign out', async () => {
      const { client, signOut } = deleteAccountClient({
        del: { data: null, error: { message: 'delete failed' } },
      })
      requireSupabaseMock.mockReturnValue(client)
      const { result } = renderHook(() => useDeleteAccount(), { wrapper })
      await expect(result.current.mutateAsync()).rejects.toThrow('delete failed')
      expect(signOut).not.toHaveBeenCalled()
    })

    it('rejects while signed out', async () => {
      signedOut()
      const { result } = renderHook(() => useDeleteAccount(), { wrapper })
      await expect(result.current.mutateAsync()).rejects.toThrow('Not signed in')
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })
  })
})
