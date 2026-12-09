import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ModerationAuditPage } from './ModerationAuditPage'
import type { ModerationAuditV2Row } from '../../features/admin-moderation'

const hooks = vi.hoisted(() => ({
  useModerationAuditV2: vi.fn(),
}))

vi.mock('../../features/admin-moderation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../features/admin-moderation')>()
  return { ...actual, useModerationAuditV2: hooks.useModerationAuditV2 }
})
vi.mock('../../features/notifications', () => ({
  timeAgo: () => 'just now',
}))

const row: ModerationAuditV2Row = {
  id: 'a-1',
  created_at: '2026-08-01T00:00:00Z',
  actor_id: 'mod-1',
  actor_display_name: 'Mara',
  target_user_id: 'u-1',
  target_display_name: 'Rio',
  report_id: 'r-1',
  message_id: null,
  post_id: null,
  comment_id: null,
  appeal_id: null,
  action: 'warning_issued',
  reason: 'spam warning',
  metadata: { type: 'warning' },
  policy_code: 'spam',
} as unknown as ModerationAuditV2Row

const createObjectURL = vi.fn(() => 'blob:mock')
const revokeObjectURL = vi.fn()
let clickSpy: ReturnType<typeof vi.spyOn>

function makeAudit(pages: ModerationAuditV2Row[][] = [[row]], overrides: Record<string, unknown> = {}) {
  return {
    data: { pages },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
    hasNextPage: false,
    isFetchingNextPage: false,
    fetchNextPage: vi.fn(),
    ...overrides,
  }
}

function renderPage(entry = '/admin/audit') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <ModerationAuditPage />
    </MemoryRouter>,
  )
}

function lastFilters() {
  return hooks.useModerationAuditV2.mock.calls.at(-1)?.[0]
}

beforeEach(() => {
  hooks.useModerationAuditV2.mockReset()
  hooks.useModerationAuditV2.mockReturnValue(makeAudit())
  createObjectURL.mockClear()
  revokeObjectURL.mockClear()
  URL.createObjectURL = createObjectURL as typeof URL.createObjectURL
  URL.revokeObjectURL = revokeObjectURL
  clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

afterEach(() => {
  clickSpy.mockRestore()
})

describe('ModerationAuditPage states', () => {
  it('renders rows with humanized actions and timestamps', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'Moderation audit' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /warning issued/i })).toBeInTheDocument()
    expect(screen.getByText(/by Mara/)).toBeInTheDocument()
    expect(screen.getByText('just now')).toBeInTheDocument()
    expect(screen.getByText('1 entry shown')).toBeInTheDocument()
  })

  it('shows the loading spinner and disables export', () => {
    hooks.useModerationAuditV2.mockReturnValue(makeAudit([[]], { data: undefined, isLoading: true }))
    const { container } = renderPage()
    expect(container.querySelector('svg.animate-spin')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Export CSV/ })).toBeDisabled()
  })

  it('shows an error state and retries', () => {
    const refetch = vi.fn()
    hooks.useModerationAuditV2.mockReturnValue(
      makeAudit([[]], { data: undefined, isError: true, refetch }),
    )
    renderPage()

    expect(screen.getByText(/Couldn’t load the audit log/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('shows the empty state and disables export when filters match nothing', () => {
    hooks.useModerationAuditV2.mockReturnValue(makeAudit([[]]))
    renderPage()
    expect(screen.getByText(/No entries match these filters/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeDisabled()
  })

  it('uses the singular entry label', () => {
    hooks.useModerationAuditV2.mockReturnValue(makeAudit([[row]]))
    renderPage()
    expect(screen.getByText('1 entry shown')).toBeInTheDocument()
  })

  it('uses the plural entry label', () => {
    hooks.useModerationAuditV2.mockReturnValue(
      makeAudit([[row, { ...row, id: 'a-2' }]]),
    )
    renderPage()
    expect(screen.getByText('2 entries shown')).toBeInTheDocument()
  })
})

describe('ModerationAuditPage filters', () => {
  it('passes action, dates, ids, and search filters through', async () => {
    renderPage()

    fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'warning_issued' } })
    expect(lastFilters()).toEqual(expect.objectContaining({ action: 'warning_issued' }))

    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-01-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-01-31' } })
    expect(lastFilters()).toEqual(
      expect.objectContaining({ dateFrom: '2026-01-01', dateTo: '2026-01-31' }),
    )

    fireEvent.change(screen.getByLabelText('Actor id'), { target: { value: 'actor-uuid' } })
    fireEvent.change(screen.getByLabelText('Target id'), { target: { value: 'target-uuid' } })
    fireEvent.change(screen.getByLabelText('Report id'), { target: { value: 'report-uuid' } })
    fireEvent.change(screen.getByLabelText('Appeal id'), { target: { value: 'appeal-uuid' } })
    expect(lastFilters()).toEqual(
      expect.objectContaining({
        actorId: 'actor-uuid',
        targetId: 'target-uuid',
        reportId: 'report-uuid',
        appealId: 'appeal-uuid',
      }),
    )

    fireEvent.change(screen.getByPlaceholderText('Actor, target, reason...'), {
      target: { value: 'rio' },
    })
    await waitFor(() => expect(lastFilters()).toEqual(expect.objectContaining({ search: 'rio' })))
  })

  it('sends the page size to the audit query', () => {
    renderPage()
    expect(hooks.useModerationAuditV2).toHaveBeenLastCalledWith(expect.any(Object), 100)
  })
})

describe('ModerationAuditPage detail drawer', () => {
  it('opens a drawer with metadata and links, then closes it', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /warning issued/i }))

    const dialog = screen.getByRole('dialog', { name: 'Audit entry details' })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByText('Type')).toBeInTheDocument()
    expect(screen.getByText('warning')).toBeInTheDocument()
    expect(screen.getByText('Policy')).toBeInTheDocument()
    expect(screen.getByText('spam')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open case' })).toHaveAttribute('href', '/admin/reports/r-1')
    expect(screen.getByRole('link', { name: 'Rio' })).toHaveAttribute('href', '/admin/accounts/u-1')

    fireEvent.click(screen.getByRole('button', { name: 'Close details' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('closes the drawer from the backdrop', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /warning issued/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss details' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('hides the policy row when no policy was stored', () => {
    hooks.useModerationAuditV2.mockReturnValue(makeAudit([[{ ...row, policy_code: null }]]))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /warning issued/i }))
    expect(screen.queryByText('Policy')).not.toBeInTheDocument()
  })

  it('shows an appeal link only in the admin shell', () => {
    const appealRow = { ...row, appeal_id: 'ap-1' }
    hooks.useModerationAuditV2.mockReturnValue(makeAudit([[appealRow]]))

    const { unmount } = renderPage('/admin/audit')
    fireEvent.click(screen.getByRole('button', { name: /warning issued/i }))
    expect(screen.getByRole('link', { name: 'Open appeal' })).toHaveAttribute('href', '/admin/appeals/ap-1')
    unmount()

    renderPage('/moderator/audit')
    fireEvent.click(screen.getByRole('button', { name: /warning issued/i }))
    expect(screen.queryByRole('link', { name: 'Open appeal' })).not.toBeInTheDocument()
  })

  it('falls back to the actor id and then System', () => {
    hooks.useModerationAuditV2.mockReturnValue(
      makeAudit([[{ ...row, actor_display_name: null, actor_id: 'mod-9', target_user_id: null }]]),
    )
    const first = renderPage()
    fireEvent.click(screen.getByRole('button', { name: /warning issued/i }))
    expect(screen.getByText('mod-9')).toBeInTheDocument()
    expect(screen.getByText('Target').nextSibling).toHaveTextContent('-')
    first.unmount()

    hooks.useModerationAuditV2.mockReturnValue(
      makeAudit([[{ ...row, actor_display_name: null, actor_id: null }]]),
    )
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /warning issued/i }))
    expect(screen.getByText('System')).toBeInTheDocument()
  })

  it('renders empty, primitive, and mixed metadata values', () => {
    hooks.useModerationAuditV2.mockReturnValue(makeAudit([[{ ...row, metadata: null }]]))
    const { unmount } = renderPage()
    fireEvent.click(screen.getByRole('button', { name: /warning issued/i }))
    expect(screen.getByText('No metadata recorded.')).toBeInTheDocument()
    unmount()

    hooks.useModerationAuditV2.mockReturnValue(makeAudit([[{ ...row, metadata: 'plain text' }]]))
    const second = renderPage()
    fireEvent.click(screen.getByRole('button', { name: /warning issued/i }))
    expect(screen.getByText('plain text')).toBeInTheDocument()
    second.unmount()

    hooks.useModerationAuditV2.mockReturnValue(
      makeAudit([[{ ...row, metadata: { enabled: true, missing: null, nested: { a: 1 } } }]]),
    )
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /warning issued/i }))
    expect(screen.getByText('Enabled')).toBeInTheDocument()
    expect(screen.getByText('Yes')).toBeInTheDocument()
    expect(screen.getByText('Missing')).toBeInTheDocument()
    expect(screen.getByText('-')).toBeInTheDocument()
    expect(screen.getByText('Nested')).toBeInTheDocument()
    expect(screen.getByText('{"a":1}')).toBeInTheDocument()
  })
})

describe('ModerationAuditPage pagination', () => {
  it('loads older entries', () => {
    const fetchNextPage = vi.fn()
    hooks.useModerationAuditV2.mockReturnValue(
      makeAudit([[row]], { hasNextPage: true, fetchNextPage }),
    )
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Load older entries' }))
    expect(fetchNextPage).toHaveBeenCalledTimes(1)
  })

  it('shows a disabled loading button while fetching the next page', () => {
    hooks.useModerationAuditV2.mockReturnValue(
      makeAudit([[row]], { hasNextPage: true, isFetchingNextPage: true }),
    )
    renderPage()

    const button = screen.getByRole('button', { name: 'Loading…' })
    expect(button).toBeDisabled()
  })
})

describe('ModerationAuditPage CSV export', () => {
  it('exports visible rows as a dated CSV', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1))
    expect(createObjectURL.mock.calls[0][0]).toBeInstanceOf(Blob)
    expect(clickSpy).toHaveBeenCalledTimes(1)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock')
  })

  it('collects older pages before exporting', async () => {
    const audit = makeAudit([[row]], { hasNextPage: true })
    audit.fetchNextPage = vi.fn(async () => {
      audit.hasNextPage = false
      return { data: { pages: [[row, { ...row, id: 'a-2' }]] } }
    })
    hooks.useModerationAuditV2.mockReturnValue(audit)

    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))

    await waitFor(() => expect(createObjectURL).toHaveBeenCalledTimes(1))
    expect(audit.fetchNextPage).toHaveBeenCalledTimes(1)
  })

  it('shows the exporting state and disables the button', async () => {
    let resolveFetch: (value: { data: { pages: ModerationAuditV2Row[][] } }) => void = () => {}
    const pending = new Promise<{ data: { pages: ModerationAuditV2Row[][] } }>((resolve) => {
      resolveFetch = resolve
    })
    const audit = makeAudit([[row]], { hasNextPage: true })
    audit.fetchNextPage = vi.fn(() => pending)
    hooks.useModerationAuditV2.mockReturnValue(audit)

    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    const exporting = screen.getByRole('button', { name: 'Exporting…' })
    expect(exporting).toBeDisabled()

    audit.hasNextPage = false
    resolveFetch({ data: { pages: [[row]] } })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Export CSV' })).toBeEnabled())
  })

  it('reports an export failure', async () => {
    const audit = makeAudit([[row]], { hasNextPage: true })
    audit.fetchNextPage = vi.fn().mockRejectedValue(new Error('network'))
    hooks.useModerationAuditV2.mockReturnValue(audit)

    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Export failed. Try narrowing the filters first.',
    )
  })
})
