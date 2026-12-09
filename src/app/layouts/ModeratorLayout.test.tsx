import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { ModeratorLayout } from './ModeratorLayout'

const hooks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useMyAccess: vi.fn(),
  useNotificationsChannel: vi.fn(),
  useStaffUnreadCounts: vi.fn(),
  useMfaStatus: vi.fn(),
}))

vi.mock('../auth-context', () => ({ useAuth: hooks.useAuth }))
vi.mock('../../features/access', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../features/access')>()
  return { ...actual, useMyAccess: hooks.useMyAccess }
})
vi.mock('../../features/notifications', () => ({
  useNotificationsChannel: hooks.useNotificationsChannel,
  useStaffUnreadCounts: hooks.useStaffUnreadCounts,
}))
vi.mock('../../features/staff-mfa', () => ({ useMfaStatus: hooks.useMfaStatus }))
vi.mock('../../components/ProfileMenu', () => ({ ProfileMenu: () => null }))
vi.mock('../../components/theme-toggle', () => ({ ThemeToggle: () => null }))
vi.mock('../../components/SwitchRoleButton', () => ({ SwitchRoleButton: () => null }))

const access = {
  user_id: 'u1',
  roles: ['moderator'],
  available_session_roles: ['member', 'moderator'],
  capabilities: ['can_moderate'],
  account_status: 'active',
}

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/moderator/reports']}>
      <Routes>
        <Route element={<ModeratorLayout />}>
          <Route path="/moderator/reports" element={<div>Reports body</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'mod@example.com' })
  hooks.useMyAccess.mockReturnValue({ data: access, isLoading: false, isError: false })
  hooks.useStaffUnreadCounts.mockReturnValue({ data: { reports: 3, appeals: 0 } })
  hooks.useMfaStatus.mockReturnValue({
    isLoading: false,
    isError: false,
    data: { verifiedTotpCount: 0 },
  })
})

describe('ModeratorLayout', () => {
  it('renders the three moderator links without an overflow menu', () => {
    renderLayout()

    expect(screen.getByText('Reports body')).toBeVisible()
    expect(screen.getAllByRole('link', { name: 'Dashboard' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: /Reports/ })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Accounts' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Dashboard' })[0]).toHaveAttribute(
      'href',
      '/moderator',
    )
    expect(screen.getAllByRole('link', { name: /Reports/ })[0]).toHaveAttribute(
      'href',
      '/moderator/reports',
    )
    expect(screen.getAllByRole('link', { name: 'Accounts' })[0]).toHaveAttribute(
      'href',
      '/moderator/accounts',
    )
    expect(screen.queryByRole('button', { name: 'More' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Audit' })).toBeNull()
  })

  it('shows unread badges for the moderator reports tab', () => {
    renderLayout()
    const navs = screen.getAllByRole('navigation', { name: 'Staff navigation' })

    const desktopReports = within(navs[0]!).getByRole('link', { name: /Reports/ })
    expect(within(desktopReports).getByLabelText('3 unread notifications')).toBeVisible()
  })

  it('renders the MFA setup banner for a moderator', () => {
    renderLayout()

    expect(
      screen.getByText('Staff sign-ins will soon require two-step verification.'),
    ).toBeVisible()
  })

  it('wires the notifications channel to the signed-in user', () => {
    renderLayout()
    expect(hooks.useNotificationsChannel).toHaveBeenCalledWith('u1')
  })
})
