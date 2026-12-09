import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { WaitingForOthersPage } from './WaitingForOthersPage'

const hooks = vi.hoisted(() => ({
  cluster: { data: null as { id: string } | null, isLoading: false },
  membership: { data: null as { cluster_id: string } | null, isLoading: false },
}))

vi.mock('react-router', () => ({
  useParams: () => ({ clusterId: 'c1' }),
  Navigate: ({ to, replace }: { to: string; replace?: boolean }) => (
    <div data-testid="navigated" data-replace={String(replace)}>
      {to}
    </div>
  ),
}))
vi.mock('../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../features/introductions', () => ({
  useCluster: () => hooks.cluster,
  useMyMembership: () => hooks.membership,
}))

beforeEach(() => {
  hooks.cluster = { data: { id: 'c1' }, isLoading: false }
  hooks.membership = { data: null, isLoading: false }
})

describe('WaitingForOthersPage', () => {
  it('shows a loading state while the cluster or membership loads', () => {
    hooks.cluster.isLoading = true
    const { rerender } = render(<WaitingForOthersPage />)
    expect(screen.getByText(/Loading/)).toBeVisible()
    expect(screen.queryByTestId('navigated')).toBeNull()

    hooks.cluster.isLoading = false
    hooks.membership.isLoading = true
    rerender(<WaitingForOthersPage />)
    expect(screen.getByText(/Loading/)).toBeVisible()
  })

  it('shows the unavailable state when the cluster cannot be read', () => {
    hooks.cluster = { data: null, isLoading: false }
    render(<WaitingForOthersPage />)

    expect(screen.getByText('This cluster isn’t available to you.')).toBeVisible()
    expect(screen.queryByTestId('navigated')).toBeNull()
  })

  it('redirects members into the cluster room', () => {
    render(<WaitingForOthersPage />)

    const navigated = screen.getByTestId('navigated')
    expect(navigated).toHaveTextContent('/cluster/c1')
    expect(navigated).toHaveAttribute('data-replace', 'true')
  })
})
