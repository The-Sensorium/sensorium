import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { useAuth } from '../app/auth-context'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import {
  accessKey,
  activeSessionRoles,
  hasCapability,
  sessionRoleShell,
  SESSION_ROLE_DESCRIPTIONS,
  SESSION_ROLE_LABELS,
  SESSION_ROLES,
  useMyAccess,
  type MyAccessRow,
  type SessionRole,
} from './access'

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
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
}

function wrapper({ children }: { children?: ReactNode }) {
  return createElement(QueryClientProvider, { client: queryClient }, children)
}

function access(row: Partial<MyAccessRow>): MyAccessRow {
  return {
    capabilities: [],
    available_session_roles: [],
    ...row,
  } as MyAccessRow
}

describe('access helpers', () => {
  it('scopes the query key by user id', () => {
    expect(accessKey('u1')).toEqual(['access', 'u1'])
    expect(accessKey('u1')).not.toEqual(accessKey('u2'))
  })

  it('hasCapability is false for missing access and missing capabilities', () => {
    expect(hasCapability(null, 'can_moderate')).toBe(false)
    expect(hasCapability(undefined, 'can_moderate')).toBe(false)
    expect(hasCapability(access({}), 'can_moderate')).toBe(false)
  })

  it('hasCapability reads the capability list', () => {
    const row = access({ capabilities: ['can_moderate', 'can_view_audit_log'] })
    expect(hasCapability(row, 'can_moderate')).toBe(true)
    expect(hasCapability(row, 'can_manage_roles')).toBe(false)
  })

  it('activeSessionRoles orders roles member to admin regardless of input order', () => {
    const row = access({ available_session_roles: ['admin', 'member'] as SessionRole[] })
    expect(activeSessionRoles(row)).toEqual(['member', 'admin'])
  })

  it('activeSessionRoles drops unknown roles and handles missing access', () => {
    const row = access({ available_session_roles: ['moderator', 'owner'] as SessionRole[] })
    expect(activeSessionRoles(row)).toEqual(['moderator'])
    expect(activeSessionRoles(null)).toEqual([])
    expect(activeSessionRoles(undefined)).toEqual([])
  })

  it('maps each role to its shell path', () => {
    expect(sessionRoleShell('member')).toBe('/home')
    expect(sessionRoleShell('moderator')).toBe('/moderator')
    expect(sessionRoleShell('admin')).toBe('/admin')
  })

  it('labels and describes every selectable role', () => {
    expect(SESSION_ROLES).toEqual(['member', 'moderator', 'admin'])
    for (const role of SESSION_ROLES) {
      expect(SESSION_ROLE_LABELS[role].length).toBeGreaterThan(0)
      expect(SESSION_ROLE_DESCRIPTIONS[role].length).toBeGreaterThan(0)
    }
  })
})

describe('useMyAccess', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    useAuthMock.mockReset()
    useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.test' } as never)
  })

  it('reads the signed-in user’s access row', async () => {
    mockResult.value = { data: [{ user_id: 'u1', capabilities: ['can_moderate'] }], error: null }
    const { result } = renderHook(() => useMyAccess(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.user_id).toBe('u1')
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('get_my_access')
  })

  it('returns null when the RPC yields no row', async () => {
    mockResult.value = { data: [], error: null }
    const { result } = renderHook(() => useMyAccess(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })

  it('surfaces an RPC error', async () => {
    mockResult.value = asError('access failed')
    const { result } = renderHook(() => useMyAccess(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('access failed')
  })

  it('stays disabled while signed out', () => {
    useAuthMock.mockReturnValue({ state: 'signedOut' } as never)
    const { result } = renderHook(() => useMyAccess(), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })
})
