import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { SessionRolePage } from './SessionRolePage'

const hooks = vi.hoisted(() => ({
  auth: { state: 'signedIn', userId: 'u1', email: 'a@b.test' } as { state: string },
  sessionRole: { role: 'member' as string | null, setRole: vi.fn(), clearRole: vi.fn() },
  mobile: false,
  access: {
    data: null as { available_session_roles: string[] } | null,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  },
  navigate: vi.fn(),
}))

vi.mock('react-router', () => ({
  Link: ({
    to,
    children,
    ...rest
  }: { to: string; children?: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  Navigate: ({ to, replace }: { to: string; replace?: boolean }) => (
    <div data-testid="navigated" data-replace={String(replace)}>
      {to}
    </div>
  ),
  useNavigate: () => hooks.navigate,
}))
vi.mock('../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../lib/device', () => ({ isMobileDevice: () => hooks.mobile }))
vi.mock('../components/theme-toggle', () => ({ ThemeToggle: () => null }))
vi.mock('../app/auth-context', () => ({ useAuth: () => hooks.auth }))
vi.mock('../app/session-role-context', () => ({ useSessionRole: () => hooks.sessionRole }))
vi.mock('../features/access', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/access')>()
  return { ...actual, useMyAccess: () => hooks.access }
})

beforeEach(() => {
  hooks.auth = { state: 'signedIn', userId: 'u1', email: 'a@b.test' }
  hooks.sessionRole = { role: 'member', setRole: vi.fn(), clearRole: vi.fn() }
  hooks.mobile = false
  hooks.access = {
    data: { available_session_roles: ['member', 'moderator', 'admin'] },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }
  hooks.navigate.mockClear()
})

describe('SessionRolePage guards', () => {
  it('renders nothing when signed out', () => {
    hooks.auth = { state: 'signedOut' }
    const { container } = render(<SessionRolePage />)
    expect(container).toBeEmptyDOMElement()
  })

  it('sends mobile members straight home', () => {
    hooks.mobile = true
    hooks.sessionRole = { role: 'member', setRole: vi.fn(), clearRole: vi.fn() }
    render(<SessionRolePage />)

    expect(screen.getByTestId('navigated')).toHaveTextContent('/home')
    expect(screen.getByTestId('navigated')).toHaveAttribute('data-replace', 'true')
  })

  it('resets a staff role to member and shows a spinner on mobile', () => {
    hooks.mobile = true
    hooks.sessionRole = { role: 'moderator', setRole: vi.fn(), clearRole: vi.fn() }
    const { container } = render(<SessionRolePage />)

    expect(hooks.sessionRole.setRole).toHaveBeenCalledWith('member')
    expect(container.querySelector('.animate-spin')).not.toBeNull()
    expect(screen.queryByTestId('navigated')).toBeNull()
  })
})

describe('SessionRolePage workspace states', () => {
  it('shows the loading row while access is pending', () => {
    hooks.access = { data: null, isPending: true, isError: false, refetch: vi.fn() }
    render(<SessionRolePage />)

    expect(screen.getByText('Loading your available workspaces...')).toBeVisible()
  })

  it('shows the error state and retries', () => {
    hooks.access = { data: null, isPending: false, isError: true, refetch: vi.fn() }
    render(<SessionRolePage />)

    expect(screen.getByText('Could not load your available workspaces.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(hooks.access.refetch).toHaveBeenCalledTimes(1)
  })

  it('lists every available workspace and opens the chosen one', () => {
    render(<SessionRolePage />)

    expect(screen.getByRole('list', { name: 'Available workspaces' })).toBeVisible()
    expect(screen.getByText('Member')).toBeVisible()
    expect(screen.getByText('Moderator')).toBeVisible()
    expect(screen.getByText('Admin')).toBeVisible()
    expect(screen.getByText('Use desktop for the best moderation experience.')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: /Member/ }))
    expect(hooks.sessionRole.setRole).toHaveBeenCalledWith('member')
    expect(hooks.navigate).toHaveBeenCalledWith('/home')

    fireEvent.click(screen.getByRole('button', { name: /Moderator/ }))
    expect(hooks.sessionRole.setRole).toHaveBeenCalledWith('moderator')
    expect(hooks.navigate).toHaveBeenCalledWith('/moderator')

    fireEvent.click(screen.getByRole('button', { name: /Admin/ }))
    expect(hooks.sessionRole.setRole).toHaveBeenCalledWith('admin')
    expect(hooks.navigate).toHaveBeenCalledWith('/admin')
  })

  it('omits staff-only hints when only Member is available', () => {
    hooks.access = {
      data: { available_session_roles: ['member'] },
      isPending: false,
      isError: false,
      refetch: vi.fn(),
    }
    render(<SessionRolePage />)

    expect(screen.getByRole('button', { name: /Member/ })).toBeVisible()
    expect(screen.queryByText('Moderator')).toBeNull()
    expect(screen.queryByText('Admin')).toBeNull()
    expect(screen.queryByText('Use desktop for the best moderation experience.')).toBeNull()
  })
})
