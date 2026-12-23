import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useAuth } from '../app/auth-context'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import {
  useClusterMembers,
  formatAgePrefs,
  useCompatibleCount,
  useJoinQueue,
  useLatestClusterFormed,
  useLeaveLocalQueue,
  useLeaveQueue,
  useLocalCompatibleCount,
  useLocalMatchLine,
  useMyClusters,
  useMyQueueKeys,
  useMyQueueStatus,
  useOpenMixCompatibleCount,
  useQueueCount,
  useSetLocalAgePrefs,
  useSetLocalArea,
  useSetOpenMixAgePrefs,
} from './matching'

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

describe('matching', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    useAuthMock.mockReset()
    useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.test' } as never)
  })

  it('useMyQueueStatus reads matching status from the RPC', async () => {
    mockResult.value = { data: [{ mode: 'birth_date' }], error: null }
    const { result } = renderHook(() => useMyQueueStatus(), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([{ mode: 'birth_date' }]))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_my_matching_status')
  })

  it('useMyQueueKeys returns queue keys', async () => {
    mockResult.value = { data: [{ mode: 'local', queue_key: 'x', waiting: 3 }], error: null }
    const { result } = renderHook(() => useMyQueueKeys(), { wrapper })
    await waitFor(() => expect(result.current.data[0].queue_key).toBe('x'))
  })

  it('useMyClusters returns an empty list with no memberships', async () => {
    mockResult.value = { data: [], error: null }
    const { result } = renderHook(() => useMyClusters(), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([]))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_my_clusters')
  })

  it('useMyClusters maps RPC rows to clusters with member counts', async () => {
    mockResult.value = {
      data: [
        {
          id: 'c1',
          name: 'A',
          matching_mode: 'exact_birthdate',
          mode_label: 'Mode A',
          queue_key: '2000-01-01',
          status: 'active',
          introductions_deadline: null,
          introductions_completed_at: '2026-01-03T00:00:00Z',
          created_at: '2026-01-01T00:00:00Z',
          updated_at: '2026-01-01T00:00:00Z',
          joined_at: '2026-01-02T00:00:00Z',
          member_count: 8,
        },
      ],
      error: null,
    }
    const { result } = renderHook(() => useMyClusters(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.map((m) => m.cluster.id)).toEqual(['c1'])
    expect(result.current.data?.[0].memberCount).toBe(8)
    expect(result.current.data?.[0].joinedAt).toBe('2026-01-02T00:00:00Z')
  })

  it('useClusterMembers fetches member profiles', async () => {
    const { result } = renderHook(() => useClusterMembers('c1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_member_profiles', {
      p_cluster_id: 'c1',
    })
  })

  it('useClusterMembers sorts members stably by display name', async () => {
    mockResult.value = {
      data: [
        { id: 'u3', display_name: 'rio' },
        { id: 'u1', display_name: 'Diya' },
        { id: 'u2', display_name: 'diya' },
        { id: 'u4', display_name: null },
      ],
      error: null,
    }
    const { result } = renderHook(() => useClusterMembers('c1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.map((m) => m.id)).toEqual(['u4', 'u1', 'u2', 'u3'])
  })

  it('useQueueCount polls the RPC without a broadcast channel', async () => {
    mockResult.value = { data: 5, error: null }
    const { result } = renderHook(() => useQueueCount('local', 'k1'), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    const client = requireSupabaseMock.mock.results[0].value
    expect(client.rpc).toHaveBeenCalledWith('get_queue_count', { p_mode: 'local', p_queue_key: 'k1' })
    expect(client.channel).not.toHaveBeenCalled()
    await waitFor(() => expect(result.current.count).toBe(5))
  })

it('useQueueCount stays disabled without a queue key', () => {
    const { result } = renderHook(() => useQueueCount('birth_date', null), { wrapper })
    expect(result.current.count).toBeNull()
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useJoinQueue passes an optional radius and invalidates on success', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useJoinQueue(), { wrapper })
    result.current.mutate({ mode: 'local', radiusKm: 25 })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('join_queue', {
      p_mode: 'local',
      p_radius_km: 25,
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['matching-status', 'u1'] })
  })

  it('useJoinQueue omits radius when not provided', async () => {
    const { result } = renderHook(() => useJoinQueue(), { wrapper })
    result.current.mutate({ mode: 'birth_date' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('join_queue', {
      p_mode: 'birth_date',
    })
  })

  it('useLeaveQueue invalidates queue + matching status', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useLeaveQueue(), { wrapper })
    result.current.mutate('birth_date')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(spy).toHaveBeenCalledWith({ queryKey: ['my-queues', 'u1'] })
  })

  it('useJoinQueue with a local radius patches the cached profile and refreshes queue counts', async () => {
    queryClient.setQueryData(['profile', 'u1'], { id: 'u1', local_radius_km: 50 })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useJoinQueue(), { wrapper })
    await result.current.mutateAsync({ mode: 'local', radiusKm: 10 })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['queue-count'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['profile', 'u1'] })
  })

  it('useSetLocalArea saves the area through one RPC and patches the cached profile', async () => {
    queryClient.setQueryData(['profile', 'u1'], { id: 'u1', local_area: 'lisbon', local_country_code: 'PT' })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const setData = vi.spyOn(queryClient, 'setQueryData')
    const { result } = renderHook(() => useSetLocalArea(), { wrapper })
    await result.current.mutateAsync({ area: 'porto', countryCode: null })
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('set_local_area', {
      p_area: 'porto',
      p_country_code: undefined,
    })
    const updater = setData.mock.calls[0][1] as (old: unknown) => unknown
    expect(updater({ id: 'u1', local_area: 'lisbon', local_country_code: 'PT' })).toEqual({
      id: 'u1',
      local_area: 'porto',
      local_country_code: null,
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['my-queues', 'u1'] })
  })

  it('useSetLocalArea propagates an RPC error', async () => {
    mockResult.value = asError('invalid_local_area')
    const { result } = renderHook(() => useSetLocalArea(), { wrapper })
    await expect(result.current.mutateAsync({ area: 'x', countryCode: 'PT' })).rejects.toThrow('invalid_local_area')
  })

  it('useLeaveLocalQueue leaves through one RPC and clears the cached radius', async () => {
    const setData = vi.spyOn(queryClient, 'setQueryData')
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useLeaveLocalQueue(), { wrapper })
    await result.current.mutateAsync()
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('leave_local_queue')
    const updater = setData.mock.calls[0][1] as (old: unknown) => unknown
    expect(updater({ id: 'u1', local_radius_km: 50 })).toEqual({ id: 'u1', local_radius_km: null })
    expect(updater(null)).toBeNull()
    expect(spy).toHaveBeenCalledWith({ queryKey: ['matching-status', 'u1'] })
  })

  it('useJoinQueue propagates an RPC error', async () => {
    mockResult.value = asError('queue full')
    const { result } = renderHook(() => useJoinQueue(), { wrapper })
    await expect(result.current.mutateAsync({ mode: 'birth_date' })).rejects.toThrow('queue full')
  })

  it('useLatestClusterFormed returns null when none exists', async () => {
    const { result } = renderHook(() => useLatestClusterFormed(), { wrapper })
    await waitFor(() => expect(result.current.data).toBeNull())
  })

  it('useLatestClusterFormed returns the newest unread one', async () => {
    mockResult.value = { data: [{ id: 'n9', cluster_id: 'c1', payload: {} }], error: null }
    const { result } = renderHook(() => useLatestClusterFormed(), { wrapper })
    await waitFor(() => expect(result.current.data?.id).toBe('n9'))
    const client = requireSupabaseMock.mock.results[0].value
    expect(client.from('notifications').is).toHaveBeenCalledWith('read_at', null)
  })

  it('formatAgePrefs renders Any age for nulls and full span', () => {
    expect(formatAgePrefs(null, null)).toBe('Any age')
    expect(formatAgePrefs(18, 99)).toBe('Any age')
    expect(formatAgePrefs(25, 35)).toBe('25 to 35 years')
  })

  it('useSetLocalAgePrefs calls the RPC and invalidates compatible counts', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useSetLocalAgePrefs(), { wrapper })
    result.current.mutate({ min: 25, max: 35 })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('set_local_age_prefs', {
      p_min: 25,
      p_max: 35,
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['local-compatible-count'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['my-clusters', 'u1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['queue-count'] })
  })

  it('useSetLocalAgePrefs propagates an invalid range error', async () => {
    mockResult.value = asError('invalid_age_range')
    const { result } = renderHook(() => useSetLocalAgePrefs(), { wrapper })
    await expect(result.current.mutateAsync({ min: 90, max: 20 })).rejects.toThrow('invalid_age_range')
  })

  it('useLocalCompatibleCount queries the count RPC', async () => {
    mockResult.value = { data: 3, error: null }
    const { result } = renderHook(() => useLocalCompatibleCount('k1', 25, 35), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'get_local_compatible_count',
      { p_queue_key: 'k1', p_min: 25, p_max: 35 },
    )
    await waitFor(() => expect(result.current.count).toBe(3))
  })

  it('useLocalCompatibleCount stays disabled without a queue key', () => {
    const { result } = renderHook(() => useLocalCompatibleCount(null, null, null), { wrapper })
    expect(result.current.count).toBeNull()
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useLocalMatchLine reports other matches for narrowed prefs', async () => {
    mockResult.value = { data: 3, error: null }
    const { result } = renderHook(() => useLocalMatchLine('local', 'k1', 25, 35), { wrapper })
    await waitFor(() => expect(result.current).toBe('3 other matches'))
  })

  it('useLocalMatchLine singularizes one match', async () => {
    mockResult.value = { data: 1, error: null }
    const { result } = renderHook(() => useLocalMatchLine('local', 'k1', 25, 35), { wrapper })
    await waitFor(() => expect(result.current).toBe('1 other match'))
  })

  it('useLocalMatchLine stays null for Any age, full span, and non-filterable modes', () => {
    const { result: any } = renderHook(() => useLocalMatchLine('local', 'k1', null, null), { wrapper })
    expect(any.current).toBeNull()
    const { result: full } = renderHook(() => useLocalMatchLine('local', 'k1', 18, 99), { wrapper })
    expect(full.current).toBeNull()
    const { result: other } = renderHook(() => useLocalMatchLine('birth_year', 'k1', 25, 35), { wrapper })
    expect(other.current).toBeNull()
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useSetOpenMixAgePrefs calls the RPC and invalidates open-mix counts', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useSetOpenMixAgePrefs(), { wrapper })
    result.current.mutate({ min: 25, max: 35 })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('set_open_mix_age_prefs', {
      p_min: 25,
      p_max: 35,
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['open-mix-compatible-count'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['my-clusters', 'u1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['queue-count'] })
  })

  it('useSetOpenMixAgePrefs propagates an invalid range error', async () => {
    mockResult.value = asError('invalid_age_range')
    const { result } = renderHook(() => useSetOpenMixAgePrefs(), { wrapper })
    await expect(result.current.mutateAsync({ min: 90, max: 20 })).rejects.toThrow('invalid_age_range')
  })

  it('useOpenMixCompatibleCount queries the open-mix count RPC', async () => {
    mockResult.value = { data: 3, error: null }
    const { result } = renderHook(() => useOpenMixCompatibleCount('open', 25, 35), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'get_open_mix_compatible_count',
      { p_queue_key: 'open', p_min: 25, p_max: 35 },
    )
    await waitFor(() => expect(result.current.count).toBe(3))
  })

  it('useCompatibleCount routes local mode to the local RPC', async () => {
    mockResult.value = { data: 2, error: null }
    const { result } = renderHook(() => useCompatibleCount('local', 'k1', 25, 35), { wrapper })
    await waitFor(() => expect(result.current.isLoading).toBe(false))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'get_local_compatible_count',
      { p_queue_key: 'k1', p_min: 25, p_max: 35 },
    )
    await waitFor(() => expect(result.current.count).toBe(2))
  })

  it('useLocalMatchLine reports other matches for narrowed open_mix prefs', async () => {
    mockResult.value = { data: 3, error: null }
    const { result } = renderHook(() => useLocalMatchLine('open_mix', 'open', 25, 35), { wrapper })
    await waitFor(() => expect(result.current).toBe('3 other matches'))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'get_open_mix_compatible_count',
      { p_queue_key: 'open', p_min: 25, p_max: 35 },
    )
  })
})

describe('matching error and disabled paths', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    useAuthMock.mockReset()
    useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.test' } as never)
  })

  it('useMyQueueStatus surfaces RPC errors and falls back to [] for null data', async () => {
    mockResult.value = asError('status down')
    const { result, unmount } = renderHook(() => useMyQueueStatus(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('status down')
    unmount()

    queryClient = makeQueryClient()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    mockResult.value = { data: null, error: null }
    const second = renderHook(() => useMyQueueStatus(), { wrapper })
    await waitFor(() => expect(second.result.current.data).toEqual([]))
  })

  it('useMyQueueStatus respects the enabled flag', () => {
    const { result } = renderHook(() => useMyQueueStatus(false), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useMyQueueKeys surfaces RPC errors', async () => {
    mockResult.value = asError('keys down')
    const { result } = renderHook(() => useMyQueueKeys(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
  })

  it('useMyClusters surfaces RPC errors and handles null data', async () => {
    mockResult.value = asError('clusters down')
    const first = renderHook(() => useMyClusters(), { wrapper })
    await waitFor(() => expect(first.result.current.isError).toBe(true))
    first.unmount()

    queryClient = makeQueryClient()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    mockResult.value = { data: null, error: null }
    const second = renderHook(() => useMyClusters(), { wrapper })
    await waitFor(() => expect(second.result.current.data).toEqual([]))
  })

  it('useClusterMembers errors, defaults null data, and stays disabled without a cluster', async () => {
    mockResult.value = asError('members down')
    const first = renderHook(() => useClusterMembers('c1'), { wrapper })
    await waitFor(() => expect(first.result.current.isError).toBe(true))
    first.unmount()

    queryClient = makeQueryClient()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    mockResult.value = { data: null, error: null }
    const second = renderHook(() => useClusterMembers('c1'), { wrapper })
    await waitFor(() => expect(second.result.current.data).toEqual([]))

    requireSupabaseMock.mockClear()
    const off = renderHook(() => useClusterMembers('c1', false), { wrapper })
    expect(off.result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()

    const none = renderHook(() => useClusterMembers(null), { wrapper })
    expect(none.result.current.fetchStatus).toBe('idle')
  })

  it('useQueueCount exposes errors and a zero count for null data', async () => {
    mockResult.value = asError('count down')
    const first = renderHook(() => useQueueCount('local', 'k1'), { wrapper })
    await waitFor(() => expect(first.result.current.isError).toBe(true))
    expect(first.result.current.count).toBeNull()
    first.unmount()

    queryClient = makeQueryClient()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    mockResult.value = { data: null, error: null }
    const second = renderHook(() => useQueueCount('local', 'k1'), { wrapper })
    await waitFor(() => expect(second.result.current.count).toBe(0))
  })

  it('useLatestClusterFormed surfaces errors and respects the enabled flag', async () => {
    mockResult.value = asError('notifications down')
    const first = renderHook(() => useLatestClusterFormed(), { wrapper })
    await waitFor(() => expect(first.result.current.isError).toBe(true))
    first.unmount()

    requireSupabaseMock.mockClear()
    const off = renderHook(() => useLatestClusterFormed(false), { wrapper })
    expect(off.result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('age-pref mutations pass undefined for null bounds', async () => {
    const local = renderHook(() => useSetLocalAgePrefs(), { wrapper })
    await local.result.current.mutateAsync({ min: null, max: null })
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('set_local_age_prefs', {
      p_min: undefined,
      p_max: undefined,
    })

    const open = renderHook(() => useSetOpenMixAgePrefs(), { wrapper })
    await open.result.current.mutateAsync({ min: 30, max: null })
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith(
      'set_open_mix_age_prefs',
      { p_min: 30, p_max: undefined },
    )
  })

  it('set local area forwards a real country code', async () => {
    const { result } = renderHook(() => useSetLocalArea(), { wrapper })
    await result.current.mutateAsync({ area: 'lisbon', countryCode: 'PT' })
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('set_local_area', {
      p_area: 'lisbon',
      p_country_code: 'PT',
    })
  })

  it('mutations skip cache refreshes while signed out', async () => {
    useAuthMock.mockReturnValue({ state: 'signedOut' } as never)
    const spy = vi.spyOn(queryClient, 'invalidateQueries')

    const join = renderHook(() => useJoinQueue(), { wrapper })
    await join.result.current.mutateAsync({ mode: 'birth_date' })
    const leave = renderHook(() => useLeaveQueue(), { wrapper })
    await leave.result.current.mutateAsync('birth_date')
    const prefs = renderHook(() => useSetLocalAgePrefs(), { wrapper })
    await prefs.result.current.mutateAsync({ min: 25, max: 35 })

    expect(spy).not.toHaveBeenCalled()
  })

  it('useCompatibleCount surfaces errors and defaults null data to zero', async () => {
    mockResult.value = asError('compat down')
    const first = renderHook(() => useCompatibleCount('local', 'k1', 25, 35), { wrapper })
    await waitFor(() => expect(first.result.current.isError).toBe(true))
    expect(first.result.current.count).toBeNull()
    first.unmount()

    queryClient = makeQueryClient()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    mockResult.value = { data: null, error: null }
    const second = renderHook(() => useCompatibleCount('open_mix', 'k1', 25, 35), { wrapper })
    await waitFor(() => expect(second.result.current.count).toBe(0))
  })

  it('formatAgePrefs treats a half-open range as Any age', () => {
    expect(formatAgePrefs(null, 30)).toBe('Any age')
    expect(formatAgePrefs(30, null)).toBe('Any age')
    expect(formatAgePrefs(18, 98)).toBe('18 to 98 years')
  })

  it('useLocalMatchLine stays null until the count loads', () => {
    const { result } = renderHook(() => useLocalMatchLine('local', 'k1', 25, 35), { wrapper })
    expect(result.current).toBeNull()
  })
})
