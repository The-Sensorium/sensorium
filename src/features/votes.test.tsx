import { beforeEach, describe, expect, it, vi } from 'vitest'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useAuth } from '../app/auth-context'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import {
  parseVoteResult,
  useAcceptInvitation,
  useClusterVoteResponses,
  useClusterVotes,
  useDeclineInvitation,
  useMyPendingInvitations,
  useReplacementRound,
  useStartNameVote,
  useStartReplaceVote,
  useVoteCounts,
  useVoteOn,
} from './votes'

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

function signedIn() {
  useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.test' } as never)
}

function signedOut() {
  useAuthMock.mockReturnValue({ state: 'signedOut' } as never)
}

function rpcResult(data: unknown) {
  mockResult.value = { data, error: null }
}

describe('parseVoteResult', () => {
  it('returns null for null, non-object, or array results', () => {
    expect(parseVoteResult(null)).toBeNull()
    expect(parseVoteResult('oops' as never)).toBeNull()
    expect(parseVoteResult([] as never)).toBeNull()
  })

  it('parses a full result object', () => {
    expect(
      parseVoteResult({
        outcome: 'passed',
        yes: 5,
        no: 2,
        cast: 7,
        quorum: 6,
        name: 'Nebula',
      }),
    ).toEqual({ outcome: 'passed', yes: 5, no: 2, cast: 7, quorum: 6, name: 'Nebula' })
  })

  it('coerces non-number fields to 0 and an unknown outcome', () => {
    expect(parseVoteResult({ outcome: 1, yes: 'x' } as never)).toEqual({
      outcome: 'unknown',
      yes: 0,
      no: 0,
      cast: 0,
      quorum: 0,
      name: undefined,
    })
  })
})

describe('votes', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    useAuthMock.mockReset()
    signedIn()
  })

  it('useClusterVotes queries a cluster newest first', async () => {
    rpcResult([{ id: 'v1' }])
    const { result } = renderHook(() => useClusterVotes('c1'), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([{ id: 'v1' }]))
    const client = requireSupabaseMock.mock.results[0].value
    expect(client.from).toHaveBeenCalledWith('votes')
    expect(client.from('votes').select).toHaveBeenCalledWith('*')
    expect(client.from('votes').eq).toHaveBeenCalledWith('cluster_id', 'c1')
    expect(client.from('votes').order).toHaveBeenCalledWith('created_at', { ascending: false })
  })

  it('useClusterVotes propagates a query error', async () => {
    mockResult.value = asError('votes down')
    const { result } = renderHook(() => useClusterVotes('c1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('votes down')
  })

  it('useClusterVotes is disabled without a cluster or when disabled', () => {
    const first = renderHook(() => useClusterVotes(null), { wrapper })
    expect(first.result.current.fetchStatus).toBe('idle')
    const second = renderHook(() => useClusterVotes('c1', false), { wrapper })
    expect(second.result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useClusterVoteResponses returns empty when the cluster has no votes', async () => {
    const { result } = renderHook(() => useClusterVoteResponses('c1'), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([]))
    expect(requireSupabaseMock.mock.results[0].value.from).toHaveBeenCalledTimes(1)
  })

  it('useClusterVoteResponses fetches vote ids then only their responses', async () => {
    const votesChain: Record<string, unknown> = {}
    votesChain.select = vi.fn(() => votesChain)
    votesChain.eq = vi.fn(() => votesChain)
    votesChain.then = (resolve: (v: unknown) => void) =>
      resolve({ data: [{ id: 'v1' }, { id: 'v2' }], error: null })
    const responsesChain: Record<string, unknown> = {}
    responsesChain.select = vi.fn(() => responsesChain)
    responsesChain.in = vi.fn(() => responsesChain)
    responsesChain.then = (resolve: (v: unknown) => void) =>
      resolve({ data: [{ vote_id: 'v1', choice: 'yes' }], error: null })
    const from = vi.fn((table: string) => (table === 'votes' ? votesChain : responsesChain))
    requireSupabaseMock.mockReturnValue({ from } as unknown as SupabaseClient)

    const { result } = renderHook(() => useClusterVoteResponses('c1'), { wrapper })
    await waitFor(() =>
      expect(result.current.data).toEqual([{ vote_id: 'v1', choice: 'yes' }]),
    )
    expect(from).toHaveBeenNthCalledWith(1, 'votes')
    expect(votesChain.eq).toHaveBeenCalledWith('cluster_id', 'c1')
    expect(from).toHaveBeenNthCalledWith(2, 'vote_responses')
    expect(responsesChain.in).toHaveBeenCalledWith('vote_id', ['v1', 'v2'])
  })

  it('useClusterVoteResponses propagates an error from the vote id lookup', async () => {
    mockResult.value = asError('ids failed')
    const { result } = renderHook(() => useClusterVoteResponses('c1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('ids failed')
  })

  it('useClusterVoteResponses propagates an error from the response lookup', async () => {
    const votesChain: Record<string, unknown> = {}
    votesChain.select = vi.fn(() => votesChain)
    votesChain.eq = vi.fn(() => votesChain)
    votesChain.then = (resolve: (v: unknown) => void) =>
      resolve({ data: [{ id: 'v1' }], error: null })
    const responsesChain: Record<string, unknown> = {}
    responsesChain.select = vi.fn(() => responsesChain)
    responsesChain.in = vi.fn(() => responsesChain)
    responsesChain.then = (resolve: (v: unknown) => void) =>
      resolve({ data: null, error: { message: 'responses failed' } })
    const from = vi.fn((table: string) => (table === 'votes' ? votesChain : responsesChain))
    requireSupabaseMock.mockReturnValue({ from } as unknown as SupabaseClient)

    const { result } = renderHook(() => useClusterVoteResponses('c1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('responses failed')
  })

  it('useClusterVoteResponses is disabled without a cluster', () => {
    const { result } = renderHook(() => useClusterVoteResponses(null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('useVoteCounts calls get_vote_counts for the cluster', async () => {
    rpcResult([{ vote_id: 'v1', cast_count: 2, my_choice: 'yes' }])
    const { result } = renderHook(() => useVoteCounts('c1'), { wrapper })
    await waitFor(() =>
      expect(result.current.data).toEqual([{ vote_id: 'v1', cast_count: 2, my_choice: 'yes' }]),
    )
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_vote_counts', {
      p_cluster_id: 'c1',
    })
  })

  it('useVoteCounts returns an empty list when the RPC is empty', async () => {
    mockResult.value = { data: null, error: null }
    const { result } = renderHook(() => useVoteCounts('c1'), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([]))
  })

  it('useVoteCounts propagates an RPC error', async () => {
    mockResult.value = asError('counts down')
    const { result } = renderHook(() => useVoteCounts('c1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('counts down')
  })

  it('useVoteCounts is disabled without a cluster or when disabled', () => {
    const first = renderHook(() => useVoteCounts(null), { wrapper })
    expect(first.result.current.fetchStatus).toBe('idle')
    const second = renderHook(() => useVoteCounts('c1', false), { wrapper })
    expect(second.result.current.fetchStatus).toBe('idle')
  })

  it('useReplacementRound reads the first row of get_replacement_round', async () => {
    rpcResult([{ id: 'round-1' }])
    const { result } = renderHook(() => useReplacementRound('c1'), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual({ id: 'round-1' }))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'get_replacement_round',
      { p_cluster_id: 'c1' },
    )
  })

  it('useReplacementRound returns null when no round is active', async () => {
    const { result } = renderHook(() => useReplacementRound('c1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })

  it('useReplacementRound propagates an RPC error', async () => {
    mockResult.value = asError('round down')
    const { result } = renderHook(() => useReplacementRound('c1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('round down')
  })

  it('useReplacementRound is disabled without a cluster', () => {
    const { result } = renderHook(() => useReplacementRound(null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('useStartReplaceVote calls start_replace_vote and invalidates vote queries', async () => {
    rpcResult('round-9')
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useStartReplaceVote('c1'), { wrapper })
    await expect(result.current.mutateAsync('m2')).resolves.toBe('round-9')
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'start_replace_vote',
      { p_cluster_id: 'c1', p_target_member_id: 'm2' },
    )
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-votes', 'c1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['vote-responses', 'c1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['vote-counts', 'c1'] })
  })

  it('useStartReplaceVote throws when there is no cluster', async () => {
    const { result } = renderHook(() => useStartReplaceVote(null), { wrapper })
    await expect(result.current.mutateAsync('m2')).rejects.toThrow('No cluster')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useStartReplaceVote propagates an RPC error', async () => {
    mockResult.value = asError('replace failed')
    const { result } = renderHook(() => useStartReplaceVote('c1'), { wrapper })
    await expect(result.current.mutateAsync('m2')).rejects.toThrow('replace failed')
  })

  it('useStartNameVote calls start_name_vote and invalidates vote queries', async () => {
    rpcResult('round-2')
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useStartNameVote('c1'), { wrapper })
    await expect(result.current.mutateAsync('Orion')).resolves.toBe('round-2')
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('start_name_vote', {
      p_cluster_id: 'c1',
      p_name: 'Orion',
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-votes', 'c1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['vote-counts', 'c1'] })
  })

  it('useStartNameVote throws when there is no cluster', async () => {
    const { result } = renderHook(() => useStartNameVote(null), { wrapper })
    await expect(result.current.mutateAsync('Orion')).rejects.toThrow('No cluster')
  })

  it('useStartNameVote propagates an RPC error', async () => {
    mockResult.value = asError('name failed')
    const { result } = renderHook(() => useStartNameVote('c1'), { wrapper })
    await expect(result.current.mutateAsync('Orion')).rejects.toThrow('name failed')
  })

  it('useVoteOn calls vote_on with the chosen response and refreshes counts', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useVoteOn('c1'), { wrapper })
    await result.current.mutateAsync({ voteId: 'v1', choice: 'yes' })
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('vote_on', {
      p_vote_id: 'v1',
      p_choice: 'yes',
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-votes', 'c1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['vote-responses', 'c1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['vote-counts', 'c1'] })
  })

  it.each([
    ['useStartReplaceVote', useStartReplaceVote],
    ['useStartNameVote', useStartNameVote],
  ])('%s fails at once when offline instead of waiting', async (_name, useStart) => {
    onlineManager.setOnline(false)
    try {
      mockResult.value = asError('Failed to fetch')
      const { result } = renderHook(() => useStart('c1'), { wrapper })
      await expect(result.current.mutateAsync('x')).rejects.toThrow('Failed to fetch')
      await waitFor(() => expect(result.current.isPending).toBe(false))
    } finally {
      onlineManager.setOnline(true)
    }
  })

  it('useVoteOn shows the new choice even when refreshing the counts fails', async () => {
    rpcResult([
      { vote_id: 'v1', cast_count: 2, my_choice: 'yes' },
      { vote_id: 'v2', cast_count: 0, my_choice: null },
    ])
    const { result } = renderHook(() => ({ counts: useVoteCounts('c1'), voteOn: useVoteOn('c1') }), { wrapper })
    await waitFor(() => expect(result.current.counts.isSuccess).toBe(true))
    const rpc = vi.fn(async (name: string) =>
      name === 'vote_on' ? { data: null, error: null } : { data: null, error: new Error('counts down') },
    )
    requireSupabaseMock.mockReturnValue({ rpc } as unknown as SupabaseClient)

    await result.current.voteOn.mutateAsync({ voteId: 'v1', choice: 'no' })
    await result.current.voteOn.mutateAsync({ voteId: 'v2', choice: 'yes' })
    await waitFor(() => expect(result.current.counts.isError).toBe(true))
    expect(result.current.counts.data).toEqual([
      { vote_id: 'v1', cast_count: 2, my_choice: 'no' },
      { vote_id: 'v2', cast_count: 1, my_choice: 'yes' },
    ])

    // v3 arrived over realtime, so the loaded counts have no row for it.
    await result.current.voteOn.mutateAsync({ voteId: 'v3', choice: 'no' })
    await waitFor(() =>
      expect(result.current.counts.data).toContainEqual({ vote_id: 'v3', cast_count: 1, my_choice: 'no' }),
    )
  })

  it('useVoteOn propagates an RPC error', async () => {
    mockResult.value = asError('vote closed')
    const { result } = renderHook(() => useVoteOn('c1'), { wrapper })
    await expect(result.current.mutateAsync({ voteId: 'v1', choice: 'yes' })).rejects.toThrow(
      'vote closed',
    )
  })

  it('useVoteOn skips invalidation without a cluster', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useVoteOn(null), { wrapper })
    await result.current.mutateAsync({ voteId: 'v1', choice: 'no' })
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('vote_on', {
      p_vote_id: 'v1',
      p_choice: 'no',
    })
    expect(spy).not.toHaveBeenCalled()
  })

  it('useMyPendingInvitations fetches the caller pending invitations', async () => {
    rpcResult([{ id: 'inv-1' }])
    const { result } = renderHook(() => useMyPendingInvitations(), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([{ id: 'inv-1' }]))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'get_pending_invitations',
    )
  })

  it('useMyPendingInvitations propagates an RPC error', async () => {
    mockResult.value = asError('invites down')
    const { result } = renderHook(() => useMyPendingInvitations(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('invites down')
  })

  it('useMyPendingInvitations is disabled while signed out or when disabled', () => {
    signedOut()
    const first = renderHook(() => useMyPendingInvitations(), { wrapper })
    expect(first.result.current.fetchStatus).toBe('idle')
    signedIn()
    const second = renderHook(() => useMyPendingInvitations(false), { wrapper })
    expect(second.result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useAcceptInvitation invalidates invitation, cluster, and matching queries', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useAcceptInvitation(), { wrapper })
    await result.current.mutateAsync('inv-1')
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'accept_invitation',
      { p_invitation_id: 'inv-1' },
    )
    expect(spy).toHaveBeenCalledWith({ queryKey: ['my-invitations'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['my-clusters', 'u1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['matching-status', 'u1'] })
  })

  it('useAcceptInvitation still refreshes invitations while signed out', async () => {
    signedOut()
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useAcceptInvitation(), { wrapper })
    await result.current.mutateAsync('inv-1')
    expect(spy).toHaveBeenCalledWith({ queryKey: ['my-invitations'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['my-clusters', 'u1'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['matching-status', 'u1'] })
  })

  it('useAcceptInvitation propagates an RPC error', async () => {
    mockResult.value = asError('accept failed')
    const { result } = renderHook(() => useAcceptInvitation(), { wrapper })
    await expect(result.current.mutateAsync('inv-1')).rejects.toThrow('accept failed')
  })

  it('useDeclineInvitation calls decline_invitation and invalidates matching status', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useDeclineInvitation(), { wrapper })
    await result.current.mutateAsync('inv-2')
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'decline_invitation',
      { p_invitation_id: 'inv-2' },
    )
    expect(spy).toHaveBeenCalledWith({ queryKey: ['my-invitations'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['matching-status', 'u1'] })
  })

  it('useDeclineInvitation skips the user-keyed refresh while signed out', async () => {
    signedOut()
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useDeclineInvitation(), { wrapper })
    await result.current.mutateAsync('inv-2')
    expect(spy).toHaveBeenCalledWith({ queryKey: ['my-invitations'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['matching-status', 'u1'] })
  })

  it('useDeclineInvitation propagates an RPC error', async () => {
    mockResult.value = asError('decline failed')
    const { result } = renderHook(() => useDeclineInvitation(), { wrapper })
    await expect(result.current.mutateAsync('inv-2')).rejects.toThrow('decline failed')
  })

  it('useDeclineInvitation fails at once when offline instead of waiting', async () => {
    onlineManager.setOnline(false)
    try {
      mockResult.value = asError('Failed to fetch')
      const { result } = renderHook(() => useDeclineInvitation(), { wrapper })
      await expect(result.current.mutateAsync('inv-2')).rejects.toThrow('Failed to fetch')
      await waitFor(() => expect(result.current.isPending).toBe(false))
    } finally {
      onlineManager.setOnline(true)
    }
  })
})
