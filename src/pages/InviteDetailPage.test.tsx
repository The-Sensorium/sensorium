import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { InviteDetailPage } from './InviteDetailPage'

type Detail = {
  cluster_id: string
  cluster_name: string
  creator_id: string
  creator_name: string
  member_count: number
  pending_count: number | null
  members: { id: string; display_name: string }[]
}

const hooks = vi.hoisted(() => ({
  detail: { data: null as Detail | null, isLoading: false, error: null as unknown },
  accept: { mutateAsync: vi.fn(), isPending: false, error: null as unknown },
  decline: { mutateAsync: vi.fn(), isPending: false, error: null as unknown },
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
  useParams: () => ({ invitationId: 'inv-1' }),
}))
vi.mock('../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../components/Avatar', () => ({ Avatar: () => <span aria-hidden /> }))
vi.mock('../features/created-clusters', () => ({
  useCreatedInviteDetail: () => hooks.detail,
}))
vi.mock('../features/votes', () => ({
  useAcceptInvitation: () => hooks.accept,
  useDeclineInvitation: () => hooks.decline,
}))

function detail(overrides: Partial<Detail> = {}): Detail {
  return {
    cluster_id: 'c1',
    cluster_name: 'Aurora',
    creator_id: 'u-creator',
    creator_name: 'Ana',
    member_count: 2,
    pending_count: 2,
    members: [
      { id: 'u-creator', display_name: 'Ana' },
      { id: 'u2', display_name: 'Bo' },
    ],
    ...overrides,
  }
}

beforeEach(() => {
  hooks.detail = { data: detail(), isLoading: false, error: null }
  hooks.accept = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false, error: null }
  hooks.decline = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false, error: null }
  hooks.navigate.mockClear()
})

describe('InviteDetailPage states', () => {
  it('shows a loading state', () => {
    hooks.detail = { data: null, isLoading: true, error: null }
    render(<InviteDetailPage />)
    expect(screen.getByText(/Loading invitation/)).toBeVisible()
  })

  it('shows the unavailable state when the invitation cannot be read', () => {
    hooks.detail = { data: null, isLoading: false, error: null }
    render(<InviteDetailPage />)
    expect(
      screen.getByText(/This invitation isn’t available. It may have been answered or withdrawn./),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: /Home/ })).toHaveAttribute('href', '/home')
  })
})

describe('InviteDetailPage content', () => {
  it('renders the creator, roster and pending invitations', () => {
    render(<InviteDetailPage />)

    expect(screen.getByRole('heading', { name: 'You’ve been invited to join a cluster' })).toBeVisible()
    expect(screen.getByText('Ana invited you to join Aurora.')).toBeVisible()
    expect(screen.getByText('2 members')).toBeVisible()
    expect(screen.getByText('Creator')).toBeVisible()
    expect(screen.getByText('Joined')).toBeVisible()
    expect(screen.getByText('1 more invitation pending')).toBeVisible()
  })

  it('uses singular member and invitation copy', () => {
    hooks.detail.data = detail({ member_count: 1, pending_count: 2, members: [{ id: 'u-creator', display_name: 'Ana' }] })
    render(<InviteDetailPage />)

    expect(screen.getByText('1 member')).toBeVisible()
    expect(screen.getByText('1 more invitation pending')).toBeVisible()
  })

  it('uses plural copy for more pending invitations and hides the line at one pending', () => {
    hooks.detail.data = detail({ pending_count: 3 })
    const { rerender } = render(<InviteDetailPage />)

    expect(screen.getByText('2 more invitations pending')).toBeVisible()

    hooks.detail.data = detail({ pending_count: 1 })
    rerender(<InviteDetailPage />)
    expect(screen.queryByText(/more invitation/)).toBeNull()
  })

  it('shows detail, accept and decline errors', () => {
    hooks.detail.error = new Error('Detail failed')
    const { rerender } = render(<InviteDetailPage />)
    expect(screen.getByRole('alert')).toHaveTextContent('Detail failed')

    hooks.detail.error = null
    hooks.accept.error = new Error('Accept failed')
    rerender(<InviteDetailPage />)
    expect(screen.getByRole('alert')).toHaveTextContent('Accept failed')
  })
})

describe('InviteDetailPage accept', () => {
  it('accepts the invitation and opens the members page', async () => {
    render(<InviteDetailPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Accept invitation' }))

    await waitFor(() => expect(hooks.accept.mutateAsync).toHaveBeenCalledWith('inv-1'))
    await waitFor(() => expect(hooks.navigate).toHaveBeenCalledWith('/cluster/c1/members'))
  })

  it('stays and surfaces the error when accepting fails', async () => {
    hooks.accept = {
      mutateAsync: vi.fn().mockRejectedValue(new Error('Invitation expired')),
      isPending: false,
      error: new Error('Invitation expired'),
    }
    render(<InviteDetailPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Accept invitation' }))

    await waitFor(() => expect(hooks.accept.mutateAsync).toHaveBeenCalled())
    expect(screen.getByRole('alert')).toHaveTextContent('Invitation expired')
    expect(hooks.navigate).not.toHaveBeenCalled()
  })

  it('disables both actions while accepting', () => {
    hooks.accept.isPending = true
    render(<InviteDetailPage />)

    expect(screen.getByRole('button', { name: 'Decline' })).toBeDisabled()
    const accept = document.querySelector('[data-e2e="invite-accept"]')
    expect(accept).toBeDisabled()
    expect(screen.queryByText('Accept invitation')).toBeNull()
  })
})

describe('InviteDetailPage decline', () => {
  it('opens the confirmation, keeps the invitation, then declines', async () => {
    render(<InviteDetailPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    const dialog = screen.getByRole('dialog', { name: 'Decline invitation?' })
    expect(dialog).toHaveTextContent('You won’t be invited to Aurora again.')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep invitation' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(hooks.decline.mutateAsync).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    const confirm = document.querySelector('[data-e2e="confirm-decline-invitation"]')
    fireEvent.click(confirm as Element)

    await waitFor(() => expect(hooks.decline.mutateAsync).toHaveBeenCalledWith('inv-1'))
    await waitFor(() => expect(hooks.navigate).toHaveBeenCalledWith('/home'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps the dialog open and shows the decline error', () => {
    hooks.decline.error = new Error('Could not decline')
    render(<InviteDetailPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    const dialog = screen.getByRole('dialog', { name: 'Decline invitation?' })
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Could not decline')
  })

  it('disables the actions while declining', () => {
    hooks.decline.isPending = true
    render(<InviteDetailPage />)

    expect(screen.getByRole('button', { name: 'Decline' })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Accept invitation/ })).toBeDisabled()
  })
})
