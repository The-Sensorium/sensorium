import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { RestrictedAccountPage } from './RestrictedAccountPage'

const hooks = vi.hoisted(() => ({
  access: {
    data: null as { account_status: string; restriction_expires_at: string | null } | null,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  },
  appeal: { data: [] as { id: string }[] },
  deleteAccount: { mutateAsync: vi.fn(), isPending: false },
  signOut: vi.fn(),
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
  useNavigate: () => hooks.navigate,
}))
vi.mock('../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../components/FixedThemeToggle', () => ({ FixedThemeToggle: () => null }))
vi.mock('../lib/supabase', () => ({ requireSupabase: () => ({ auth: { signOut: hooks.signOut } }) }))
vi.mock('../features/access', () => ({ useMyAccess: () => hooks.access }))
vi.mock('../features/appeals', () => ({ useMyAppeal: () => hooks.appeal }))
vi.mock('../features/moderation', () => ({ useDeleteAccount: () => hooks.deleteAccount }))

function accessFor(status: string, expires: string | null = null) {
  return { data: { account_status: status, restriction_expires_at: expires }, isPending: false, isError: false, refetch: vi.fn() }
}

beforeEach(() => {
  hooks.access = accessFor('suspended')
  hooks.appeal = { data: [] }
  hooks.deleteAccount = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }
  hooks.signOut = vi.fn().mockResolvedValue({ error: null })
  hooks.navigate.mockClear()
})

describe('RestrictedAccountPage access states', () => {
  it('shows a spinner while access is pending', () => {
    hooks.access = { data: null, isPending: true, isError: false, refetch: vi.fn() }
    const { container } = render(<RestrictedAccountPage />)
    expect(container.querySelector('.animate-spin')).not.toBeNull()
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('shows the retry state when access fails to load', () => {
    hooks.access = { data: null, isPending: false, isError: true, refetch: vi.fn() }
    render(<RestrictedAccountPage />)

    expect(screen.getByText('Couldn’t load your account status.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
    expect(hooks.access.refetch).toHaveBeenCalledTimes(1)
  })
})

describe('RestrictedAccountPage status copy', () => {
  it('describes a suspension with its resume date and an appeal link', () => {
    hooks.access = accessFor('suspended', '2026-09-01T00:00:00Z')
    render(<RestrictedAccountPage />)

    expect(screen.getByRole('heading', { name: 'Account suspended' })).toBeVisible()
    expect(
      screen.getByText(/Your account is temporarily unavailable. If you think this is a mistake, you can appeal the decision./),
    ).toBeVisible()
    expect(screen.getByText(/Your access resumes on/)).toBeVisible()
    expect(screen.getByRole('link', { name: /Appeal this decision/ })).toHaveAttribute('href', '/appeal')
  })

  it('describes a permanent restriction without a resume date', () => {
    hooks.access = accessFor('banned')
    render(<RestrictedAccountPage />)

    expect(screen.getByRole('heading', { name: 'Account restricted' })).toBeVisible()
    expect(screen.getByText(/Your account is no longer able to use Sensorium./)).toBeVisible()
    expect(screen.queryByText(/Your access resumes on/)).toBeNull()
  })

  it('links to an existing appeal when one is on file', () => {
    hooks.appeal = { data: [{ id: 'a1' }] }
    render(<RestrictedAccountPage />)

    expect(screen.getByRole('link', { name: /Review your appeal/ })).toHaveAttribute('href', '/appeal')
  })
})

describe('RestrictedAccountPage sign out', () => {
  it('signs out and returns to the login page', async () => {
    render(<RestrictedAccountPage />)

    fireEvent.click(screen.getByRole('button', { name: /Sign out/ }))
    await waitFor(() => expect(hooks.signOut).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(hooks.navigate).toHaveBeenCalledWith('/auth/login'))
  })

  it('shows an error when signing out fails', async () => {
    hooks.signOut = vi.fn().mockRejectedValue(new Error('offline'))
    render(<RestrictedAccountPage />)

    fireEvent.click(screen.getByRole('button', { name: /Sign out/ }))
    expect(await screen.findByText('Could not sign out. Please try again.')).toBeVisible()
    expect(hooks.navigate).not.toHaveBeenCalled()
  })
})

describe('RestrictedAccountPage delete account', () => {
  it('confirms, can be cancelled, then deletes', async () => {
    render(<RestrictedAccountPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))
    expect(screen.getByText(/Deleting your account permanently removes it. This cannot be undone./)).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Keep my account' }))
    expect(screen.queryByText(/Deleting your account permanently removes it./)).toBeNull()
    expect(hooks.deleteAccount.mutateAsync).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))

    await waitFor(() => expect(hooks.deleteAccount.mutateAsync).toHaveBeenCalledTimes(1))
  })

  it('shows the delete error and keeps the panel open', async () => {
    hooks.deleteAccount = { mutateAsync: vi.fn().mockRejectedValue(new Error('nope')), isPending: false }
    render(<RestrictedAccountPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))

    expect(await screen.findByText('Could not delete your account. Please try again.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Keep my account' })).toBeVisible()
  })

  it('disables the confirm button while deleting', () => {
    hooks.deleteAccount.isPending = true
    render(<RestrictedAccountPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Delete my account' }))
    expect(screen.getByRole('button', { name: 'Delete my account' })).toBeDisabled()
  })
})
