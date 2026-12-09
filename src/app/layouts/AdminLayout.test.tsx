import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AdminLayout } from './AdminLayout'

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
  roles: ['admin'],
  available_session_roles: ['member', 'admin'],
  capabilities: ['can_moderate', 'can_manage_roles', 'can_view_audit_log'],
  account_status: 'active',
}

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<div>Admin dashboard body</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'staff@example.com' })
  hooks.useMyAccess.mockReturnValue({ data: access, isLoading: false, isError: false })
  hooks.useStaffUnreadCounts.mockReturnValue({ data: { reports: 0, appeals: 0 } })
  hooks.useMfaStatus.mockReturnValue({
    isLoading: false,
    isError: false,
    data: { verifiedTotpCount: 0 },
  })
})

describe('AdminLayout', () => {
  it('renders the staff nav, routed content, and wires notifications', () => {
    renderLayout()

    expect(screen.getByText('Sensorium')).toBeVisible()
    expect(screen.getByText('Admin dashboard body')).toBeVisible()
    expect(hooks.useNotificationsChannel).toHaveBeenCalledWith('u1')

    expect(screen.getAllByRole('link', { name: 'Dashboard' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Reports' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Appeals' })).toHaveLength(2)
    expect(screen.getAllByRole('navigation', { name: 'Staff navigation' })).toHaveLength(2)
  })

  it('opens the desktop and mobile overflow menus with the remaining admin links', () => {
    renderLayout()
    const [desktop, mobile] = screen.getAllByRole('navigation', { name: 'Staff navigation' })

    fireEvent.click(within(desktop).getByRole('button', { name: 'More' }))
    const desktopMenu = within(desktop).getByRole('menu')
    expect(within(desktopMenu).getByRole('menuitem', { name: 'Accounts' })).toHaveAttribute(
      'href',
      '/admin/accounts',
    )
    expect(within(desktopMenu).getByRole('menuitem', { name: 'Roles' })).toHaveAttribute(
      'href',
      '/admin/roles',
    )
    expect(within(desktopMenu).getByRole('menuitem', { name: 'Audit' })).toHaveAttribute(
      'href',
      '/admin/audit',
    )
    expect(within(desktopMenu).getByRole('menuitem', { name: 'Metrics' })).toHaveAttribute(
      'href',
      '/admin/metrics',
    )

    fireEvent.click(within(desktop).getByRole('button', { name: 'More' }))
    fireEvent.click(within(mobile).getByRole('button', { name: 'More' }))
    const mobileMenu = screen.getByRole('menu')
    expect(within(mobileMenu).getByRole('menuitem', { name: 'Audit' })).toHaveAttribute(
      'href',
      '/admin/audit',
    )
  })

  it('shows the MFA setup banner for staff without a verified authenticator', () => {
    renderLayout()

    expect(
      screen.getByText('Staff sign-ins will soon require two-step verification.'),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Set it up now' })).toHaveAttribute('href', '/mfa-setup')
  })

  it('hides the MFA banner once an authenticator is verified', () => {
    hooks.useMfaStatus.mockReturnValue({
      isLoading: false,
      isError: false,
      data: { verifiedTotpCount: 1 },
    })
    renderLayout()

    expect(
      screen.queryByText('Staff sign-ins will soon require two-step verification.'),
    ).toBeNull()
  })

  it('hides the MFA banner without a moderating capability', () => {
    hooks.useMyAccess.mockReturnValue({
      data: { ...access, capabilities: ['can_view_audit_log'] },
      isLoading: false,
      isError: false,
    })
    renderLayout()

    expect(
      screen.queryByText('Staff sign-ins will soon require two-step verification.'),
    ).toBeNull()
  })

  it('renders no banner while access is missing', () => {
    hooks.useMyAccess.mockReturnValue({ data: null, isLoading: true, isError: false })
    renderLayout()

    expect(
      screen.queryByText('Staff sign-ins will soon require two-step verification.'),
    ).toBeNull()
    expect(screen.getByText('Admin dashboard body')).toBeVisible()
  })

  it('passes a signed-out user to the notifications channel', () => {
    hooks.useAuth.mockReturnValue({ state: 'signedOut' })
    renderLayout()

    expect(hooks.useNotificationsChannel).toHaveBeenCalledWith(null)
  })
})
