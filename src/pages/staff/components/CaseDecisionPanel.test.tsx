import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { ModerationCaseV2Row } from '../../../features/admin-moderation'
import { CaseDecisionPanel } from './CaseDecisionPanel'

const hooks = vi.hoisted(() => {
  const mutation = () => ({ mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false })
  return {
    claim: mutation(),
    release: mutation(),
    resolve: mutation(),
    warn: mutation(),
    restrict: mutation(),
    addNote: mutation(),
    queue: vi.fn(),
  }
})

vi.mock('../../../features/admin-moderation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../features/admin-moderation')>()
  return {
    ...actual,
    useClaimReport: () => hooks.claim,
    useReleaseReport: () => hooks.release,
    useResolveReport: () => hooks.resolve,
    useIssueWarning: () => hooks.warn,
    useApplyRestriction: () => hooks.restrict,
    useAddCaseNote: () => hooks.addNote,
    useModerationQueueV2: hooks.queue,
    useModerationPolicies: () => ({ data: [], isLoading: false, isError: false }),
  }
})

const baseRow = {
  id: 'r-1',
  cluster_name: 'Aurora',
  reason: 'harassment',
  status: 'reviewing',
  assigned_to: 'me',
  assigned_to_display_name: 'Diya',
  target: { id: 'u-1', display_name: 'Rio Mendez' },
  target_user_id: 'u-1',
} as unknown as ModerationCaseV2Row

function renderPanel(
  overrides: Partial<ModerationCaseV2Row> = {},
  props: Partial<{ claimedByMe: boolean; isModerator: boolean; isAdmin: boolean }> = {},
) {
  return render(
    <MemoryRouter>
      <CaseDecisionPanel
        data={{ ...baseRow, ...overrides }}
        claimedByMe
        isModerator
        isAdmin={false}
        queueHref="/admin/reports"
        {...props}
      />
    </MemoryRouter>,
  )
}

function openOutcome(label: string) {
  fireEvent.click(screen.getByRole('button', { name: label }))
  return screen.getByRole('dialog')
}

describe('CaseDecisionPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.queue.mockReturnValue({ data: { pages: [[]] } })
  })

  it('asks an unassigned case to be claimed first', () => {
    renderPanel({ status: 'pending', assigned_to: null } as Partial<ModerationCaseV2Row>, { claimedByMe: false })
    fireEvent.click(screen.getByRole('button', { name: 'Claim case' }))
    expect(hooks.claim.mutateAsync).toHaveBeenCalledWith({ p_report_id: 'r-1' })
    expect(screen.queryByRole('button', { name: 'Warning' })).not.toBeInTheDocument()
  })

  it('confirms a dismissal without claiming', () => {
    renderPanel({ status: 'pending', assigned_to: null } as Partial<ModerationCaseV2Row>, { claimedByMe: false })
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss without claiming' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm dismiss' }))
    expect(hooks.resolve.mutateAsync).toHaveBeenCalledWith({ p_report_id: 'r-1', p_status: 'dismissed', p_note: 'no action taken' })
  })

  it('confirms before releasing the case', async () => {
    renderPanel()
    const dialog = openOutcome('Release case')
    expect(dialog).toHaveTextContent('Release this case?')
    fireEvent.click(screen.getByRole('button', { name: 'Keep reviewing' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(hooks.release.mutateAsync).not.toHaveBeenCalled()

    openOutcome('Release case')
    const buttons = screen.getAllByRole('button', { name: 'Release case' })
    fireEvent.click(buttons[buttons.length - 1])
    expect(hooks.release.mutateAsync).toHaveBeenCalledWith({ p_report_id: 'r-1' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('names the reviewer when someone else holds the case', () => {
    renderPanel({ assigned_to: 'other', assigned_to_display_name: 'Mara' } as Partial<ModerationCaseV2Row>, { claimedByMe: false })
    expect(screen.getByText(/Mara is reviewing this case/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Warning' })).not.toBeInTheDocument()
  })

  it('shows the outcomes as buttons without opening a form', () => {
    renderPanel()
    expect(screen.getByRole('button', { name: 'No action' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Warning' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Suspension' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('hides the ban outcome from moderators', () => {
    renderPanel()
    expect(screen.queryByRole('button', { name: 'Ban' })).not.toBeInTheDocument()
  })

  it('opens a warning dialog that needs a member message, then saves the internal note', async () => {
    renderPanel()
    const dialog = openOutcome('Warning')
    expect(dialog).toHaveAccessibleName('Warn Rio Mendez')
    expect(screen.getByRole('button', { name: 'Send warning' })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Message to the member'), { target: { value: 'Please stop.' } })
    fireEvent.change(screen.getByLabelText(/Internal note/), { target: { value: 'first offence' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send warning' }))
    await waitFor(() =>
      expect(hooks.warn.mutateAsync).toHaveBeenCalledWith({
        p_user_id: 'u-1',
        p_reason: 'Please stop.',
        p_report_id: 'r-1',
        p_policy_code: 'harassment',
      }),
    )
    await waitFor(() => expect(hooks.addNote.mutateAsync).toHaveBeenCalledWith({ p_report_id: 'r-1', p_note: 'first offence' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('cancels a dialog without acting', () => {
    renderPanel()
    openOutcome('Warning')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(hooks.warn.mutateAsync).not.toHaveBeenCalled()
  })

  it('suspends for the chosen number of days', async () => {
    renderPanel()
    openOutcome('Suspension')
    fireEvent.change(screen.getByLabelText('Message to the member'), { target: { value: 'Time out.' } })
    fireEvent.change(screen.getByLabelText('Suspension duration in days'), { target: { value: '5' } })
    fireEvent.click(screen.getByRole('button', { name: 'Suspend for 5 days' }))
    await waitFor(() =>
      expect(hooks.restrict.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ p_user_id: 'u-1', p_status: 'suspended', p_expires_at: expect.any(String) }),
      ),
    )
  })

  it('caps moderator suspensions at seven days', () => {
    renderPanel()
    openOutcome('Suspension')
    fireEvent.change(screen.getByLabelText('Message to the member'), { target: { value: 'Time out.' } })
    fireEvent.change(screen.getByLabelText('Suspension duration in days'), { target: { value: '30' } })
    expect(screen.getByRole('button', { name: 'Suspend for 30 days' })).toBeDisabled()
  })

  it('lets an admin ban from a dialog that explains the impact', async () => {
    renderPanel({}, { isAdmin: true })
    openOutcome('Ban')
    expect(screen.getByText(/revokes all roles/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Message to the member'), { target: { value: 'Banned.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ban permanently' }))
    await waitFor(() =>
      expect(hooks.restrict.mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({ p_status: 'banned', p_reason: 'Banned.' }),
      ),
    )
    expect(hooks.restrict.mutateAsync.mock.calls[0][0]).not.toHaveProperty('p_expires_at')
  })

  it('dismisses with the internal note as the resolution', async () => {
    renderPanel()
    openOutcome('No action')
    expect(screen.queryByLabelText('Message to the member')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/Internal note/), { target: { value: 'not a violation' } })
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss report' }))
    await waitFor(() =>
      expect(hooks.resolve.mutateAsync).toHaveBeenCalledWith({ p_report_id: 'r-1', p_status: 'dismissed', p_note: 'not a violation' }),
    )
  })

  it('keeps the dialog open and shows the error when a decision fails', async () => {
    hooks.warn.mutateAsync.mockRejectedValueOnce(new Error('cannot_moderate_staff'))
    renderPanel()
    openOutcome('Warning')
    fireEvent.change(screen.getByLabelText('Message to the member'), { target: { value: 'Stop.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send warning' }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(hooks.addNote.mutateAsync).not.toHaveBeenCalled()
  })

  it('offers the next unclaimed case once this one is closed', () => {
    hooks.queue.mockReturnValue({ data: { pages: [[{ id: 'r-1' }, { id: 'r-2' }]] } })
    renderPanel({ status: 'actioned' } as Partial<ModerationCaseV2Row>)
    expect(screen.getByRole('status')).toHaveTextContent('This case is closed: actioned.')
    expect(screen.getByRole('link', { name: 'Next case' })).toHaveAttribute('href', '/admin/reports/r-2')
    expect(hooks.queue).toHaveBeenCalledWith({ sla: 'open', assignee: 'unassigned', order: 'due' }, 2)
  })

  it('falls back to the queue when nothing is waiting', () => {
    renderPanel({ status: 'dismissed' } as Partial<ModerationCaseV2Row>)
    expect(screen.queryByRole('link', { name: 'Next case' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to queue' })).toHaveAttribute('href', '/admin/reports')
  })
})
