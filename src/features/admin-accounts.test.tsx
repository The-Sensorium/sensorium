import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor, act } from '@testing-library/react'
import type { ReactNode } from 'react'
import { requireSupabase } from '../lib/supabase'
import { asError, initialMockResult, makeSupabaseClient, type MockSupabaseResult } from '../test/supabase-client'
import {
  staffBaseFromPath,
  useAccountHistory,
  useLiftRestriction,
  useStaffAccountDetail,
  useStaffAccountSearch,
  useStaffBase,
} from './admin-accounts'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))

const location = vi.hoisted(() => ({ pathname: '/admin' }))
vi.mock('react-router', () => ({ useLocation: () => location }))

const requireSupabaseMock = vi.mocked(requireSupabase)
let mockResult: { value: MockSupabaseResult }
let queryClient: QueryClient
let client: ReturnType<typeof makeSupabaseClient>

function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
}

function wrapper({ children }: { children?: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

beforeEach(() => {
  queryClient = makeQueryClient()
  mockResult = initialMockResult()
  client = makeSupabaseClient(mockResult)
  requireSupabaseMock.mockReset()
  requireSupabaseMock.mockReturnValue(client as never)
  location.pathname = '/admin'
})

describe('staffBaseFromPath', () => {
  it.each([
    ['/moderator', '/moderator'],
    ['/moderator/reports/r1', '/moderator'],
    ['/admin', '/admin'],
    ['/admin/accounts/u1', '/admin'],
    ['/', '/admin'],
    ['/settings', '/admin'],
  ])('maps %s to %s', (pathname, expected) => {
    expect(staffBaseFromPath(pathname)).toBe(expected)
  })
})

describe('useStaffBase', () => {
  it('reads the staff base from the current path', () => {
    location.pathname = '/moderator/queue'
    const moderator = renderHook(() => useStaffBase(), { wrapper })
    expect(moderator.result.current).toBe('/moderator')

    location.pathname = '/admin/queue'
    const admin = renderHook(() => useStaffBase(), { wrapper })
    expect(admin.result.current).toBe('/admin')
  })
})

describe('useStaffAccountSearch', () => {
  it('searches with the trimmed query once it is two characters', async () => {
    mockResult.value = {
      data: [{ user_id: 'u1', display_name: 'Rio', email: 'rio@example.test', account_status: 'active', roles: [] }],
      error: null,
    }

    const { result } = renderHook(() => useStaffAccountSearch('  ri  '), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([
      { user_id: 'u1', display_name: 'Rio', email: 'rio@example.test', account_status: 'active', roles: [] },
    ])
    expect(client.rpc).toHaveBeenCalledWith('search_accounts_v2', { p_query: 'ri', p_limit: 8 })
  })

  it('passes a custom page size', async () => {
    const { result } = renderHook(() => useStaffAccountSearch('rio', 3), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(client.rpc).toHaveBeenCalledWith('search_accounts_v2', { p_query: 'rio', p_limit: 3 })
  })

  it('stays idle until the trimmed query has two characters', () => {
    const { result } = renderHook(() => useStaffAccountSearch('  r  '), { wrapper })

    expect(result.current.fetchStatus).toBe('idle')
    expect(client.rpc).not.toHaveBeenCalled()
  })

  it('surfaces search failures', async () => {
    mockResult.value = asError('search boom')

    const { result } = renderHook(() => useStaffAccountSearch('rio'), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('search boom')
  })
})

describe('useStaffAccountDetail', () => {
  const detail = {
    user_id: 'u1',
    display_name: 'Rio',
    email: 'rio@example.test',
    account_created_at: '2025-01-01T00:00:00Z',
    account_status: 'active',
    restriction_expires_at: null,
    restriction_reason: null,
    roles: [],
    cluster_names: ['Aurora'],
    open_reports_against: 0,
    total_reports_against: 2,
    reports_filed: 1,
    enforcement_count: 0,
    appeals_count: 0,
  }

  it('loads the first detail row for a user', async () => {
    mockResult.value = { data: [detail], error: null }

    const { result } = renderHook(() => useStaffAccountDetail('u1'), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(detail)
    expect(client.rpc).toHaveBeenCalledWith('get_staff_account_detail', { p_user_id: 'u1' })
  })

  it('returns null when the RPC yields no rows', async () => {
    mockResult.value = { data: [], error: null }

    const { result } = renderHook(() => useStaffAccountDetail('u1'), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })

  it('does not fetch without a user id', () => {
    const { result } = renderHook(() => useStaffAccountDetail(undefined), { wrapper })

    expect(result.current.fetchStatus).toBe('idle')
    expect(client.rpc).not.toHaveBeenCalled()
  })

  it('surfaces detail failures', async () => {
    mockResult.value = asError('detail boom')

    const { result } = renderHook(() => useStaffAccountDetail('u1'), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('detail boom')
  })
})

describe('useAccountHistory', () => {
  const firstPage = [
    { entry_id: 'e1', created_at: '2026-01-01T00:00:00Z', kind: 'report', summary: 'one', status: 'pending', report_id: 'r1', appeal_id: null },
    { entry_id: 'e2', created_at: '2026-01-02T00:00:00Z', kind: 'report', summary: 'two', status: 'actioned', report_id: 'r2', appeal_id: null },
  ]

  it('loads a page and exposes the entry_id cursor through getNextPageParam', async () => {
    mockResult.value = { data: firstPage, error: null }

    const { result } = renderHook(() => useAccountHistory('u1', 2), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.pages).toEqual([firstPage])
    expect(result.current.hasNextPage).toBe(true)
    expect(client.rpc).toHaveBeenCalledWith('get_account_moderation_history', {
      p_user_id: 'u1',
      p_limit: 2,
      p_cursor: null,
    })

    mockResult.value = {
      data: [{ entry_id: 'e3', created_at: '2026-01-03T00:00:00Z', kind: 'appeal', summary: 'three', status: 'submitted', report_id: null, appeal_id: 'a1' }],
      error: null,
    }
    await act(async () => {
      await result.current.fetchNextPage()
    })

    expect(client.rpc).toHaveBeenLastCalledWith('get_account_moderation_history', {
      p_user_id: 'u1',
      p_limit: 2,
      p_cursor: { created_at: '2026-01-02T00:00:00Z', id: 'e2' },
    })
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2))
    expect(result.current.hasNextPage).toBe(false)
  })

  it('has no next page when the first page is short', async () => {
    mockResult.value = { data: [firstPage[0]], error: null }

    const { result } = renderHook(() => useAccountHistory('u1', 2), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.hasNextPage).toBe(false)
  })

  it('does not fetch without a user id', () => {
    const { result } = renderHook(() => useAccountHistory(undefined), { wrapper })

    expect(result.current.fetchStatus).toBe('idle')
    expect(client.rpc).not.toHaveBeenCalled()
  })

  it('surfaces history failures', async () => {
    mockResult.value = asError('history boom')

    const { result } = renderHook(() => useAccountHistory('u1'), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('history boom')
  })
})

describe('useLiftRestriction', () => {
  it('calls lift_account_restriction and invalidates moderation plus access', async () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useLiftRestriction(), { wrapper })

    const args = { p_user_id: 'u1', p_reason: 'served time' }
    await act(async () => {
      await result.current.mutateAsync(args)
    })

    expect(client.rpc).toHaveBeenCalledWith('lift_account_restriction', args)
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['moderation'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['access'] })
  })

  it('rejects with the RPC error', async () => {
    mockResult.value = asError('lift boom')
    const { result } = renderHook(() => useLiftRestriction(), { wrapper })

    await expect(result.current.mutateAsync({ p_user_id: 'u1', p_reason: 'x' })).rejects.toMatchObject({
      message: 'lift boom',
    })
  })
})
