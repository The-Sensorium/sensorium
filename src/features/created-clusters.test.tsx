import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useAuth } from '../app/auth-context'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import {
  isCreatedCluster,
  isPendingCreated,
  useCancelCreatedInvitation,
  useCreateCluster,
  useCreatedInviteDetail,
  useCreatedPendingInvites,
  useEligibleComembers,
  useInviteToCreatedCluster,
} from './created-clusters'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))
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

describe('created-clusters', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    useAuthMock.mockReset()
    useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.test' } as never)
  })

  describe('cluster state helpers', () => {
    it('isCreatedCluster only accepts the created origin', () => {
      expect(isCreatedCluster({ origin: 'created' })).toBe(true)
      expect(isCreatedCluster({ origin: 'matched' })).toBe(false)
      expect(isCreatedCluster({ origin: '' })).toBe(false)
    })

    it('isPendingCreated is true below three confirmed members', () => {
      expect(isPendingCreated({ origin: 'created' }, 0)).toBe(true)
      expect(isPendingCreated({ origin: 'created' }, 2)).toBe(true)
      expect(isPendingCreated({ origin: 'created' }, 3)).toBe(false)
      expect(isPendingCreated({ origin: 'created' }, 5)).toBe(false)
    })

    it('isPendingCreated is false for clusters that were not created', () => {
      expect(isPendingCreated({ origin: 'matched' }, 1)).toBe(false)
    })
  })

  describe('useEligibleComembers', () => {
    it('loads people the caller has shared a cluster with', async () => {
      mockResult.value = { data: [{ user_id: 'u2', display_name: 'Ana' }], error: null }
      const { result } = renderHook(() => useEligibleComembers(), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual([{ user_id: 'u2', display_name: 'Ana' }])
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('get_eligible_comembers')
    })

    it('normalizes a null payload to an empty list', async () => {
      mockResult.value = { data: null, error: null }
      const { result } = renderHook(() => useEligibleComembers(), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual([])
    })

    it('stays idle when disabled by the caller', () => {
      const { result } = renderHook(() => useEligibleComembers(false), { wrapper })
      expect(result.current.fetchStatus).toBe('idle')
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('stays idle while signed out', () => {
      useAuthMock.mockReturnValue({ state: 'signedOut' } as never)
      const { result } = renderHook(() => useEligibleComembers(), { wrapper })
      expect(result.current.fetchStatus).toBe('idle')
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('surfaces a query error', async () => {
      mockResult.value = asError('comembers_down')
      const { result } = renderHook(() => useEligibleComembers(), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('comembers_down')
    })
  })

  describe('useCreatedPendingInvites', () => {
    it('loads pending invitees for a cluster', async () => {
      mockResult.value = {
        data: [{ invitation_id: 'i1', display_name: 'Bea' }],
        error: null,
      }
      const { result } = renderHook(() => useCreatedPendingInvites('c1'), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual([{ invitation_id: 'i1', display_name: 'Bea' }])
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('get_created_pending_invites', {
        p_cluster_id: 'c1',
      })
    })

    it('normalizes a null payload to an empty list', async () => {
      mockResult.value = { data: null, error: null }
      const { result } = renderHook(() => useCreatedPendingInvites('c1'), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual([])
    })

    it('stays idle without a cluster', () => {
      const { result } = renderHook(() => useCreatedPendingInvites(null), { wrapper })
      expect(result.current.fetchStatus).toBe('idle')
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('stays idle when disabled even with a cluster', () => {
      const { result } = renderHook(() => useCreatedPendingInvites('c1', false), { wrapper })
      expect(result.current.fetchStatus).toBe('idle')
    })

    it('surfaces a query error', async () => {
      mockResult.value = asError('invites_down')
      const { result } = renderHook(() => useCreatedPendingInvites('c1'), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('invites_down')
    })
  })

  describe('useCreatedInviteDetail', () => {
    it('loads the invitee-facing detail row', async () => {
      mockResult.value = {
        data: [{ cluster_id: 'c1', cluster_name: 'Book club', member_count: 2 }],
        error: null,
      }
      const { result } = renderHook(() => useCreatedInviteDetail('i1'), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual({
        cluster_id: 'c1',
        cluster_name: 'Book club',
        member_count: 2,
      })
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('get_created_invite_detail', {
        p_invitation_id: 'i1',
      })
    })

    it('returns null when the invitation no longer exists', async () => {
      mockResult.value = { data: [], error: null }
      const { result } = renderHook(() => useCreatedInviteDetail('gone'), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toBeNull()
    })

    it('stays idle without an invitation', () => {
      const { result } = renderHook(() => useCreatedInviteDetail(null), { wrapper })
      expect(result.current.fetchStatus).toBe('idle')
    })

    it('surfaces a query error', async () => {
      mockResult.value = asError('detail_down')
      const { result } = renderHook(() => useCreatedInviteDetail('i1'), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('detail_down')
    })
  })

  describe('useCreateCluster', () => {
    it('creates the cluster with its invitees and refreshes both lists', async () => {
      mockResult.value = { data: 'cluster-1', error: null }
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => useCreateCluster(), { wrapper })

      let created: unknown
      await act(async () => {
        created = await result.current.mutateAsync({ name: 'Book club', inviteeIds: ['u2', 'u3'] })
      })

      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('create_created_cluster', {
        p_name: 'Book club',
        p_invitee_ids: ['u2', 'u3'],
      })
      expect(created).toBe('cluster-1')
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-clusters', 'u1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-invitations'] })
    })

    it('skips the per-user cluster invalidation while signed out', async () => {
      useAuthMock.mockReturnValue({ state: 'signedOut' } as never)
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => useCreateCluster(), { wrapper })

      await act(async () => {
        await result.current.mutateAsync({ name: 'Book club', inviteeIds: [] })
      })

      expect(spy).not.toHaveBeenCalledWith({ queryKey: ['my-clusters', 'u1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-invitations'] })
    })

    it('rejects when the RPC fails', async () => {
      mockResult.value = asError('create_failed')
      const { result } = renderHook(() => useCreateCluster(), { wrapper })
      await expect(
        result.current.mutateAsync({ name: 'Book club', inviteeIds: [] }),
      ).rejects.toThrow('create_failed')
    })
  })

  describe('useInviteToCreatedCluster', () => {
    it('invites a person and refreshes invites, members, and my invitations', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => useInviteToCreatedCluster('c1'), { wrapper })

      await act(async () => {
        await result.current.mutateAsync('u2')
      })

      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('invite_to_created_cluster', {
        p_cluster_id: 'c1',
        p_invitee_id: 'u2',
      })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['created-pending-invites', 'c1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-members', 'c1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-invitations'] })
    })

    it('rejects without a cluster and never calls the RPC', async () => {
      const { result } = renderHook(() => useInviteToCreatedCluster(null), { wrapper })
      await expect(result.current.mutateAsync('u2')).rejects.toThrow('No cluster')
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('rejects when the RPC fails', async () => {
      mockResult.value = asError('invite_failed')
      const { result } = renderHook(() => useInviteToCreatedCluster('c1'), { wrapper })
      await expect(result.current.mutateAsync('u2')).rejects.toThrow('invite_failed')
    })
  })

  describe('useCancelCreatedInvitation', () => {
    it('cancels an invitation and refreshes the pending list', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => useCancelCreatedInvitation('c1'), { wrapper })

      await act(async () => {
        await result.current.mutateAsync('i1')
      })

      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('cancel_created_invitation', {
        p_invitation_id: 'i1',
      })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['created-pending-invites', 'c1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-invitations'] })
    })

    it('only refreshes my invitations when no cluster is known', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => useCancelCreatedInvitation(null), { wrapper })

      await act(async () => {
        await result.current.mutateAsync('i1')
      })

      expect(spy).not.toHaveBeenCalledWith({ queryKey: ['created-pending-invites', 'c1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['my-invitations'] })
    })

    it('rejects when the RPC fails', async () => {
      mockResult.value = asError('cancel_failed')
      const { result } = renderHook(() => useCancelCreatedInvitation('c1'), { wrapper })
      await expect(result.current.mutateAsync('i1')).rejects.toThrow('cancel_failed')
    })
  })
})
