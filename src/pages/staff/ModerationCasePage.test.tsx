import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ModerationCasePage } from './ModerationCasePage'
import type { Capability } from '../../features/access'
import type { ModerationCaseV2Row } from '../../features/admin-moderation'

const hooks = vi.hoisted(() => ({
  report: {} as Record<string, unknown>,
  message: { data: null as Record<string, unknown> | null },
  timeline: {} as Record<string, unknown>,
  access: { data: null as Record<string, unknown> | null },
  hide: { mutateAsync: vi.fn(), isPending: false },
  restore: { mutateAsync: vi.fn(), isPending: false },
}))

const navigate = vi.hoisted(() => vi.fn())

vi.mock('react-router', () => ({
  useParams: () => ({ reportId: 'r-1' }),
  useLocation: () => ({ pathname: '/admin/reports/r-1', key: 'default' }),
  useNavigate: () => navigate,
  Link: ({ to, children, ...rest }: { to: string; children?: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('../../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../../features/admin-moderation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../features/admin-moderation')>()
  return {
    ...actual,
    useModerationCaseV2: () => hooks.report,
    useModeratedMessage: () => hooks.message,
    useCaseTimeline: () => hooks.timeline,
    useHideMessage: () => hooks.hide,
    useRestoreMessage: () => hooks.restore,
  }
})
vi.mock('../../features/access', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../features/access')>()
  return { ...actual, useMyAccess: () => hooks.access }
})
vi.mock('./components/EvidencePanel', () => ({
  EvidencePanel: (props: {
    canAct: boolean
    canRestore: boolean
    busy: boolean
    hidePending: boolean
    restorePending: boolean
    lockedHint: string | null
    msg: unknown
    onHide: () => void
    onRestore: () => void
  }) => (
    <section aria-label="Evidence panel">
      <span data-testid="can-act">{String(props.canAct)}</span>
      <span data-testid="can-restore">{String(props.canRestore)}</span>
      <span data-testid="evidence-busy">{String(props.busy)}</span>
      <span data-testid="hide-pending">{String(props.hidePending)}</span>
      <span data-testid="restore-pending">{String(props.restorePending)}</span>
      <span data-testid="locked-hint">{props.lockedHint ?? 'none'}</span>
      <button type="button" onClick={props.onHide}>
        Hide evidence
      </button>
      <button type="button" onClick={props.onRestore}>
        Restore evidence
      </button>
    </section>
  ),
}))
vi.mock('./components/CaseTimeline', () => ({
  CaseTimeline: (props: {
    reportId: string
    entries: unknown[]
    isLoading: boolean
    isError: boolean
    onRetry: () => void
    myUserId: string | null
    isAdmin: boolean
    canNote: boolean
  }) => (
    <section aria-label="Case timeline">
      <span data-testid="timeline-report">{props.reportId}</span>
      <span data-testid="timeline-count">{props.entries.length}</span>
      <span data-testid="timeline-loading">{String(props.isLoading)}</span>
      <span data-testid="timeline-error">{String(props.isError)}</span>
      <span data-testid="timeline-user">{props.myUserId ?? 'none'}</span>
      <span data-testid="timeline-admin">{String(props.isAdmin)}</span>
      <span data-testid="timeline-can-note">{String(props.canNote)}</span>
      <button type="button" onClick={props.onRetry}>
        Retry timeline
      </button>
    </section>
  ),
}))
vi.mock('./components/CaseDecisionPanel', () => ({
  CaseDecisionPanel: (props: {
    claimedByMe: boolean
    isModerator: boolean
    isAdmin: boolean
    queueHref: string
  }) => (
    <section aria-label="Decision panel">
      <span data-testid="decision-claimed">{String(props.claimedByMe)}</span>
      <span data-testid="decision-moderator">{String(props.isModerator)}</span>
      <span data-testid="decision-admin">{String(props.isAdmin)}</span>
      <span data-testid="decision-queue">{props.queueHref}</span>
    </section>
  ),
}))
vi.mock('./components/CaseFacts', () => ({
  CaseFacts: (props: { claimedByMe: boolean; open: boolean; isAdmin: boolean }) => (
    <span data-testid="case-facts">
      {String(props.claimedByMe)}/{String(props.open)}/{String(props.isAdmin)}
    </span>
  ),
}))

function caseRow(overrides: Record<string, unknown> = {}): ModerationCaseV2Row {
  return {
    id: 'r-1',
    reason: 'harassment',
    details: 'Reported details',
    target_kind: 'message',
    status: 'reviewing',
    assigned_to: 'me',
    assigned_to_display_name: 'Me',
    cluster_name: 'Aurora',
    created_at: '2026-08-01T00:00:00Z',
    escalated_at: null,
    escalation_reason: null,
    resolution_note: null,
    reporter: { display_name: 'Dana' },
    target: {
      display_name: 'Rio',
      account_status: 'active',
      roles: [],
      cluster_names: ['Aurora'],
      prior_reports: 0,
      prior_actions: 0,
    },
    target_user_id: 'u-1',
    severity: 'high',
    due_at: null,
    ...overrides,
  } as unknown as ModerationCaseV2Row
}

function access(capabilities: Capability[] = ['can_moderate']) {
  return {
    data: {
      user_id: 'me',
      capabilities,
      available_session_roles: ['moderator'],
    },
  }
}

function makeReport(overrides: Record<string, unknown> = {}) {
  return {
    data: caseRow(),
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    ...overrides,
  }
}

function makeTimeline(overrides: Record<string, unknown> = {}) {
  return {
    data: [{ entry_id: 'e-1', kind: 'action', action: 'report_claimed', body: 'Report claimed' }],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    ...overrides,
  }
}

function renderPage() {
  return render(<ModerationCasePage />)
}

beforeEach(() => {
  navigate.mockReset()
  hooks.report = makeReport()
  hooks.message = { data: null }
  hooks.timeline = makeTimeline()
  hooks.access = access()
  hooks.hide.mutateAsync.mockReset()
  hooks.hide.mutateAsync.mockResolvedValue(undefined)
  hooks.hide.isPending = false
  hooks.restore.mutateAsync.mockReset()
  hooks.restore.mutateAsync.mockResolvedValue(undefined)
  hooks.restore.isPending = false
})

describe('ModerationCasePage states', () => {
  it('shows a loading spinner', () => {
    hooks.report = makeReport({ data: undefined, isLoading: true })
    const { container } = renderPage()
    expect(container.querySelector('svg.animate-spin')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument()
  })

  it('shows an error state and retries', () => {
    const refetch = vi.fn()
    hooks.report = makeReport({ data: undefined, isError: true, refetch })
    renderPage()

    expect(screen.getByText('Could not load this report.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('treats missing case data as an error', () => {
    hooks.report = makeReport({ data: null })
    renderPage()
    expect(screen.getByText('Could not load this report.')).toBeInTheDocument()
  })

  it('renders the populated case and passes access to the panels', () => {
    renderPage()

    expect(screen.getByRole('heading', { name: 'harassment report about Rio' })).toBeInTheDocument()
    expect(screen.getByText('Dana')).toBeInTheDocument()
    expect(screen.getByText('Rio')).toBeInTheDocument()
    expect(screen.getByTestId('can-act')).toHaveTextContent('true')
    expect(screen.getByTestId('can-restore')).toHaveTextContent('true')
    expect(screen.getByTestId('locked-hint')).toHaveTextContent('none')
    expect(screen.getByTestId('timeline-count')).toHaveTextContent('1')
    expect(screen.getByTestId('timeline-can-note')).toHaveTextContent('true')
    expect(screen.getByTestId('decision-claimed')).toHaveTextContent('true')
    expect(screen.getByTestId('decision-moderator')).toHaveTextContent('true')
    expect(screen.getByTestId('decision-admin')).toHaveTextContent('false')
    expect(screen.getByTestId('decision-queue')).toHaveTextContent('/admin/reports')
  })

  it('locks content and notes when an open case is unclaimed', () => {
    hooks.report = makeReport({
      data: caseRow({ assigned_to: null, assigned_to_display_name: null }),
    })
    renderPage()

    expect(screen.getByTestId('can-act')).toHaveTextContent('false')
    expect(screen.getByTestId('can-restore')).toHaveTextContent('true')
    expect(screen.getByTestId('locked-hint')).toHaveTextContent('Claim the case to hide this content.')
    expect(screen.getByTestId('timeline-can-note')).toHaveTextContent('false')
  })

  it('hides content but not restore from a moderator who does not have the capability', () => {
    hooks.access = access([])
    renderPage()

    expect(screen.getByTestId('can-restore')).toHaveTextContent('false')
    expect(screen.getByTestId('decision-moderator')).toHaveTextContent('false')
  })

  it('locks decisions while another moderator holds the case', () => {
    hooks.report = makeReport({
      data: caseRow({ assigned_to: 'someone-else', assigned_to_display_name: 'Mara' }),
    })
    renderPage()

    expect(screen.getByTestId('can-act')).toHaveTextContent('false')
    expect(screen.getByTestId('timeline-can-note')).toHaveTextContent('false')
    expect(screen.getByTestId('decision-claimed')).toHaveTextContent('false')
    expect(screen.getByTestId('locked-hint')).toHaveTextContent('Claim the case to hide this content.')
  })

  it('lets an admin note and restore an unclaimed case', () => {
    hooks.report = makeReport({
      data: caseRow({ assigned_to: null, assigned_to_display_name: null }),
    })
    hooks.access = access(['can_moderate', 'can_apply_permanent_restriction'])
    renderPage()

    expect(screen.getByTestId('can-restore')).toHaveTextContent('true')
    expect(screen.getByTestId('timeline-can-note')).toHaveTextContent('true')
    expect(screen.getByTestId('timeline-admin')).toHaveTextContent('true')
    expect(screen.getByTestId('decision-admin')).toHaveTextContent('true')
    expect(screen.getByTestId('case-facts')).toHaveTextContent('false/true/true')
  })

  it('closes actions on a resolved case', () => {
    hooks.report = makeReport({ data: caseRow({ status: 'actioned', assigned_to: 'me' }) })
    renderPage()

    expect(screen.getByTestId('can-act')).toHaveTextContent('false')
    expect(screen.getByTestId('timeline-can-note')).toHaveTextContent('false')
    expect(screen.getByTestId('locked-hint')).toHaveTextContent('none')
    expect(screen.getByTestId('case-facts')).toHaveTextContent('true/false/false')
  })

  it('navigates back to the queue fallback on a deep link', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(navigate).toHaveBeenCalledWith('/admin/reports', { replace: true })
  })

  it('retries the timeline', () => {
    const refetch = vi.fn()
    hooks.timeline = makeTimeline({ refetch })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Retry timeline' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })
})

describe('ModerationCasePage evidence actions', () => {
  beforeEach(() => {
    hooks.message = { data: { message_id: 'm-1', content: 'Reported text' } }
  })

  it('hides a reported message and confirms', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Hide evidence' }))

    await waitFor(() =>
      expect(hooks.hide.mutateAsync).toHaveBeenCalledWith({
        p_message_id: 'm-1',
        p_reason: 'reported content',
        p_report_id: 'r-1',
      }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Message hidden from the cluster.')
  })

  it('restores a reported message and confirms', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Restore evidence' }))

    await waitFor(() =>
      expect(hooks.restore.mutateAsync).toHaveBeenCalledWith({
        p_message_id: 'm-1',
        p_reason: 'false positive review',
        p_report_id: 'r-1',
      }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Message restored to the cluster.')
  })

  it('shows a friendly action failure', async () => {
    hooks.hide.mutateAsync.mockRejectedValue(new Error('report_message_mismatch'))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Hide evidence' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That action does not match the message reported in this case.',
    )
  })

  it('does nothing when no message was found for the report', () => {
    hooks.message = { data: null }
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Hide evidence' }))
    fireEvent.click(screen.getByRole('button', { name: 'Restore evidence' }))

    expect(hooks.hide.mutateAsync).not.toHaveBeenCalled()
    expect(hooks.restore.mutateAsync).not.toHaveBeenCalled()
  })

  it('marks the panel busy while a content mutation is pending', () => {
    hooks.hide.isPending = true
    hooks.restore.isPending = true
    renderPage()

    expect(screen.getByTestId('evidence-busy')).toHaveTextContent('true')
    expect(screen.getByTestId('hide-pending')).toHaveTextContent('true')
    expect(screen.getByTestId('restore-pending')).toHaveTextContent('true')
  })

  it('passes the timeline loading and error flags through', () => {
    hooks.timeline = makeTimeline({ data: undefined, isLoading: true, isError: true })
    renderPage()
    expect(screen.getByTestId('timeline-loading')).toHaveTextContent('true')
    expect(screen.getByTestId('timeline-error')).toHaveTextContent('true')
    expect(screen.getByTestId('timeline-count')).toHaveTextContent('0')
  })
})
