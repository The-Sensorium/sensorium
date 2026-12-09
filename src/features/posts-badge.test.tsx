import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useAuth } from '../app/auth-context'
import { requireSupabase } from '../lib/supabase'
import { initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import { totalNewPosts, useMarkPostsSeen, useNewPostsCounts } from './posts-badge'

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

const CLUSTER_SEEN_C1 = '2026-01-01T00:00:00.000Z'
const CLUSTER_SEEN_C2 = '2026-01-02T00:00:00.000Z'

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

/**
 * The shared stub lacks `neq`, which the Posts count query uses as its
 * author filter. Every chain method here is awaitable and resolves ref.value.
 */
function makePostsClient(ref: { value: MockSupabaseResult }) {
  const ship: Record<string, unknown> = {
    then: (resolve: (v: unknown) => void) => resolve(ref.value),
  }
  for (const method of ['select', 'eq', 'gt', 'neq', 'limit']) {
    ship[method] = vi.fn(() => ship)
  }
  return { from: vi.fn(() => ship) } as unknown as SupabaseClient
}

function seedSeenTimes() {
  localStorage.setItem('sensorium:posts-seen:u1:c1', CLUSTER_SEEN_C1)
  localStorage.setItem('sensorium:posts-seen:u1:c2', CLUSTER_SEEN_C2)
}

describe('posts-badge', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    localStorage.clear()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makePostsClient(mockResult) as never)
    useAuthMock.mockReset()
    signedIn()
  })

  it('totalNewPosts sums every cluster count', () => {
    expect(
      totalNewPosts(
        new Map([
          ['c1', 2],
          ['c2', 3],
        ]),
      ),
    ).toBe(5)
    expect(totalNewPosts(new Map())).toBe(0)
    expect(totalNewPosts(undefined)).toBe(0)
  })

  it('useNewPostsCounts runs one HEAD count per cluster since its watermark', async () => {
    seedSeenTimes()
    mockResult.value = { data: null, error: null, count: 3 } as unknown as MockSupabaseResult
    const { result } = renderHook(() => useNewPostsCounts(['c2', 'c1']), { wrapper })
    await waitFor(() =>
      expect(result.current.data).toEqual(
        new Map([
          ['c1', 3],
          ['c2', 3],
        ]),
      ),
    )
    const client = requireSupabaseMock.mock.results[0].value
    expect(client.from).toHaveBeenCalledTimes(2)
    expect(client.from).toHaveBeenCalledWith('posts')
    expect(client.from('posts').select).toHaveBeenCalledWith('id', {
      count: 'exact',
      head: true,
    })
    const eq = client.from('posts').eq as unknown as ReturnType<typeof vi.fn>
    expect(eq.mock.calls).toEqual([
      ['cluster_id', 'c1'],
      ['cluster_id', 'c2'],
    ])
    expect(client.from('posts').gt).toHaveBeenCalledWith('created_at', CLUSTER_SEEN_C1)
    expect(client.from('posts').gt).toHaveBeenCalledWith('created_at', CLUSTER_SEEN_C2)
    expect(client.from('posts').neq).toHaveBeenCalledWith('author_id', 'u1')
  })

  it('useNewPostsCounts treats a missing count as zero', async () => {
    seedSeenTimes()
    const { result } = renderHook(() => useNewPostsCounts(['c1']), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.get('c1')).toBe(0)
  })

  it('useNewPostsCounts propagates a count error', async () => {
    mockResult.value = asError('posts down') as unknown as MockSupabaseResult
    const { result } = renderHook(() => useNewPostsCounts(['c1']), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('posts down')
  })

  it('useNewPostsCounts is disabled without clusters', () => {
    const { result } = renderHook(() => useNewPostsCounts([]), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useNewPostsCounts is disabled while signed out', () => {
    signedOut()
    const { result } = renderHook(() => useNewPostsCounts(['c1']), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useMarkPostsSeen advances the watermark and refreshes the badge', () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkPostsSeen(), { wrapper })
    act(() => {
      result.current('c1')
    })
    const clusterSeen = localStorage.getItem('sensorium:posts-seen:u1:c1')
    const accountSeen = localStorage.getItem('sensorium:posts-seen:u1')
    expect(clusterSeen).toEqual(expect.any(String))
    expect(accountSeen).toEqual(expect.any(String))
    expect(Number.isNaN(Date.parse(clusterSeen!))).toBe(false)
    expect(clusterSeen).toBe(accountSeen)
    expect(spy).toHaveBeenCalledWith({ queryKey: ['posts', 'new-count'] })
  })

  it('useMarkPostsSeen does nothing while signed out', () => {
    signedOut()
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useMarkPostsSeen(), { wrapper })
    act(() => {
      result.current('c1')
    })
    expect(localStorage.getItem('sensorium:posts-seen:u1:c1')).toBeNull()
    expect(localStorage.getItem('sensorium:posts-seen:u1')).toBeNull()
    expect(spy).not.toHaveBeenCalled()
  })
})
