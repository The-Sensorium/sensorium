import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import { useClustersByMode, usePublicClusterCounts } from './discovery'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))

const requireSupabaseMock = vi.mocked(requireSupabase)

let mockResult: { value: MockSupabaseResult }
let queryClient: QueryClient

function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
}

function wrapper({ children }: { children?: ReactNode }) {
  return createElement(QueryClientProvider, { client: queryClient }, children)
}

describe('discovery', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
  })

  it('usePublicClusterCounts reads counts from the RPC', async () => {
    mockResult.value = {
      data: [{ matching_mode: 'local', cluster_count: 4 }],
      error: null,
    }
    const { result } = renderHook(() => usePublicClusterCounts(), { wrapper })
    await waitFor(() => expect(result.current.data).toHaveLength(1))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'get_public_cluster_counts',
    )
  })

  it('usePublicClusterCounts falls back to an empty list for null data', async () => {
    mockResult.value = { data: null, error: null }
    const { result } = renderHook(() => usePublicClusterCounts(), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([]))
  })

  it('usePublicClusterCounts surfaces RPC errors', async () => {
    mockResult.value = asError('public counts failed')
    const { result } = renderHook(() => usePublicClusterCounts(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('public counts failed')
  })

  it('useClustersByMode fetches one mode with the mode argument', async () => {
    mockResult.value = {
      data: [{ id: 'c1', name: 'Aurora', matching_mode: 'local' }],
      error: null,
    }
    const { result } = renderHook(() => useClustersByMode('local'), { wrapper })
    await waitFor(() => expect(result.current.data).toHaveLength(1))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'get_clusters_by_mode',
      { p_mode: 'local' },
    )
  })

  it('useClustersByMode stays disabled without a mode', () => {
    const { result } = renderHook(() => useClustersByMode(null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useClustersByMode falls back to an empty list for null data', async () => {
    mockResult.value = { data: null, error: null }
    const { result } = renderHook(() => useClustersByMode('open_mix'), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([]))
  })

  it('useClustersByMode surfaces RPC errors', async () => {
    mockResult.value = asError('mode directory failed')
    const { result } = renderHook(() => useClustersByMode('birth_date'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('mode directory failed')
  })
})
