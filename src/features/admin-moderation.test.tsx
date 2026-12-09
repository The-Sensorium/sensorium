import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor, act } from '@testing-library/react'
import type { ReactNode } from 'react'
import { requireSupabase } from '../lib/supabase'
import { asError, initialMockResult, makeSupabaseClient, type MockSupabaseResult } from '../test/supabase-client'
import {
  MODERATION_SEVERITY_LABELS,
  MODERATION_SEVERITY_ORDER,
  PLATFORM_ROLE_LABELS,
  REPORT_STATUS_LABELS,
  REPORT_STATUS_ORDER,
  TARGET_KIND_LABELS,
  auditRowsToCsv,
  commentSummary,
  formatError,
  isBreached,
  moderationKey,
  postSummary,
  reporterSummary,
  targetSummary,
  useAccountSearch,
  useAddCaseNote,
  useAdminOpsHealth,
  useApplyRestriction,
  useAssignCase,
  useCaseTimeline,
  useClaimReport,
  useDeleteCaseNote,
  useEditCaseNote,
  useEscalateCase,
  useGrantRole,
  useHideMessage,
  useHidePost,
  useHidePostComment,
  useIssueWarning,
  useModeratedMessage,
  useModerationAudit,
  useModerationAuditV2,
  useModerationCaseV2,
  useModerationPolicies,
  useModerationQueue,
  useModerationQueueV2,
  useModerationReport,
  useReleaseReport,
  useResolveReport,
  useRestoreMessage,
  useRestorePost,
  useRestorePostComment,
  useRevokeRole,
  useRoleAssignments,
  useSetCaseSeverity,
  useStaffModerationSummary,
  useStaffReviewers,
  type ModerationAuditV2Row,
} from './admin-moderation'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))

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
})

describe('postSummary', () => {
  it('returns null when the case has no post', () => {
    expect(postSummary({ post: null } as never)).toBeNull()
  })

  it('merges stored fields over the empty fallback', () => {
    const summary = postSummary({
      post: {
        id: 'p1',
        title: 'Hello',
        content: 'body',
        image_path: 'posts/p1.jpg',
        author_id: 'u1',
        author_display_name: 'Rio',
        cluster_id: 'c1',
        cluster_name: 'Aurora',
        moderation_status: 'visible',
        created_at: '2026-01-01T00:00:00Z',
      },
    } as never)

    expect(summary).toMatchObject({
      id: 'p1',
      title: 'Hello',
      content: 'body',
      image_path: 'posts/p1.jpg',
      author_id: 'u1',
      author_display_name: 'Rio',
      cluster_id: 'c1',
      cluster_name: 'Aurora',
      moderation_status: 'visible',
      created_at: '2026-01-01T00:00:00Z',
    })
    expect(summary?.gif_url).toBeNull()
    expect(summary?.deleted_at).toBeNull()
  })

  it('falls back to the empty post when the JSON is not an object', () => {
    const summary = postSummary({ post: 'unexpected' } as never)
    expect(summary).toEqual({
      id: null,
      title: null,
      content: null,
      image_path: null,
      gif_url: null,
      author_id: null,
      author_display_name: null,
      cluster_id: null,
      cluster_name: null,
      moderation_status: null,
      deleted_at: null,
      created_at: null,
    })
  })
})

describe('commentSummary', () => {
  it('returns null when the case has no comment', () => {
    expect(commentSummary({ comment: null } as never)).toBeNull()
  })

  it('merges stored comment fields over the empty fallback', () => {
    const summary = commentSummary({
      comment: {
        id: 'cm1',
        content: 'a comment',
        post_id: 'p1',
        post_title: 'Hello',
        post_snippet: 'hello world',
        author_display_name: 'Rio',
        created_at: '2026-02-01T00:00:00Z',
      },
    } as never)

    expect(summary).toMatchObject({
      id: 'cm1',
      content: 'a comment',
      post_id: 'p1',
      post_title: 'Hello',
      post_snippet: 'hello world',
      author_display_name: 'Rio',
      created_at: '2026-02-01T00:00:00Z',
    })
    expect(summary?.image_path).toBeNull()
    expect(summary?.gif_url).toBeNull()
    expect(summary?.deleted_at).toBeNull()
  })
})

describe('reporterSummary', () => {
  it('returns the empty reporter when none is stored', () => {
    expect(reporterSummary({ reporter: null } as never)).toEqual({
      id: null,
      display_name: null,
      account_created_at: null,
      cluster_names: [],
      reports_30d: 0,
      total_reports: 0,
      dismissed_reports: 0,
    })
  })

  it('merges partial reporter counters and arrays', () => {
    expect(
      reporterSummary({
        reporter: { id: 'u1', display_name: 'Rio', reports_30d: 3, cluster_names: ['Aurora'] },
      } as never),
    ).toEqual({
      id: 'u1',
      display_name: 'Rio',
      account_created_at: null,
      cluster_names: ['Aurora'],
      reports_30d: 3,
      total_reports: 0,
      dismissed_reports: 0,
    })
  })
})

describe('targetSummary', () => {
  it('defaults account status to active without stored target data', () => {
    expect(targetSummary({ target: null } as never)).toEqual({
      id: null,
      display_name: null,
      account_status: 'active',
      restriction_expires_at: null,
      restriction_reason: null,
      roles: [],
      cluster_names: [],
      prior_reports: 0,
      prior_actions: 0,
    })
  })

  it('keeps stored restrictions, roles and prior counts', () => {
    expect(
      targetSummary({
        target: {
          id: 'u1',
          display_name: 'Rio',
          account_status: 'suspended',
          restriction_reason: 'spam',
          restriction_expires_at: '2026-03-01T00:00:00Z',
          roles: ['moderator'],
          cluster_names: ['Aurora'],
          prior_reports: 4,
          prior_actions: 2,
        },
      } as never),
    ).toEqual({
      id: 'u1',
      display_name: 'Rio',
      account_status: 'suspended',
      restriction_expires_at: '2026-03-01T00:00:00Z',
      restriction_reason: 'spam',
      roles: ['moderator'],
      cluster_names: ['Aurora'],
      prior_reports: 4,
      prior_actions: 2,
    })
  })
})

describe('isBreached', () => {
  const past = new Date(Date.now() - 60_000).toISOString()
  const future = new Date(Date.now() + 60_000).toISOString()

  it('is true only for an overdue open report', () => {
    expect(isBreached(past, 'pending')).toBe(true)
    expect(isBreached(past, 'reviewing')).toBe(true)
  })

  it('is false for closed reports, future deadlines and missing deadlines', () => {
    expect(isBreached(past, 'actioned')).toBe(false)
    expect(isBreached(past, 'dismissed')).toBe(false)
    expect(isBreached(future, 'pending')).toBe(false)
    expect(isBreached(null, 'pending')).toBe(false)
  })
})

describe('label maps and orders', () => {
  it('exposes the canonical report statuses', () => {
    expect(REPORT_STATUS_LABELS).toEqual({
      pending: 'Pending',
      reviewing: 'Reviewing',
      actioned: 'Actioned',
      dismissed: 'Dismissed',
    })
    expect(REPORT_STATUS_ORDER).toEqual(['pending', 'reviewing', 'actioned', 'dismissed'])
  })

  it('orders severity from most to least urgent', () => {
    expect(MODERATION_SEVERITY_LABELS).toEqual({
      low: 'Low',
      medium: 'Medium',
      high: 'High',
      urgent: 'Urgent',
    })
    expect(MODERATION_SEVERITY_ORDER).toEqual(['urgent', 'high', 'medium', 'low'])
  })

  it('labels target kinds and platform roles', () => {
    expect(TARGET_KIND_LABELS).toEqual({
      member: 'Member',
      message: 'Message',
      post: 'Post',
      comment: 'Comment',
    })
    expect(PLATFORM_ROLE_LABELS).toEqual({ moderator: 'Moderator', admin: 'Admin' })
  })

  it('builds the shared moderation query key', () => {
    expect(moderationKey()).toEqual(['moderation'])
  })
})

function csvRow(overrides: Partial<ModerationAuditV2Row> = {}): ModerationAuditV2Row {
  return {
    id: 'a-1',
    created_at: '2026-09-11T18:00:00Z',
    actor_id: 'mod-1',
    actor_display_name: 'Staff',
    target_user_id: 'u-1',
    target_display_name: 'Rio',
    report_id: 'r-1',
    appeal_id: null,
    message_id: null,
    post_id: null,
    comment_id: null,
    action: 'warning_issued',
    reason: 'spam warning',
    metadata: { type: 'warning' },
    policy_code: 'spam',
    ...overrides,
  } as ModerationAuditV2Row
}

describe('auditRowsToCsv', () => {
  it('emits the header and one row with the policy code', () => {
    const csv = auditRowsToCsv([csvRow()])
    const [header, line] = csv.split('\n')
    expect(header).toBe('id,created_at,action,actor_id,actor,target_user_id,target,report_id,appeal_id,reason,policy_code')
    expect(line).toBe('a-1,2026-09-11T18:00:00Z,warning_issued,mod-1,Staff,u-1,Rio,r-1,,spam warning,spam')
  })

  it('emits only the header for no rows', () => {
    expect(auditRowsToCsv([])).toBe(
      'id,created_at,action,actor_id,actor,target_user_id,target,report_id,appeal_id,reason,policy_code',
    )
  })

  it('leaves a missing policy code empty', () => {
    const [, line] = auditRowsToCsv([csvRow({ policy_code: null })]).split('\n')
    expect(line.endsWith(',')).toBe(true)
  })

  it('quotes cells containing commas, quotes and newlines', () => {
    const csv = auditRowsToCsv([
      csvRow({
        actor_display_name: 'Staff, "Lead"',
        reason: 'first line\nsecond line',
        target_display_name: null,
      }),
    ])

    expect(csv).toContain('"Staff, ""Lead"""')
    expect(csv).toContain('"first line\nsecond line"')
    expect(csv).toContain(',u-1,,')
  })
})

describe('formatError', () => {
  it.each([
    ['last_admin_required', 'Action blocked: you cannot remove the last active admin.'],
    ['cannot_grant_self', 'Action blocked: you cannot assign a role to yourself.'],
    ['cannot_revoke_self', 'Action blocked: you cannot revoke your own role.'],
    ['already_assigned', 'That role is already assigned to this user.'],
    ['user_not_found', 'No account found with that email address.'],
    ['insufficient_permission', 'Your account no longer has permission for this action.'],
    ['account_inactive', 'Your account is restricted and you can\u2019t perform staff actions right now.'],
    ['cannot_unban', 'Only an admin can lift a permanent ban.'],
    ['cannot_restrict_staff', 'Only an admin can suspend a staff member.'],
    ['expiry_required', 'A temporary suspension needs an end date.'],
    ['suspension_too_long', 'Temporary suspensions are limited to 7 days.'],
    ['restriction_limit', 'Temporary suspensions are limited to 7 days.'],
    ['cannot_resolve_not_assigned_to_you', 'Only the moderator assigned to this case can resolve it.'],
    ['restriction_not_active', 'That account is already active; there is nothing to lift.'],
    ['report_message_mismatch', 'That action does not match the message reported in this case.'],
    ['report_target_mismatch', 'That action does not match the account reported in this case.'],
    ['note_required', 'Write the note before saving it.'],
    ['note_too_long', 'Notes are limited to 2,000 characters.'],
    ['note_not_found', 'That note could not be found.'],
    ['note_deleted', 'That note has already been deleted.'],
    ['reason_required', 'A short reason is required so the audit trail stays useful.'],
    ['reason_too_long', 'Reasons are limited to 2,000 characters.'],
    ['assignee_not_staff', 'Cases can only be assigned to moderators or admins.'],
    ['cannot_escalate_not_assigned_to_you', 'Only the assigned moderator or an admin can escalate this case.'],
    ['cannot_retriage_not_assigned_to_you', 'Only the assigned moderator or an admin can change severity.'],
    ['report_post_mismatch', 'That action does not match the post reported in this case.'],
    ['report_comment_mismatch', 'That action does not match the comment reported in this case.'],
    ['post_not_found_or_already_hidden', 'That post is already hidden or no longer exists.'],
    ['post_not_found_or_not_hidden', 'That post is not hidden or no longer exists.'],
    ['comment_not_found_or_already_hidden', 'That comment is already hidden or no longer exists.'],
    ['comment_not_found_or_not_hidden', 'That comment is not hidden or no longer exists.'],
    ['invalid_policy_code', 'Choose a valid policy category for this action.'],
    ['report_not_open', 'That report is already closed.'],
    ['appeal_not_found', 'That appeal could not be found.'],
    ['appeal_already_resolved', 'That appeal has already been decided.'],
    ['response_required', 'A response for the appellant is required.'],
    ['response_too_long', 'Responses are limited to 2,000 characters.'],
  ])('maps %s to friendly copy', (code, expected) => {
    expect(formatError({ message: code })).toBe(expected)
  })

  it('matches known codes inside a longer driver message', () => {
    expect(formatError(new Error('P0001: note_required (line 4)'))).toBe('Write the note before saving it.')
  })

  it('passes unknown messages through from every input shape', () => {
    expect(formatError(new Error('boom'))).toBe('boom')
    expect(formatError({ message: 'boom' })).toBe('boom')
    expect(formatError('boom')).toBe('boom')
    expect(formatError(null)).toBe('null')
    expect(formatError(42)).toBe('42')
  })
})

describe('useModerationQueue', () => {
  it('requests the first page and exposes a cursor when the page is full', async () => {
    mockResult.value = {
      data: [
        { id: 'r2', created_at: '2026-01-02T00:00:00Z' },
        { id: 'r1', created_at: '2026-01-01T00:00:00Z' },
      ],
      error: null,
    }

    const { result } = renderHook(() => useModerationQueue({ status: 'pending', order: 'asc', limit: 2 }), {
      wrapper,
    })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(client.rpc).toHaveBeenCalledWith('get_moderation_queue', {
      p_status: 'pending',
      p_order: 'asc',
      p_limit: 2,
      p_cursor_created_at: undefined,
      p_cursor_id: undefined,
    })
    expect(result.current.hasNextPage).toBe(true)

    mockResult.value = { data: [{ id: 'r0', created_at: '2025-12-31T00:00:00Z' }], error: null }
    await act(async () => {
      await result.current.fetchNextPage()
    })

    expect(client.rpc).toHaveBeenLastCalledWith('get_moderation_queue', {
      p_status: 'pending',
      p_order: 'asc',
      p_limit: 2,
      p_cursor_created_at: '2026-01-01T00:00:00Z',
      p_cursor_id: 'r1',
    })
    await waitFor(() => expect(result.current.data?.pages).toHaveLength(2))
    expect(result.current.hasNextPage).toBe(false)
  })

  it('has no next page when the page is short', async () => {
    mockResult.value = { data: [{ id: 'r1', created_at: '2026-01-01T00:00:00Z' }], error: null }

    const { result } = renderHook(() => useModerationQueue({ limit: 25 }), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.hasNextPage).toBe(false)
  })

  it('surfaces queue failures', async () => {
    mockResult.value = asError('queue boom')

    const { result } = renderHook(() => useModerationQueue({}), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('queue boom')
  })
})

describe('useAdminOpsHealth', () => {
  const health = {
    reports_breached_open: 2,
    appeals_overdue_open: 1,
    email_queued: 4,
    push_queued: 0,
  }

  it('returns the first health row', async () => {
    mockResult.value = { data: [health, { reports_breached_open: 99 }], error: null }

    const { result } = renderHook(() => useAdminOpsHealth(), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(health)
    expect(client.rpc).toHaveBeenCalledWith('get_admin_ops_health')
  })

  it('returns null when the RPC has no rows', async () => {
    mockResult.value = { data: [], error: null }

    const { result } = renderHook(() => useAdminOpsHealth(), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })

  it('does not fetch when disabled', () => {
    const { result } = renderHook(() => useAdminOpsHealth(false), { wrapper })

    expect(result.current.fetchStatus).toBe('idle')
    expect(client.rpc).not.toHaveBeenCalled()
  })

  it('surfaces health failures', async () => {
    mockResult.value = asError('health boom')

    const { result } = renderHook(() => useAdminOpsHealth(), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('health boom')
  })
})

describe('useStaffModerationSummary', () => {
  const summary = {
    pending_count: 3,
    reviewing_count: 1,
    breached_open_count: 2,
    unassigned_open_count: 1,
  }

  it('returns the first summary row', async () => {
    mockResult.value = { data: [summary], error: null }

    const { result } = renderHook(() => useStaffModerationSummary(), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(summary)
    expect(client.rpc).toHaveBeenCalledWith('get_staff_moderation_summary')
  })

  it('returns null when the RPC has no rows', async () => {
    mockResult.value = { data: [], error: null }

    const { result } = renderHook(() => useStaffModerationSummary(), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })

  it('surfaces summary failures', async () => {
    mockResult.value = asError('summary boom')

    const { result } = renderHook(() => useStaffModerationSummary(), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('summary boom')
  })
})

describe('useModerationQueueV2', () => {
  it('normalizes filters and paginates with the due_at cursor', async () => {
    mockResult.value = {
      data: [
        { id: 'r2', created_at: '2026-01-02T00:00:00Z', due_at: '2026-01-03T00:00:00Z' },
        { id: 'r1', created_at: '2026-01-01T00:00:00Z', due_at: '2026-01-04T00:00:00Z' },
      ],
      error: null,
    }

    const { result } = renderHook(
      () =>
        useModerationQueueV2(
          {
            status: 'pending',
            assignee: 'me',
            targetKind: 'post',
            reason: 'spam',
            severity: 'high',
            sla: 'breached',
            search: '  hello  ',
            order: 'due',
          },
          2,
        ),
      { wrapper },
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(client.rpc).toHaveBeenCalledWith('get_moderation_queue_v2', {
      p_filters: {
        status: 'pending',
        assignee: 'me',
        target_kind: 'post',
        reason: 'spam',
        severity: 'high',
        sla: 'breached',
        search: 'hello',
        order: 'due',
      },
      p_limit: 2,
      p_cursor: null,
    })
    expect(result.current.hasNextPage).toBe(true)

    mockResult.value = { data: [{ id: 'r0', created_at: '2025-12-31T00:00:00Z', due_at: null }], error: null }
    await act(async () => {
      await result.current.fetchNextPage()
    })

    expect(client.rpc).toHaveBeenLastCalledWith('get_moderation_queue_v2', {
      p_filters: expect.any(Object),
      p_limit: 2,
      p_cursor: { created_at: '2026-01-01T00:00:00Z', due_at: '2026-01-04T00:00:00Z', id: 'r1' },
    })
  })

  it('uses the documented defaults for an empty filter set', async () => {
    const { result } = renderHook(() => useModerationQueueV2({}), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(client.rpc).toHaveBeenCalledWith('get_moderation_queue_v2', {
      p_filters: {
        status: null,
        assignee: 'all',
        target_kind: null,
        reason: null,
        severity: null,
        sla: 'all_open',
        search: null,
        order: 'desc',
      },
      p_limit: 25,
      p_cursor: null,
    })
  })

  it('surfaces queue failures', async () => {
    mockResult.value = asError('queue v2 boom')

    const { result } = renderHook(() => useModerationQueueV2({}), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('queue v2 boom')
  })
})

describe('useModerationCaseV2', () => {
  it('returns the first case row', async () => {
    mockResult.value = { data: [{ id: 'r1', severity: 'high' }], error: null }

    const { result } = renderHook(() => useModerationCaseV2('r1'), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual({ id: 'r1', severity: 'high' })
    expect(client.rpc).toHaveBeenCalledWith('get_moderation_case_v2', { p_report_id: 'r1' })
  })

  it('returns null for an empty case response and stays idle without an id', async () => {
    mockResult.value = { data: [], error: null }

    const empty = renderHook(() => useModerationCaseV2('r1'), { wrapper })
    await waitFor(() => expect(empty.result.current.isSuccess).toBe(true))
    expect(empty.result.current.data).toBeNull()

    const idle = renderHook(() => useModerationCaseV2(undefined), { wrapper })
    expect(idle.result.current.fetchStatus).toBe('idle')
  })

  it('surfaces case failures', async () => {
    mockResult.value = asError('case boom')

    const { result } = renderHook(() => useModerationCaseV2('r1'), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('case boom')
  })
})

describe('useCaseTimeline', () => {
  it('loads timeline entries for a report', async () => {
    mockResult.value = { data: [{ entry_id: 't1', kind: 'note', body: 'hello' }], error: null }

    const { result } = renderHook(() => useCaseTimeline('r1'), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([{ entry_id: 't1', kind: 'note', body: 'hello' }])
    expect(client.rpc).toHaveBeenCalledWith('get_moderation_case_timeline', { p_report_id: 'r1' })
  })

  it('stays idle without an id and surfaces failures', async () => {
    const idle = renderHook(() => useCaseTimeline(undefined), { wrapper })
    expect(idle.result.current.fetchStatus).toBe('idle')

    mockResult.value = asError('timeline boom')
    const { result } = renderHook(() => useCaseTimeline('r1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('timeline boom')
  })
})

describe('useModerationReport', () => {
  it('loads the report row and handles an empty response', async () => {
    mockResult.value = { data: [{ id: 'r1', status: 'pending' }], error: null }

    const { result } = renderHook(() => useModerationReport('r1'), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual({ id: 'r1', status: 'pending' })
    expect(client.rpc).toHaveBeenCalledWith('get_moderation_report', { p_report_id: 'r1' })

    mockResult.value = { data: [], error: null }
    const empty = renderHook(() => useModerationReport('r2'), { wrapper })
    await waitFor(() => expect(empty.result.current.isSuccess).toBe(true))
    expect(empty.result.current.data).toBeNull()
  })

  it('stays idle without an id and surfaces failures', async () => {
    const idle = renderHook(() => useModerationReport(undefined), { wrapper })
    expect(idle.result.current.fetchStatus).toBe('idle')

    mockResult.value = asError('report boom')
    const { result } = renderHook(() => useModerationReport('r1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('report boom')
  })
})

describe('useModerationPolicies', () => {
  it('loads the policy templates', async () => {
    mockResult.value = { data: [{ template_code: 'spam', category_title: 'Spam' }], error: null }

    const { result } = renderHook(() => useModerationPolicies(), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([{ template_code: 'spam', category_title: 'Spam' }])
    expect(client.rpc).toHaveBeenCalledWith('list_moderation_policies')
  })

  it('surfaces policy failures', async () => {
    mockResult.value = asError('policies boom')

    const { result } = renderHook(() => useModerationPolicies(), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('policies boom')
  })
})

describe('useModeratedMessage', () => {
  it('loads the reported message and handles an empty response', async () => {
    mockResult.value = { data: [{ message_id: 'm1', content: 'hi' }], error: null }

    const { result } = renderHook(() => useModeratedMessage('r1'), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual({ message_id: 'm1', content: 'hi' })
    expect(client.rpc).toHaveBeenCalledWith('get_moderation_message', { p_report_id: 'r1' })

    mockResult.value = { data: [], error: null }
    const empty = renderHook(() => useModeratedMessage('r2'), { wrapper })
    await waitFor(() => expect(empty.result.current.isSuccess).toBe(true))
    expect(empty.result.current.data).toBeNull()
  })

  it('stays idle without an id and surfaces failures', async () => {
    const idle = renderHook(() => useModeratedMessage(undefined), { wrapper })
    expect(idle.result.current.fetchStatus).toBe('idle')

    mockResult.value = asError('message boom')
    const { result } = renderHook(() => useModeratedMessage('r1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('message boom')
  })
})

describe('useRoleAssignments', () => {
  it('maps filters onto the paged role RPC', async () => {
    mockResult.value = { data: [{ id: 'role-1', user_id: 'u1', role: 'admin' }], error: null }

    const { result } = renderHook(
      () => useRoleAssignments({ search: 'rio', role: 'admin', includeRevoked: true, page: 3, pageSize: 10 }),
      { wrapper },
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([{ id: 'role-1', user_id: 'u1', role: 'admin' }])
    expect(client.rpc).toHaveBeenCalledWith('list_platform_roles_page', {
      p_include_revoked: true,
      p_role: 'admin',
      p_query: 'rio',
      p_limit: 10,
      p_offset: 20,
    })
  })

  it('omits the role filter for all and the query when search is empty', async () => {
    const { result } = renderHook(
      () => useRoleAssignments({ search: '', role: 'all', includeRevoked: false, page: 1, pageSize: 25 }),
      { wrapper },
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(client.rpc).toHaveBeenCalledWith('list_platform_roles_page', {
      p_include_revoked: false,
      p_role: undefined,
      p_query: undefined,
      p_limit: 25,
      p_offset: 0,
    })
  })

  it('surfaces role listing failures', async () => {
    mockResult.value = asError('roles boom')

    const { result } = renderHook(
      () => useRoleAssignments({ search: '', role: 'all', includeRevoked: false, page: 1, pageSize: 25 }),
      { wrapper },
    )

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('roles boom')
  })
})

describe('useStaffReviewers', () => {
  it('groups roles per user and sorts by display name', async () => {
    mockResult.value = {
      data: [
        { user_id: 'u1', display_name: 'Zed', email: 'zed@example.test', role: 'admin' },
        { user_id: 'u2', display_name: 'Amy', email: 'amy@example.test', role: 'admin' },
        { user_id: 'u1', display_name: 'Zed', email: 'zed@example.test', role: 'moderator' },
      ],
      error: null,
    }

    const { result } = renderHook(() => useStaffReviewers(), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([
      { user_id: 'u2', display_name: 'Amy', email: 'amy@example.test', roles: ['admin'] },
      { user_id: 'u1', display_name: 'Zed', email: 'zed@example.test', roles: ['admin', 'moderator'] },
    ])
    expect(client.rpc).toHaveBeenCalledWith('list_platform_roles_page', {
      p_include_revoked: false,
      p_limit: 200,
      p_offset: 0,
    })
  })

  it('falls back to email when a display name is missing', async () => {
    mockResult.value = {
      data: [
        { user_id: 'u4', display_name: 'Bob', email: 'bob@example.test', role: 'admin' },
        { user_id: 'u3', display_name: null, email: 'alice@example.test', role: 'moderator' },
      ],
      error: null,
    }

    const { result } = renderHook(() => useStaffReviewers(), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.map((r) => r.user_id)).toEqual(['u3', 'u4'])
  })

  it('does not fetch when disabled and surfaces failures', async () => {
    const idle = renderHook(() => useStaffReviewers(false), { wrapper })
    expect(idle.result.current.fetchStatus).toBe('idle')

    mockResult.value = asError('reviewers boom')
    const { result } = renderHook(() => useStaffReviewers(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('reviewers boom')
  })
})

describe('useAccountSearch', () => {
  it('searches with the trimmed query once it has two characters', async () => {
    mockResult.value = { data: [{ user_id: 'u1', display_name: 'Rio' }], error: null }

    const { result } = renderHook(() => useAccountSearch('  ri  '), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual([{ user_id: 'u1', display_name: 'Rio' }])
    expect(client.rpc).toHaveBeenCalledWith('search_accounts', { p_query: 'ri' })
  })

  it('stays idle for a short query and surfaces failures', async () => {
    const idle = renderHook(() => useAccountSearch(' r '), { wrapper })
    expect(idle.result.current.fetchStatus).toBe('idle')

    mockResult.value = asError('account search boom')
    const { result } = renderHook(() => useAccountSearch('rio'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('account search boom')
  })
})

describe('useModerationAuditV2', () => {
  const actorId = '11111111-1111-4111-8111-111111111111'
  const reportId = '22222222-2222-4222-8222-222222222222'

  it('normalizes UUIDs, dates, search and paginates', async () => {
    mockResult.value = {
      data: [
        { id: 'a2', created_at: '2026-09-02T00:00:00Z' },
        { id: 'a1', created_at: '2026-09-01T00:00:00Z' },
      ],
      error: null,
    }

    const { result } = renderHook(
      () =>
        useModerationAuditV2(
          {
            action: 'warning_issued',
            actorId: `  ${actorId}  `,
            targetId: 'not-a-uuid',
            reportId,
            appealId: 'also-not-a-uuid',
            dateFrom: '2026-09-01',
            dateTo: '2026-09-02',
            search: '  hello  ',
          },
          2,
        ),
      { wrapper },
    )

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(client.rpc).toHaveBeenCalledWith('get_moderation_audit_v2', {
      p_filters: {
        action: 'warning_issued',
        actor_id: actorId,
        target_id: null,
        report_id: reportId,
        appeal_id: null,
        date_from: new Date('2026-09-01T00:00:00').toISOString(),
        date_to: new Date('2026-09-02T23:59:59').toISOString(),
        search: 'hello',
      },
      p_limit: 2,
      p_cursor: null,
    })
    expect(result.current.hasNextPage).toBe(true)

    mockResult.value = { data: [{ id: 'a0', created_at: '2026-08-31T00:00:00Z' }], error: null }
    await act(async () => {
      await result.current.fetchNextPage()
    })

    expect(client.rpc).toHaveBeenLastCalledWith('get_moderation_audit_v2', {
      p_filters: expect.any(Object),
      p_limit: 2,
      p_cursor: { created_at: '2026-09-01T00:00:00Z', id: 'a1' },
    })
  })

  it('uses null filters and no cursor by default', async () => {
    const { result } = renderHook(() => useModerationAuditV2({}), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(client.rpc).toHaveBeenCalledWith('get_moderation_audit_v2', {
      p_filters: {
        action: null,
        actor_id: null,
        target_id: null,
        report_id: null,
        appeal_id: null,
        date_from: null,
        date_to: null,
        search: null,
      },
      p_limit: 100,
      p_cursor: null,
    })
  })

  it('surfaces audit failures', async () => {
    mockResult.value = asError('audit v2 boom')

    const { result } = renderHook(() => useModerationAuditV2({}), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('audit v2 boom')
  })
})

describe('useModerationAudit', () => {
  it('pages through the legacy audit cursor', async () => {
    mockResult.value = {
      data: [
        { id: 'a2', created_at: '2026-01-02T00:00:00Z' },
        { id: 'a1', created_at: '2026-01-01T00:00:00Z' },
      ],
      error: null,
    }

    const { result } = renderHook(() => useModerationAudit(2), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(client.rpc).toHaveBeenCalledWith('get_moderation_audit', {
      p_limit: 2,
      p_cursor_created_at: undefined,
      p_cursor_id: undefined,
    })
    expect(result.current.hasNextPage).toBe(true)

    mockResult.value = { data: [{ id: 'a0', created_at: '2025-12-31T00:00:00Z' }], error: null }
    await act(async () => {
      await result.current.fetchNextPage()
    })

    expect(client.rpc).toHaveBeenLastCalledWith('get_moderation_audit', {
      p_limit: 2,
      p_cursor_created_at: '2026-01-01T00:00:00Z',
      p_cursor_id: 'a1',
    })
  })

  it('surfaces audit failures', async () => {
    mockResult.value = asError('audit boom')

    const { result } = renderHook(() => useModerationAudit(), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('audit boom')
  })
})

type MutationLike = { mutateAsync: (args: never) => Promise<unknown> }

interface ModerationMutationCase {
  label: string
  hook: () => MutationLike
  args: Record<string, unknown>
  rpc: string
  extraKeys: (string | number)[][]
  sanction?: boolean
}

async function expectModerationMutation(
  hook: () => MutationLike,
  args: Record<string, unknown>,
  rpc: string,
  extraKeys: (string | number)[][],
  sanction = false,
) {
  const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
  const { result } = renderHook(hook, { wrapper })

  await act(async () => {
    await result.current.mutateAsync(args as never)
  })

  expect(client.rpc).toHaveBeenCalledWith(rpc, args)
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['moderation'] })
  expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['reports'] })
  if (sanction) expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['access'] })
  for (const key of extraKeys) {
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: key })
  }
}

const moderationMutationCases: ModerationMutationCase[] = [
  {
    label: 'useAddCaseNote',
    hook: useAddCaseNote,
    args: { p_report_id: 'r1', p_note: 'a note' },
    rpc: 'add_moderation_case_note',
    extraKeys: [['moderation', 'timeline']],
  },
  {
    label: 'useEditCaseNote',
    hook: useEditCaseNote,
    args: { p_note_id: 'n1', p_note: 'edited' },
    rpc: 'edit_moderation_case_note',
    extraKeys: [['moderation', 'timeline']],
  },
  {
    label: 'useDeleteCaseNote',
    hook: useDeleteCaseNote,
    args: { p_note_id: 'n1' },
    rpc: 'delete_moderation_case_note',
    extraKeys: [['moderation', 'timeline']],
  },
  {
    label: 'useAssignCase',
    hook: useAssignCase,
    args: { p_report_id: 'r1', p_assignee: 'u1', p_reason: 'taking it' },
    rpc: 'assign_moderation_case',
    extraKeys: [],
  },
  {
    label: 'useEscalateCase',
    hook: useEscalateCase,
    args: { p_report_id: 'r1', p_reason: 'urgent' },
    rpc: 'escalate_moderation_case',
    extraKeys: [],
  },
  {
    label: 'useSetCaseSeverity',
    hook: useSetCaseSeverity,
    args: { p_report_id: 'r1', p_severity: 'high', p_reason: 'worse' },
    rpc: 'set_moderation_case_severity',
    extraKeys: [],
  },
  {
    label: 'useClaimReport',
    hook: useClaimReport,
    args: { p_report_id: 'r1' },
    rpc: 'claim_moderation_report',
    extraKeys: [],
  },
  {
    label: 'useReleaseReport',
    hook: useReleaseReport,
    args: { p_report_id: 'r1' },
    rpc: 'release_moderation_report',
    extraKeys: [],
  },
  {
    label: 'useResolveReport',
    hook: useResolveReport,
    args: { p_report_id: 'r1', p_status: 'actioned', p_note: 'done', p_action: { kind: 'warning' } },
    rpc: 'resolve_moderation_report',
    extraKeys: [],
  },
  {
    label: 'useHideMessage',
    hook: useHideMessage,
    args: { p_message_id: 'm1', p_reason: 'spam', p_report_id: 'r1' },
    rpc: 'hide_message',
    extraKeys: [['moderation', 'message']],
  },
  {
    label: 'useRestoreMessage',
    hook: useRestoreMessage,
    args: { p_message_id: 'm1', p_reason: 'restored', p_report_id: 'r1' },
    rpc: 'restore_message',
    extraKeys: [['moderation', 'message']],
  },
  {
    label: 'useHidePost',
    hook: useHidePost,
    args: { p_post_id: 'p1', p_reason: 'spam', p_report_id: 'r1' },
    rpc: 'hide_post',
    extraKeys: [],
  },
  {
    label: 'useRestorePost',
    hook: useRestorePost,
    args: { p_post_id: 'p1', p_reason: 'restored', p_report_id: 'r1' },
    rpc: 'restore_post',
    extraKeys: [],
  },
  {
    label: 'useHidePostComment',
    hook: useHidePostComment,
    args: { p_comment_id: 'c1', p_reason: 'spam', p_report_id: 'r1' },
    rpc: 'hide_post_comment',
    extraKeys: [],
  },
  {
    label: 'useRestorePostComment',
    hook: useRestorePostComment,
    args: { p_comment_id: 'c1', p_reason: 'restored', p_report_id: 'r1' },
    rpc: 'restore_post_comment',
    extraKeys: [],
  },
  {
    label: 'useIssueWarning',
    hook: useIssueWarning,
    args: { p_user_id: 'u1', p_reason: 'warned', p_report_id: 'r1', p_policy_code: 'spam' },
    rpc: 'issue_warning',
    extraKeys: [],
    sanction: true,
  },
  {
    label: 'useApplyRestriction',
    hook: useApplyRestriction,
    args: { p_user_id: 'u1', p_reason: 'spam', p_status: 'suspended', p_expires_at: '2026-01-08T00:00:00Z' },
    rpc: 'apply_account_restriction',
    extraKeys: [],
    sanction: true,
  },
]

describe.each(moderationMutationCases)('$label', ({ hook, args, rpc, extraKeys, sanction }) => {
  it('calls the RPC and invalidates the moderation caches', async () => {
    await expectModerationMutation(hook, args, rpc, extraKeys, sanction)
  })
})

describe('mutation error paths', () => {
  it('wraps moderation RPC failures in an Error', async () => {
    mockResult.value = asError('action boom')
    const { result } = renderHook(() => useClaimReport(), { wrapper })

    await expect(result.current.mutateAsync({ p_report_id: 'r1' })).rejects.toThrow('action boom')
  })

  it('wraps sanction RPC failures in an Error', async () => {
    mockResult.value = asError('sanction boom')
    const { result } = renderHook(() => useApplyRestriction(), { wrapper })

    await expect(
      result.current.mutateAsync({ p_user_id: 'u1', p_reason: 'x', p_status: 'banned' }),
    ).rejects.toThrow('sanction boom')
  })
})

describe('useGrantRole', () => {
  it('grants a role and invalidates roles, access and moderation', async () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useGrantRole(), { wrapper })

    const args = { p_user_id: 'u1', p_role: 'admin' as const, p_reason: 'trusted' }
    await act(async () => {
      await result.current.mutateAsync(args)
    })

    expect(client.rpc).toHaveBeenCalledWith('grant_platform_role', args)
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['moderation', 'roles'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['access'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['moderation'] })
  })

  it('rethrows the RPC error object unchanged', async () => {
    mockResult.value = asError('grant boom')
    const { result } = renderHook(() => useGrantRole(), { wrapper })

    await expect(result.current.mutateAsync({ p_user_id: 'u1', p_role: 'admin', p_reason: 'x' })).rejects.toMatchObject({
      message: 'grant boom',
    })
  })
})

describe('useRevokeRole', () => {
  it('revokes a role and invalidates roles, access and moderation', async () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useRevokeRole(), { wrapper })

    const args = { p_user_id: 'u1', p_role: 'moderator' as const, p_reason: 'done' }
    await act(async () => {
      await result.current.mutateAsync(args)
    })

    expect(client.rpc).toHaveBeenCalledWith('revoke_platform_role', args)
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['moderation', 'roles'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['access'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['moderation'] })
  })

  it('rethrows the RPC error object unchanged', async () => {
    mockResult.value = asError('revoke boom')
    const { result } = renderHook(() => useRevokeRole(), { wrapper })

    await expect(
      result.current.mutateAsync({ p_user_id: 'u1', p_role: 'moderator', p_reason: 'x' }),
    ).rejects.toMatchObject({ message: 'revoke boom' })
  })
})
