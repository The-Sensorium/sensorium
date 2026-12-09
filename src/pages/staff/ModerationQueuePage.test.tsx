import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ModerationQueuePage } from './ModerationQueuePage'
import type { ModerationQueueV2Row } from '../../features/admin-moderation'

const hooks = vi.hoisted(() => ({
  queue: {} as Record<string, unknown>,
  useModerationQueueV2: vi.fn(),
  claim: { mutateAsync: vi.fn(), isPending: false },
  markRead: { mutate: vi.fn() },
  staffUnread: { data: { reports: 0, appeals: 0 } },
}))

vi.mock('../../features/admin-moderation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../features/admin-moderation')>()
  return {
    ...actual,
    useModerationQueueV2: hooks.useModerationQueueV2,
    useClaimReport: () => hooks.claim,
  }
})
vi.mock('../../features/notifications', () => ({
  timeAgo: () => 'just now',
  useMarkStaffNotificationsRead: () => hooks.markRead,
  useStaffUnreadCounts: () => hooks.staffUnread,
}))
vi.mock('../../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))

function queueRow(overrides: Partial<ModerationQueueV2Row> & { id: string }): ModerationQueueV2Row {
  return {
    assigned_to: null,
    assigned_to_display_name: null,
    cluster_id: 'c-1',
    cluster_name: 'Aurora',
    comment_id: null,
    created_at: '2026-08-01T00:00:00Z',
    due_at: null,
    duplicate_open_reports: 0,
    last_activity_at: '2026-08-01T00:00:00Z',
    message_id: null,
    post_id: null,
    prior_target_reports: 0,
    priority_score: 10,
    reason: 'harassment',
    reporter_display_name: 'Dana',
    severity: 'medium',
    snippet: 'Reported details',
    status: 'pending',
    target_display_name: 'Rio Mendez',
    target_kind: 'member',
    target_user_id: 'u-1',
    ...overrides,
  } as ModerationQueueV2Row
}

function makeQueue(pages: ModerationQueueV2Row[][] = [[]], overrides: Record<string, unknown> = {}) {
  return {
    data: { pages },
    isLoading: false,
    isError: false,
    isSuccess: true,
    refetch: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    ...overrides,
  }
}

function renderPage(entry = '/reports') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <ModerationQueuePage />
    </MemoryRouter>,
  )
}

function lastFilters() {
  return hooks.useModerationQueueV2.mock.calls.at(-1)?.[0]
}

beforeEach(() => {
  hooks.useModerationQueueV2.mockReset()
  hooks.queue = makeQueue()
  hooks.useModerationQueueV2.mockReturnValue(hooks.queue)
  hooks.claim.mutateAsync.mockReset()
  hooks.claim.mutateAsync.mockResolvedValue(undefined)
  hooks.claim.isPending = false
  hooks.markRead.mutate.mockReset()
  hooks.staffUnread.data = { reports: 0, appeals: 0 }
})

describe('ModerationQueuePage states', () => {
  it('shows the empty state when no rows match', () => {
    renderPage()
    expect(screen.getByText(/No reports match these filters/)).toBeInTheDocument()
  })

  it('shows a loading spinner', () => {
    hooks.useModerationQueueV2.mockReturnValue(makeQueue([[]], { data: undefined, isLoading: true }))
    const { container } = renderPage()
    expect(container.querySelector('svg.animate-spin')).toBeInTheDocument()
    expect(screen.queryByText(/No reports match these filters/)).not.toBeInTheDocument()
  })

  it('shows an error state and retries', () => {
    const refetch = vi.fn()
    hooks.useModerationQueueV2.mockReturnValue(
      makeQueue([[]], { data: undefined, isError: true, isSuccess: false, refetch }),
    )
    renderPage()

    expect(screen.getByText(/Couldn’t load the queue/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('marks report notifications read once the queue loads', () => {
    renderPage()
    expect(hooks.markRead.mutate).toHaveBeenCalledWith('report_new')
    expect(hooks.markRead.mutate).toHaveBeenCalledTimes(1)
  })

  it('renders a populated report with severity, duplicates, and prior reports', () => {
    hooks.useModerationQueueV2.mockReturnValue(
      makeQueue([
        [
          queueRow({
            id: 'r-1',
            reason: 'hate_speech',
            target_display_name: 'Rio Mendez',
            snippet: 'A heated message',
            target_kind: 'message',
            severity: 'high',
            due_at: '2020-01-01T00:00:00Z',
            duplicate_open_reports: 2,
            prior_target_reports: 1,
          }),
        ],
      ]),
    )
    renderPage()

    expect(screen.getByText('hate speech: Rio Mendez')).toBeInTheDocument()
    expect(screen.getByText('Aurora · A heated message')).toBeInTheDocument()
    expect(screen.getAllByText('Message').length).toBeGreaterThan(0)
    expect(screen.getByText('High severity')).toBeInTheDocument()
    expect(screen.getByText('SLA breached')).toBeInTheDocument()
    expect(screen.getByText('+2 duplicates')).toBeInTheDocument()
    expect(screen.getByText('1 prior report')).toBeInTheDocument()
    expect(screen.getAllByText('Pending').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: /hate speech: Rio Mendez/ })).toHaveAttribute('href', '/r-1')
  })

  it('uses singular duplicate and prior labels', () => {
    hooks.useModerationQueueV2.mockReturnValue(
      makeQueue([[queueRow({ id: 'r-1', duplicate_open_reports: 1, prior_target_reports: 2 })]]),
    )
    renderPage()
    expect(screen.getByText('+1 duplicate')).toBeInTheDocument()
    expect(screen.getByText('2 prior reports')).toBeInTheDocument()
  })

  it('falls back for missing target data and details', () => {
    hooks.useModerationQueueV2.mockReturnValue(
      makeQueue([
        [
          queueRow({
            id: 'r-1',
            target_display_name: null,
            snippet: null,
            target_kind: 'unknown',
            severity: 'unknown',
          } as unknown as Partial<ModerationQueueV2Row> & { id: string }),
        ],
      ]),
    )
    renderPage()
    expect(screen.getByText('harassment: Unknown member')).toBeInTheDocument()
    expect(screen.getByText('Aurora · no details')).toBeInTheDocument()
    expect(screen.getByText('unknown')).toBeInTheDocument()
    expect(screen.getByText('unknown severity')).toBeInTheDocument()
  })
})

describe('ModerationQueuePage claim flow', () => {
  it('claims an unassigned pending report and confirms', async () => {
    hooks.useModerationQueueV2.mockReturnValue(makeQueue([[queueRow({ id: 'r-1' })]]))
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Claim' }))
    await waitFor(() => expect(hooks.claim.mutateAsync).toHaveBeenCalledWith({ p_report_id: 'r-1' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Case claimed successfully.')
  })

  it('shows a friendly claim failure', async () => {
    hooks.claim.mutateAsync.mockRejectedValue(new Error('insufficient_permission'))
    hooks.useModerationQueueV2.mockReturnValue(makeQueue([[queueRow({ id: 'r-1' })]]))
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Claim' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your account no longer has permission for this action.',
    )
  })

  it('does not offer claim on assigned or reviewed reports', () => {
    hooks.useModerationQueueV2.mockReturnValue(
      makeQueue([
        [
          queueRow({ id: 'r-1', assigned_to: 'mod-1' }),
          queueRow({ id: 'r-2', status: 'reviewing' }),
        ],
      ]),
    )
    renderPage()
    expect(screen.queryByRole('button', { name: 'Claim' })).not.toBeInTheDocument()
    expect(screen.getAllByText('Reviewing').length).toBeGreaterThan(0)
  })

  it('disables claim while a claim is already pending', () => {
    hooks.claim.isPending = true
    hooks.useModerationQueueV2.mockReturnValue(makeQueue([[queueRow({ id: 'r-1' })]]))
    renderPage()
    expect(screen.getByRole('button', { name: 'Claim' })).toBeDisabled()
  })
})

describe('ModerationQueuePage filters and tabs', () => {
  it('sanitizes tampered URL filters instead of sending them to the RPC', () => {
    renderPage('/reports?status=bogus&severity=bogus&reason=bogus&target_kind=bogus&assignee=not-a-uuid&sla=bogus&order=sideways')
    expect(lastFilters()).toEqual(
      expect.objectContaining({
        status: undefined,
        severity: undefined,
        reason: undefined,
        targetKind: undefined,
        assignee: 'all',
        sla: 'open',
        order: 'due',
      }),
    )
  })

  it('passes valid URL filters through to the RPC', () => {
    renderPage('/reports?status=reviewing&severity=high&reason=spam&target_kind=post&sla=breached&order=asc')
    expect(lastFilters()).toEqual(
      expect.objectContaining({
        status: 'reviewing',
        severity: 'high',
        reason: 'spam',
        targetKind: 'post',
        sla: 'breached',
        order: 'asc',
      }),
    )
  })

  it('updates each dropdown filter in the URL', () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('Status filter'), { target: { value: 'actioned' } })
    expect(lastFilters()).toEqual(expect.objectContaining({ status: 'actioned' }))

    fireEvent.change(screen.getByLabelText('Content type filter'), { target: { value: 'comment' } })
    expect(lastFilters()).toEqual(expect.objectContaining({ targetKind: 'comment' }))

    fireEvent.change(screen.getByLabelText('Reason filter'), { target: { value: 'spam' } })
    expect(lastFilters()).toEqual(expect.objectContaining({ reason: 'spam' }))

    fireEvent.change(screen.getByLabelText('Severity filter'), { target: { value: 'urgent' } })
    expect(lastFilters()).toEqual(expect.objectContaining({ severity: 'urgent' }))
  })

  it('switches tabs and clears conflicting parameters', () => {
    renderPage('/reports?status=pending&assignee=unassigned')
    fireEvent.click(screen.getByRole('button', { name: 'Assigned to me' }))
    expect(lastFilters()).toEqual(expect.objectContaining({ assignee: 'mine', sla: 'open', status: undefined }))
    expect(screen.getByRole('button', { name: 'Assigned to me' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Overdue' }))
    expect(lastFilters()).toEqual(expect.objectContaining({ assignee: 'all', sla: 'breached' }))

    fireEvent.click(screen.getByRole('button', { name: 'Closed' }))
    expect(lastFilters()).toEqual(expect.objectContaining({ assignee: 'all', sla: 'closed', order: 'desc' }))
    expect(screen.getByRole('button', { name: 'Closed' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('changes the order and updates the caption', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Newest' }))
    expect(lastFilters()).toEqual(expect.objectContaining({ order: 'desc' }))
    expect(screen.getByText(/newest first/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Oldest' }))
    expect(lastFilters()).toEqual(expect.objectContaining({ order: 'asc' }))
    expect(screen.getByText(/oldest first/)).toBeInTheDocument()
  })

  it('debounces search into the URL filters', async () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('Queue search'), { target: { value: 'rio' } })
    await waitFor(() => expect(lastFilters()).toEqual(expect.objectContaining({ search: 'rio' })))
  })
})

describe('ModerationQueuePage pagination', () => {
  it('loads more reports and labels the action by order', () => {
    const fetchNextPage = vi.fn()
    hooks.useModerationQueueV2.mockReturnValue(
      makeQueue([[queueRow({ id: 'r-1' })]], { hasNextPage: true, fetchNextPage }),
    )
    renderPage()

    expect(screen.getByText(/more reports available/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Load more reports' }))
    expect(fetchNextPage).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Newest' }))
    expect(screen.getByText(/older reports available/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Load older reports' })).toBeInTheDocument()
  })

  it('shows the loading label and hides the button while fetching more', () => {
    hooks.useModerationQueueV2.mockReturnValue(
      makeQueue([[queueRow({ id: 'r-1' })]], { hasNextPage: true, isFetchingNextPage: true }),
    )
    renderPage()
    expect(screen.getByText(/loading more/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Load .* reports/ })).not.toBeInTheDocument()
  })

  it('uses the singular report count', () => {
    hooks.useModerationQueueV2.mockReturnValue(makeQueue([[queueRow({ id: 'r-1' })]]))
    renderPage()
    expect(screen.getByText('1 report shown')).toBeInTheDocument()
  })
})
