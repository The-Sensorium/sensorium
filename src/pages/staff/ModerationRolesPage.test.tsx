import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ModerationRolesPage } from './ModerationRolesPage'
import type {
  AccountSearchRow,
  PlatformRolePageRow,
} from '../../features/admin-moderation'

const hooks = vi.hoisted(() => ({
  assignments: {
    data: undefined as PlatformRolePageRow[] | undefined,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  },
  useRoleAssignments: vi.fn(),
  revoke: { mutateAsync: vi.fn(), isPending: false },
  grant: { mutateAsync: vi.fn(), isPending: false },
  accountSearch: {
    data: undefined as AccountSearchRow[] | undefined,
    isFetching: false,
    isError: false,
  },
}))

vi.mock('../../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../../components/Avatar', () => ({
  Avatar: ({ name }: { name: string }) => <span data-testid="avatar">{name}</span>,
}))
vi.mock('../../features/admin-moderation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../features/admin-moderation')>()
  return {
    ...actual,
    useRoleAssignments: hooks.useRoleAssignments,
    useRevokeRole: () => hooks.revoke,
    useGrantRole: () => hooks.grant,
    useAccountSearch: () => hooks.accountSearch,
  }
})

function roleRow(overrides: Partial<PlatformRolePageRow> & { id: string }): PlatformRolePageRow {
  return {
    display_name: 'Ada Lovelace',
    email: 'ada@example.test',
    grant_reason: 'Initial setup',
    granted_at: '2026-01-01T00:00:00Z',
    granted_by: 'admin-1',
    revoked_at: null,
    revoked_by: null,
    role: 'moderator',
    total_count: 1,
    user_id: 'u-1',
    ...overrides,
  } as PlatformRolePageRow
}

function accountRow(overrides: Partial<AccountSearchRow> = {}): AccountSearchRow {
  return {
    user_id: 'u-9',
    display_name: 'Rio Mendez',
    email: 'rio@example.test',
    ...overrides,
  } as AccountSearchRow
}

function renderPage() {
  return render(<ModerationRolesPage />)
}

function lastFilters() {
  return hooks.useRoleAssignments.mock.calls.at(-1)?.[0]
}

beforeEach(() => {
  hooks.useRoleAssignments.mockReset()
  hooks.assignments.data = []
  hooks.assignments.isLoading = false
  hooks.assignments.isError = false
  hooks.assignments.refetch.mockReset()
  hooks.revoke.mutateAsync.mockReset()
  hooks.revoke.mutateAsync.mockResolvedValue(undefined)
  hooks.revoke.isPending = false
  hooks.grant.mutateAsync.mockReset()
  hooks.grant.mutateAsync.mockResolvedValue(undefined)
  hooks.grant.isPending = false
  hooks.accountSearch.data = []
  hooks.accountSearch.isFetching = false
  hooks.accountSearch.isError = false
  hooks.useRoleAssignments.mockReturnValue(hooks.assignments)
})

describe('ModerationRolesPage states', () => {
  it('shows the default empty state', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'Role management' })).toBeInTheDocument()
    expect(screen.getByText('No active platform roles.')).toBeInTheDocument()
  })

  it('shows the loading spinner', () => {
    hooks.assignments.data = undefined
    hooks.assignments.isLoading = true
    const { container } = renderPage()
    expect(container.querySelector('svg.animate-spin')).toBeInTheDocument()
    expect(screen.queryByText('No active platform roles.')).not.toBeInTheDocument()
  })

  it('shows an error and retries', () => {
    hooks.assignments.data = undefined
    hooks.assignments.isError = true
    renderPage()

    expect(screen.getByText(/Couldn’t load role assignments/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
    expect(hooks.assignments.refetch).toHaveBeenCalledTimes(1)
  })

  it('explains an empty filtered result', () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'admin' } })
    expect(screen.getByText('No role assignments match these filters.')).toBeInTheDocument()
  })

  it('shows assignments, statuses, and only revoke active roles', () => {
    hooks.assignments.data = [
      roleRow({ id: 'r-1', display_name: 'Ada Lovelace', total_count: 3 }),
      roleRow({
        id: 'r-2',
        user_id: 'u-2',
        display_name: 'Bo Chen',
        email: 'bo@example.test',
        role: 'admin',
        revoked_at: '2026-02-01T00:00:00Z',
        total_count: 3,
      }),
      roleRow({ id: 'r-3', user_id: null, display_name: null, email: null, total_count: 3 }),
    ]
    renderPage()

    expect(screen.getByText('3 assignments')).toBeInTheDocument()
    expect(screen.getAllByText('Ada Lovelace').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Bo Chen').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Deleted account').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Active').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Revoked').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Deleted').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('button', { name: 'Revoke' })).toHaveLength(2)
  })

  it('uses the singular assignment label', () => {
    hooks.assignments.data = [roleRow({ id: 'r-1' })]
    renderPage()
    expect(screen.getByText('1 assignment')).toBeInTheDocument()
  })

  it('pages through assignments and disables the boundary buttons', () => {
    hooks.assignments.data = [roleRow({ id: 'r-1', total_count: 30 })]
    renderPage()

    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    const next = screen.getByRole('button', { name: 'Next' })
    expect(next).toBeEnabled()

    fireEvent.click(next)
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()
  })

  it('searches after the debounce and resets the page', async () => {
    hooks.assignments.data = [roleRow({ id: 'r-1', total_count: 30 })]
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(lastFilters()).toEqual(expect.objectContaining({ page: 2 }))

    fireEvent.change(screen.getByPlaceholderText('Search by name, email, or reason'), {
      target: { value: '  ada  ' },
    })

    await waitFor(() =>
      expect(lastFilters()).toEqual(expect.objectContaining({ search: 'ada', page: 1 })),
    )
  })
})

describe('ModerationRolesPage filters', () => {
  it('passes role and revoked filters through and resets to page one', () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'admin' } })
    expect(screen.getByLabelText('Role')).toHaveValue('admin')
    expect(lastFilters()).toEqual(expect.objectContaining({ role: 'admin', page: 1 }))

    fireEvent.click(screen.getByRole('checkbox', { name: 'Include revoked' }))
    expect(screen.getByRole('checkbox', { name: 'Include revoked' })).toBeChecked()
    expect(lastFilters()).toEqual(expect.objectContaining({ includeRevoked: true, page: 1, pageSize: 25 }))
  })

  it('shows the filtered empty message when including revoked rows', () => {
    renderPage()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include revoked' }))
    expect(screen.getByText('No role assignments match these filters.')).toBeInTheDocument()
  })
})

describe('ModerationRolesPage revoke flow', () => {
  beforeEach(() => {
    hooks.assignments.data = [roleRow({ id: 'r-1', display_name: 'Ada Lovelace' })]
  })

  it('requires a reason and revokes with a trimmed reason', async () => {
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: 'Revoke' })[0])

    expect(screen.getAllByText(/Revoke Moderator from Ada Lovelace\?/).length).toBeGreaterThan(0)
    const reason = screen.getAllByPlaceholderText('Reason for revoking (required)')[0]
    const confirm = screen.getAllByRole('button', { name: 'Confirm revoke' })[0]
    expect(confirm).toBeDisabled()

    fireEvent.change(reason, { target: { value: '  policy violation  ' } })
    expect(confirm).toBeEnabled()
    fireEvent.click(confirm)

    await waitFor(() =>
      expect(hooks.revoke.mutateAsync).toHaveBeenCalledWith({
        p_user_id: 'u-1',
        p_role: 'moderator',
        p_reason: 'policy violation',
      }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Moderator role revoked from Ada Lovelace.')
  })

  it('cancels a pending revoke', () => {
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: 'Revoke' })[0])
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel' })[0])

    expect(screen.queryByText(/Revoke Moderator from Ada Lovelace\?/)).not.toBeInTheDocument()
    expect(hooks.revoke.mutateAsync).not.toHaveBeenCalled()
  })

  it('shows a friendly revoke error and keeps the confirmation open', async () => {
    hooks.revoke.mutateAsync.mockRejectedValue(new Error('cannot_revoke_self'))
    renderPage()
    fireEvent.click(screen.getAllByRole('button', { name: 'Revoke' })[0])
    fireEvent.change(screen.getAllByPlaceholderText('Reason for revoking (required)')[0], {
      target: { value: 'self revoke' },
    })
    fireEvent.click(screen.getAllByRole('button', { name: 'Confirm revoke' })[0])

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Action blocked: you cannot revoke your own role.',
    )
    expect(screen.getAllByText(/Revoke Moderator from Ada Lovelace\?/).length).toBeGreaterThan(0)
  })

  it('disables revoke while a revoke is pending', () => {
    hooks.revoke.isPending = true
    renderPage()
    for (const button of screen.getAllByRole('button', { name: 'Revoke' })) {
      expect(button).toBeDisabled()
    }
  })
})

describe('ModerationRolesPage grant flow', () => {
  it('requires an account and a reason before granting', async () => {
    hooks.accountSearch.data = [accountRow()]
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Grant role' }))

    const dialog = screen.getByRole('dialog', { name: 'Grant a role' })
    const submit = within(dialog).getByRole('button', { name: 'Grant role' })
    expect(submit).toBeDisabled()

    fireEvent.change(within(dialog).getByPlaceholderText('Search by name or email'), { target: { value: 'ri' } })
    fireEvent.click(within(dialog).getByRole('option', { name: /Rio Mendez/ }))

    expect(within(dialog).getByText(/Selected:/)).toHaveTextContent('Rio Mendez')
    expect(submit).toBeDisabled()

    fireEvent.change(within(dialog).getByPlaceholderText('Why is this role being granted?'), {
      target: { value: '  needs access  ' },
    })
    expect(submit).toBeEnabled()
  })

  it('grants the selected role with the trimmed reason', async () => {
    hooks.accountSearch.data = [accountRow()]
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Grant role' }))

    const dialog = screen.getByRole('dialog', { name: 'Grant a role' })
    fireEvent.change(within(dialog).getByPlaceholderText('Search by name or email'), { target: { value: 'ri' } })
    fireEvent.click(within(dialog).getByRole('option', { name: /Rio Mendez/ }))
    fireEvent.change(within(dialog).getByLabelText('Role'), { target: { value: 'admin' } })
    fireEvent.change(within(dialog).getByPlaceholderText('Why is this role being granted?'), {
      target: { value: '  needs access  ' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Grant role' }))

    await waitFor(() =>
      expect(hooks.grant.mutateAsync).toHaveBeenCalledWith({
        p_user_id: 'u-9',
        p_role: 'admin',
        p_reason: 'needs access',
      }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Admin role granted to Rio Mendez.')
    expect(screen.queryByRole('dialog', { name: 'Grant a role' })).not.toBeInTheDocument()
  })

  it('clears the selected account so another can be chosen', () => {
    hooks.accountSearch.data = [accountRow()]
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Grant role' }))

    const dialog = screen.getByRole('dialog', { name: 'Grant a role' })
    fireEvent.change(within(dialog).getByPlaceholderText('Search by name or email'), { target: { value: 'ri' } })
    fireEvent.click(within(dialog).getByRole('option', { name: /Rio Mendez/ }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choose a different account' }))

    expect(within(dialog).queryByText(/Selected:/)).not.toBeInTheDocument()
    expect(within(dialog).getByPlaceholderText('Search by name or email')).toHaveValue('')
  })

  it('shows account search, empty, and error states', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Grant role' }))
    const dialog = screen.getByRole('dialog', { name: 'Grant a role' })
    const search = within(dialog).getByPlaceholderText('Search by name or email')

    fireEvent.change(search, { target: { value: 'ri' } })
    expect(within(dialog).getByText('No matching accounts found.')).toBeInTheDocument()

    hooks.accountSearch.isFetching = true
    fireEvent.change(search, { target: { value: 'rio' } })
    expect(within(dialog).getByText('Searching accounts...')).toBeInTheDocument()

    hooks.accountSearch.isFetching = false
    hooks.accountSearch.isError = true
    fireEvent.change(search, { target: { value: 'rios' } })
    expect(within(dialog).getByText('Could not search accounts. Try again.')).toBeInTheDocument()
  })

  it('surfaces a grant failure', async () => {
    hooks.accountSearch.data = [accountRow()]
    hooks.grant.mutateAsync.mockRejectedValue(new Error('already_assigned'))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Grant role' }))

    const dialog = screen.getByRole('dialog', { name: 'Grant a role' })
    fireEvent.change(within(dialog).getByPlaceholderText('Search by name or email'), { target: { value: 'ri' } })
    fireEvent.click(within(dialog).getByRole('option', { name: /Rio Mendez/ }))
    fireEvent.change(within(dialog).getByPlaceholderText('Why is this role being granted?'), {
      target: { value: 'duplicate' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Grant role' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'That role is already assigned to this user.',
    )
    expect(screen.getByRole('dialog', { name: 'Grant a role' })).toBeInTheDocument()
  })

  it('closes the dialog on cancel without granting', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Grant role' }))
    const dialog = screen.getByRole('dialog', { name: 'Grant a role' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog', { name: 'Grant a role' })).not.toBeInTheDocument()
    expect(hooks.grant.mutateAsync).not.toHaveBeenCalled()
  })
})
