import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import {
  APPEAL_STATUS_LABELS,
  appellantSummary,
  formatAppealError,
  isAppealOverdue,
  originalAction,
  recentReports,
  useAddAppealNote,
  useAdminAppeal,
  useAdminAppealV2,
  useAdminAppeals,
  useAppealsPageV2,
  useAssignAppeal,
  useClaimAppeal,
  useDecideAppeal,
  useMyAppeal,
  useReleaseAppeal,
  useRequestSecondReview,
  useSubmitAppeal,
  type AdminAppealV2Row,
} from './appeals'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))

const requireSupabaseMock = vi.mocked(requireSupabase)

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

function v2Row(overrides: Record<string, unknown> = {}): AdminAppealV2Row {
  return {
    id: 'appeal-1',
    original_action: null,
    appellant: null,
    recent_reports: null,
    ...overrides,
  } as unknown as AdminAppealV2Row
}

describe('appeals', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
  })

  describe('constants and pure helpers', () => {
    it('APPEAL_STATUS_LABELS maps every status to staff-facing copy', () => {
      expect(APPEAL_STATUS_LABELS).toEqual({
        submitted: 'Under review',
        resolved: 'Resolved',
      })
    })

    describe('originalAction', () => {
      it('returns null when the appeal has no linked action', () => {
        expect(originalAction(v2Row())).toBeNull()
      })

      it('fills missing fields with nulls', () => {
        const result = originalAction(
          v2Row({ original_action: { id: 'action-1', action: 'ban' } }),
        )
        expect(result).toEqual({
          id: 'action-1',
          action: 'ban',
          reason: null,
          policy_code: null,
          actor_display_name: null,
          created_at: null,
        })
      })

      it('falls back to the empty action for a non-object payload', () => {
        expect(originalAction(v2Row({ original_action: 'garbage' }))).toEqual({
          id: null,
          action: null,
          reason: null,
          policy_code: null,
          actor_display_name: null,
          created_at: null,
        })
      })

      it('keeps a fully populated action', () => {
        const action = {
          id: 'action-1',
          action: 'suspend',
          reason: 'spam',
          policy_code: 'SPAM',
          actor_display_name: 'Mod',
          created_at: '2026-01-01T00:00:00Z',
        }
        expect(originalAction(v2Row({ original_action: action }))).toEqual(action)
      })
    })

    describe('appellantSummary', () => {
      it('returns defaults when the appellant payload is missing', () => {
        expect(appellantSummary(v2Row({ appellant: null }))).toEqual({
          account_status: 'active',
          restriction_expires_at: null,
          restriction_reason: null,
          roles: [],
          cluster_names: [],
          prior_reports: 0,
          prior_actions: 0,
        })
      })

      it('merges a partial appellant payload over the defaults', () => {
        expect(
          appellantSummary(
            v2Row({
              appellant: { account_status: 'suspended', roles: ['admin'], prior_reports: 4 },
            }),
          ),
        ).toEqual({
          account_status: 'suspended',
          restriction_expires_at: null,
          restriction_reason: null,
          roles: ['admin'],
          cluster_names: [],
          prior_reports: 4,
          prior_actions: 0,
        })
      })

      it('ignores a non-object payload', () => {
        expect(appellantSummary(v2Row({ appellant: 42 })).account_status).toBe('active')
      })
    })

    describe('recentReports', () => {
      it('returns an empty array when reports are not an array', () => {
        expect(recentReports(v2Row({ recent_reports: null }))).toEqual([])
        expect(recentReports(v2Row({ recent_reports: 'nope' }))).toEqual([])
      })

      it('normalizes missing report fields to empty strings', () => {
        expect(recentReports(v2Row({ recent_reports: [{ id: 1, reason: 'spam' }] }))).toEqual([
          { id: '1', reason: 'spam', status: '', created_at: '' },
        ])
      })

      it('keeps complete reports in order', () => {
        const reports = [
          { id: 'r1', reason: 'harassment', status: 'upheld', created_at: '2026-01-01' },
          { id: 'r2', reason: 'spam', status: 'dismissed', created_at: '2026-01-02' },
        ]
        expect(recentReports(v2Row({ recent_reports: reports }))).toEqual(reports)
      })
    })

    describe('isAppealOverdue', () => {
      const past = new Date(Date.now() - 60_000).toISOString()
      const future = new Date(Date.now() + 60_000).toISOString()

      it('is true for a submitted appeal past its review due date', () => {
        expect(isAppealOverdue(past, 'submitted')).toBe(true)
      })

      it('is false when the due date is still in the future', () => {
        expect(isAppealOverdue(future, 'submitted')).toBe(false)
      })

      it('is false without a due date', () => {
        expect(isAppealOverdue(null, 'submitted')).toBe(false)
      })

      it('is false once the appeal is resolved', () => {
        expect(isAppealOverdue(past, 'resolved')).toBe(false)
      })
    })

    describe('formatAppealError', () => {
      it.each([
        ['cannot_claim_appeal', 'That appeal is already assigned or resolved.'],
        ['cannot_release_appeal', 'Only the admin assigned to this appeal can release it.'],
        ['assignee_not_admin', 'Appeals can only be assigned to admins.'],
        ['note_required', 'Write the note before saving it.'],
        ['note_too_long', 'Notes are limited to 2,000 characters.'],
        [
          'second_review_required',
          'Rejecting a ban appeal needs a second admin review first. Request one below.',
        ],
        [
          'second_review_confirm_required',
          'Confirm that a different admin already reviewed this rejection.',
        ],
        ['invalid_policy_code', 'Choose a valid policy category for this decision.'],
      ])('maps %s to friendly copy', (code, expected) => {
        expect(formatAppealError(new Error(code))).toBe(expected)
      })

      it('reads the message off a plain error-like object', () => {
        expect(formatAppealError({ message: 'note_required' })).toBe(
          'Write the note before saving it.',
        )
      })

      it('passes through an unrecognized message on an Error', () => {
        expect(formatAppealError(new Error('network down'))).toBe('network down')
      })

      it('stringifies non-error values', () => {
        expect(formatAppealError('plain failure')).toBe('plain failure')
      })
    })
  })

  describe('useMyAppeal', () => {
    it('loads the signed-in user appeals', async () => {
      mockResult.value = { data: [{ id: 'a1' }, { id: 'a2' }], error: null }
      const { result } = renderHook(() => useMyAppeal(), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual([{ id: 'a1' }, { id: 'a2' }])
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('get_my_appeal')
    })

    it('normalizes a null payload to an empty list', async () => {
      mockResult.value = { data: null, error: null }
      const { result } = renderHook(() => useMyAppeal(), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual([])
    })

    it('surfaces a query error', async () => {
      mockResult.value = asError('boom')
      const { result } = renderHook(() => useMyAppeal(), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('boom')
    })
  })

  describe('useSubmitAppeal', () => {
    it('submits details and invalidates every appeals query', async () => {
      mockResult.value = { data: { id: 'new-appeal' }, error: null }
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => useSubmitAppeal(), { wrapper })

      let submitted: unknown
      await act(async () => {
        submitted = await result.current.mutateAsync('Please reconsider')
      })

      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('submit_appeal', {
        p_details: 'Please reconsider',
      })
      expect(submitted).toEqual({ id: 'new-appeal' })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['appeals'] })
    })

    it('rejects when the RPC fails', async () => {
      mockResult.value = asError('appeal_failed')
      const { result } = renderHook(() => useSubmitAppeal(), { wrapper })
      await expect(result.current.mutateAsync('details')).rejects.toThrow('appeal_failed')
    })
  })

  describe('useAdminAppeals', () => {
    it('passes an undefined status and computed offset for "all"', async () => {
      const filters = { status: 'all', order: 'desc', page: 3, pageSize: 10 } as const
      const { result } = renderHook(() => useAdminAppeals(filters), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('list_appeals_page', {
        p_status: undefined,
        p_order: 'desc',
        p_limit: 10,
        p_offset: 20,
      })
    })

    it('passes a specific status and ascending order', async () => {
      const filters = { status: 'resolved', order: 'asc', page: 1, pageSize: 25 } as const
      const { result } = renderHook(() => useAdminAppeals(filters), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('list_appeals_page', {
        p_status: 'resolved',
        p_order: 'asc',
        p_limit: 25,
        p_offset: 0,
      })
    })

    it('surfaces a queue error', async () => {
      mockResult.value = asError('queue_down')
      const filters = { status: 'all', order: 'desc', page: 1, pageSize: 10 } as const
      const { result } = renderHook(() => useAdminAppeals(filters), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('queue_down')
    })
  })

  describe('useAdminAppeal', () => {
    it('loads one appeal by id', async () => {
      mockResult.value = { data: [{ id: 'appeal-1', status: 'submitted' }], error: null }
      const { result } = renderHook(() => useAdminAppeal('appeal-1'), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual({ id: 'appeal-1', status: 'submitted' })
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('get_admin_appeal', { p_appeal_id: 'appeal-1' })
    })

    it('returns null when the RPC returns no row', async () => {
      mockResult.value = { data: [], error: null }
      const { result } = renderHook(() => useAdminAppeal('missing'), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toBeNull()
    })

    it('stays idle without an id', () => {
      const { result } = renderHook(() => useAdminAppeal(undefined), { wrapper })
      expect(result.current.fetchStatus).toBe('idle')
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('surfaces a detail error', async () => {
      mockResult.value = asError('not_found')
      const { result } = renderHook(() => useAdminAppeal('appeal-1'), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('not_found')
    })
  })

  describe('useAdminAppealV2', () => {
    it('loads the v2 case shape', async () => {
      mockResult.value = { data: [{ id: 'appeal-1', second_review_requested_at: null }], error: null }
      const { result } = renderHook(() => useAdminAppealV2('appeal-1'), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual({ id: 'appeal-1', second_review_requested_at: null })
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('get_admin_appeal_v2', { p_appeal_id: 'appeal-1' })
    })

    it('returns null when the RPC returns no row', async () => {
      mockResult.value = { data: null, error: null }
      const { result } = renderHook(() => useAdminAppealV2('gone'), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toBeNull()
    })

    it('stays idle without an id', () => {
      const { result } = renderHook(() => useAdminAppealV2(undefined), { wrapper })
      expect(result.current.fetchStatus).toBe('idle')
    })

    it('surfaces a detail error', async () => {
      mockResult.value = asError('case_down')
      const { result } = renderHook(() => useAdminAppealV2('appeal-1'), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('case_down')
    })
  })

  describe('useAppealsPageV2', () => {
    const expectedFilters = { status: null, assignee: 'all', sla: 'all_open', order: 'desc' }

    it('requests the first page with normalized defaults and a null cursor', async () => {
      const { result } = renderHook(() => useAppealsPageV2({}, 2), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('list_appeals_page_v2', {
        p_filters: expectedFilters,
        p_limit: 2,
        p_cursor: null,
      })
      expect(result.current.hasNextPage).toBe(false)
    })

    it('normalizes provided filters', async () => {
      const { result } = renderHook(
        () =>
          useAppealsPageV2({ status: 'submitted', assignee: 'admin-1', sla: 'overdue', order: 'asc' }),
        { wrapper },
      )
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('list_appeals_page_v2', {
        p_filters: { status: 'submitted', assignee: 'admin-1', sla: 'overdue', order: 'asc' },
        p_limit: 25,
        p_cursor: null,
      })
    })

    it('advances the cursor while a full page is returned', async () => {
      mockResult.value = {
        data: [
          { id: 'a1', created_at: '2026-01-01T00:00:00Z' },
          { id: 'a2', created_at: '2026-01-02T00:00:00Z' },
        ],
        error: null,
      }
      const { result } = renderHook(() => useAppealsPageV2({}, 2), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.hasNextPage).toBe(true)

      mockResult.value = { data: [{ id: 'a3', created_at: '2026-01-03T00:00:00Z' }], error: null }
      await act(async () => {
        await result.current.fetchNextPage()
      })

      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenLastCalledWith('list_appeals_page_v2', {
        p_filters: expectedFilters,
        p_limit: 2,
        p_cursor: { created_at: '2026-01-02T00:00:00Z', id: 'a2' },
      })
      await waitFor(() => expect(result.current.data?.pages).toHaveLength(2))
      expect(result.current.hasNextPage).toBe(false)
    })

    it('surfaces a page error', async () => {
      mockResult.value = asError('page_down')
      const { result } = renderHook(() => useAppealsPageV2({}), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('page_down')
    })
  })

  describe('decision mutations', () => {
    it('useDecideAppeal sends the decision and refreshes every affected surface', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => useDecideAppeal(), { wrapper })

      await act(async () => {
        await result.current.mutateAsync({
          p_appeal_id: 'appeal-1',
          p_accept: false,
          p_response: 'Sorry, no',
          p_internal_note: 'spam',
          p_decision_reason_code: 'SPAM',
          p_second_review_confirmed: true,
        })
      })

      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('decide_appeal', {
        p_appeal_id: 'appeal-1',
        p_accept: false,
        p_response: 'Sorry, no',
        p_internal_note: 'spam',
        p_decision_reason_code: 'SPAM',
        p_second_review_confirmed: true,
      })
      for (const queryKey of [
        ['admin', 'appeals'],
        ['admin', 'appeals-v2'],
        ['appeals'],
        ['access'],
        ['moderation'],
      ]) {
        expect(spy).toHaveBeenCalledWith({ queryKey })
      }
    })

    it('useDecideAppeal throws the RPC message', async () => {
      mockResult.value = asError('second_review_required')
      const { result } = renderHook(() => useDecideAppeal(), { wrapper })
      await expect(
        result.current.mutateAsync({
          p_appeal_id: 'appeal-1',
          p_accept: false,
          p_response: 'no',
        }),
      ).rejects.toThrow('second_review_required')
    })
  })

  describe('appeal workflow mutations', () => {
    it.each([
      ['claim_appeal', useClaimAppeal, { p_appeal_id: 'appeal-1' }],
      ['release_appeal', useReleaseAppeal, { p_appeal_id: 'appeal-1' }],
      [
        'assign_appeal',
        useAssignAppeal,
        { p_appeal_id: 'appeal-1', p_assignee: 'admin-2', p_reason: 'second pair of eyes' },
      ],
      ['add_appeal_note', useAddAppealNote, { p_appeal_id: 'appeal-1', p_note: 'chasing' }],
      ['request_appeal_second_review', useRequestSecondReview, { p_appeal_id: 'appeal-1' }],
    ] as const)('%s calls the RPC with its args and refreshes the queue', async (rpc, hook, args) => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => hook(), { wrapper })

      await act(async () => {
        await result.current.mutateAsync(args)
      })

      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith(rpc, args)
      expect(spy).toHaveBeenCalledWith({ queryKey: ['admin', 'appeals'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['admin', 'appeals-v2'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['moderation'] })
    })

    it.each([
      ['claim_appeal', useClaimAppeal, { p_appeal_id: 'appeal-1' }],
      ['release_appeal', useReleaseAppeal, { p_appeal_id: 'appeal-1' }],
      [
        'assign_appeal',
        useAssignAppeal,
        { p_appeal_id: 'appeal-1', p_assignee: 'admin-2', p_reason: 'why' },
      ],
      ['add_appeal_note', useAddAppealNote, { p_appeal_id: 'appeal-1', p_note: 'note' }],
      ['request_appeal_second_review', useRequestSecondReview, { p_appeal_id: 'appeal-1' }],
    ] as const)('%s rejects with the RPC message', async (_rpc, hook, args) => {
      mockResult.value = asError('cannot_claim_appeal')
      const { result } = renderHook(() => hook(), { wrapper })
      await expect(result.current.mutateAsync(args)).rejects.toThrow('cannot_claim_appeal')
    })
  })
})
