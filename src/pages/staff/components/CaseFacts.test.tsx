import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ModerationCaseV2Row } from '../../../features/admin-moderation'
import { CaseFacts } from './CaseFacts'

const hooks = vi.hoisted(() => {
  const mutation = () => ({ mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false })
  return { severity: mutation(), escalate: mutation(), assign: mutation() }
})

vi.mock('../../../features/notifications', () => ({
  timeAgo: () => 'just now',
  timeUntil: () => 'in 3 hours',
}))

vi.mock('../../../features/admin-moderation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../features/admin-moderation')>()
  return {
    ...actual,
    useSetCaseSeverity: () => hooks.severity,
    useEscalateCase: () => hooks.escalate,
    useAssignCase: () => hooks.assign,
    useStaffReviewers: () => ({
      isLoading: false,
      data: [
        { user_id: 'me', display_name: 'Diya', email: null, roles: ['admin'] },
        { user_id: 'u-mara', display_name: 'Mara', email: null, roles: ['moderator'] },
      ],
    }),
  }
})

const row = {
  id: 'r-1',
  status: 'reviewing',
  severity: 'low',
  due_at: '2099-01-01T00:00:00Z',
  escalated_at: null,
  assigned_to: 'me',
  assigned_to_display_name: 'Diya',
} as unknown as ModerationCaseV2Row

describe('CaseFacts', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows severity, deadline and reviewer as plain facts when the viewer cannot triage', () => {
    render(<CaseFacts data={{ ...row, assigned_to: 'u-mara', assigned_to_display_name: 'Mara' }} claimedByMe={false} open isAdmin={false} />)
    expect(screen.getByText('Low')).toBeInTheDocument()
    expect(screen.getByText('Due in 3 hours')).toBeInTheDocument()
    expect(screen.getByText('Mara')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('shows the final status once closed', () => {
    render(<CaseFacts data={{ ...row, status: 'dismissed' }} claimedByMe={false} open={false} isAdmin />)
    expect(screen.getByText('Dismissed')).toBeInTheDocument()
    expect(screen.queryByText('Due in 3 hours')).not.toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('changes severity in a dialog with its own reason', async () => {
    render(<CaseFacts data={row} claimedByMe open isAdmin={false} />)
    fireEvent.click(screen.getByRole('button', { name: /Severity/ }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Change severity')
    const apply = screen.getByRole('button', { name: 'Apply severity' })
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'threats' } })
    expect(apply).toBeDisabled()
    fireEvent.click(screen.getByRole('radio', { name: 'Urgent' }))
    fireEvent.click(apply)
    await waitFor(() =>
      expect(hooks.severity.mutateAsync).toHaveBeenCalledWith({ p_report_id: 'r-1', p_severity: 'urgent', p_reason: 'threats' }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Severity set to urgent.')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('escalates with a reason', async () => {
    render(<CaseFacts data={row} claimedByMe open isAdmin={false} />)
    fireEvent.click(screen.getByRole('button', { name: /Escalation/ }))
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'needs senior review' } })
    fireEvent.click(screen.getByRole('button', { name: 'Escalate case' }))
    await waitFor(() =>
      expect(hooks.escalate.mutateAsync).toHaveBeenCalledWith({ p_report_id: 'r-1', p_reason: 'needs senior review' }),
    )
  })

  it('shows an escalated case as read only', () => {
    render(<CaseFacts data={{ ...row, escalated_at: '2026-08-01T00:00:00Z' }} claimedByMe open isAdmin={false} />)
    expect(screen.queryByRole('button', { name: /Escalation/ })).not.toBeInTheDocument()
    expect(screen.getAllByText('Escalated').length).toBeGreaterThan(0)
  })

  it('reassigns to a staff member picked from the dropdown', async () => {
    render(<CaseFacts data={row} claimedByMe open isAdmin />)
    fireEvent.click(screen.getByRole('button', { name: /Reviewer/ }))
    expect(screen.getByRole('option', { name: /Diya/ })).toBeDisabled()
    fireEvent.change(screen.getByLabelText('New reviewer'), { target: { value: 'u-mara' } })
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'shift change' } })
    fireEvent.click(screen.getByRole('button', { name: 'Reassign case' }))
    await waitFor(() =>
      expect(hooks.assign.mutateAsync).toHaveBeenCalledWith({ p_report_id: 'r-1', p_assignee: 'u-mara', p_reason: 'shift change' }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Case reassigned to Mara.')
  })

  it('lets only admins reassign', () => {
    render(<CaseFacts data={row} claimedByMe open isAdmin={false} />)
    expect(screen.queryByRole('button', { name: /Reviewer/ })).not.toBeInTheDocument()
    expect(screen.getByText('You')).toBeInTheDocument()
  })
})
