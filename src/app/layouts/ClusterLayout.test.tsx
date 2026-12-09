import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react'
import { ClusterLayout } from './ClusterLayout'

const navigate = vi.hoisted(() => vi.fn())

const hooks = vi.hoisted(() => ({
  params: { clusterId: 'c1' } as { clusterId?: string },
  location: { pathname: '/cluster/c1', key: 'default' },
  cluster: {
    data: null as Record<string, unknown> | null,
    isPending: false,
  },
  membership: {
    data: { cluster_id: 'c1', user_id: 'u1' } as Record<string, unknown> | null,
    isPending: false,
  },
  members: {
    data: [] as { id: string }[],
    isPending: false,
    isError: false,
  },
  appearance: 'default' as 'default' | 'lavender' | 'sage' | 'ocean',
}))

vi.mock('react-router', () => ({
  Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>,
  NavLink: ({
    to,
    children,
    end: _end,
    className,
    onClick,
    ...rest
  }: {
    to: string
    children?: ReactNode
    end?: boolean
    className?: string | ((state: { isActive: boolean }) => string)
    onClick?: (e: ReactMouseEvent) => void
    [key: string]: unknown
  }) => (
    <a
      href={to}
      className={typeof className === 'function' ? className({ isActive: false }) : className}
      onClick={(e) => {
        e.preventDefault()
        onClick?.(e)
      }}
      {...rest}
    >
      {children}
    </a>
  ),
  Outlet: () => <div data-testid="outlet">outlet</div>,
  useParams: () => hooks.params,
  useLocation: () => hooks.location,
  useNavigate: () => navigate,
}))
vi.mock('../../features/introductions', () => ({
  useCluster: () => hooks.cluster,
  useMyMembership: () => hooks.membership,
}))
vi.mock('../../features/matching', () => ({ useClusterMembers: () => hooks.members }))
vi.mock('../../features/realtime', () => ({ useClusterChannel: vi.fn() }))
vi.mock('../../lib/cluster-appearance', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/cluster-appearance')>()
  return { ...actual, useClusterAppearance: () => hooks.appearance }
})
vi.mock('../../components/ClusterRail', () => ({
  ClusterRail: () => <div data-testid="cluster-rail">rail</div>,
}))

function setCluster(overrides: Record<string, unknown> = {}) {
  hooks.cluster.data = {
    id: 'c1',
    name: 'Aurora',
    matching_mode: 'generation',
    mode_label: 'Generation',
    origin: 'queue',
    ...overrides,
  }
}

function member(id: string) {
  return { id }
}

beforeEach(() => {
  navigate.mockClear()
  hooks.params = { clusterId: 'c1' }
  hooks.location = { pathname: '/cluster/c1', key: 'default' }
  setCluster()
  hooks.cluster.isPending = false
  hooks.membership.data = { cluster_id: 'c1', user_id: 'u1' }
  hooks.membership.isPending = false
  hooks.members.data = [member('m1'), member('m2')]
  hooks.members.isPending = false
  hooks.members.isError = false
  hooks.appearance = 'default'
})

describe('ClusterLayout availability', () => {
  it('renders the outlet with skeleton chrome while access is pending', () => {
    hooks.cluster.data = null
    hooks.cluster.isPending = true
    hooks.membership.isPending = true
    hooks.members.data = []
    render(<ClusterLayout />)

    expect(screen.getByTestId('outlet')).toBeVisible()
    expect(screen.queryByRole('heading', { name: 'Aurora' })).toBeNull()
    expect(screen.queryByText('This cluster isn’t available to you.')).toBeNull()
  })

  it('shows the unavailable state with a way back home', () => {
    hooks.cluster.data = null
    hooks.membership.data = null
    render(<ClusterLayout />)

    expect(screen.getByText('This cluster isn’t available to you.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }))
    expect(navigate).toHaveBeenCalledWith('/home')
  })
})

describe('ClusterLayout chrome', () => {
  it('shows the cluster name, mode and member count in the room', () => {
    render(<ClusterLayout />)

    expect(screen.getByRole('heading', { name: 'Aurora' })).toBeVisible()
    expect(screen.getByText('Generation')).toBeVisible()
    expect(screen.getByText('2 members')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Back to Home' })).toBeVisible()
    expect(screen.getByTestId('cluster-rail')).toBeVisible()
  })

  it('uses the singular member count', () => {
    hooks.members.data = [member('m1')]
    render(<ClusterLayout />)
    expect(screen.getByText('1 member')).toBeVisible()
  })

  it('labels user-created clusters in the header', () => {
    setCluster({ origin: 'created' })
    render(<ClusterLayout />)
    expect(screen.getByText('Created cluster')).toBeVisible()
    expect(screen.queryByText('Generation')).toBeNull()
  })

  it('renders every section tab with the correct link', () => {
    render(<ClusterLayout />)

    const nav = screen.getByRole('navigation', { name: 'Room sections' })
    expect(within(nav).getByRole('link', { name: 'Room' })).toHaveAttribute('href', '/cluster/c1')
    expect(within(nav).getByRole('link', { name: 'Members' })).toHaveAttribute(
      'href',
      '/cluster/c1/members',
    )
    expect(within(nav).getByRole('link', { name: 'Governance' })).toHaveAttribute(
      'href',
      '/cluster/c1/votes',
    )
  })

  it('applies a stored cluster appearance', () => {
    hooks.appearance = 'sage'
    const { container } = render(<ClusterLayout />)
    expect(container.querySelector('[data-cluster-appearance="sage"]')).not.toBeNull()
  })

  it('hides the rail on the settings tab', () => {
    hooks.location = { pathname: '/cluster/c1/settings', key: 'abc' }
    render(<ClusterLayout />)
    expect(screen.getByTestId('outlet')).toBeVisible()
    expect(screen.queryByTestId('cluster-rail')).toBeNull()
  })
})

describe('ClusterLayout back navigation', () => {
  it('exits to home from the room', () => {
    render(<ClusterLayout />)
    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }))
    expect(navigate).toHaveBeenCalledWith('/home')
  })

  it('treats a trailing slash as the room', () => {
    hooks.location = { pathname: '/cluster/c1/', key: 'default' }
    render(<ClusterLayout />)
    fireEvent.click(screen.getByRole('button', { name: 'Back to Home' }))
    expect(navigate).toHaveBeenCalledWith('/home')
  })

  it('falls back to clusters for a direct load on a subpage', () => {
    hooks.location = { pathname: '/cluster/c1/members', key: 'default' }
    render(<ClusterLayout />)
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }))
    expect(navigate).toHaveBeenCalledWith('/clusters', { replace: true })
  })

  it('uses history back when the subpage was navigated to', () => {
    hooks.location = { pathname: '/cluster/c1/members', key: 'abc' }
    render(<ClusterLayout />)
    fireEvent.click(screen.getByRole('button', { name: 'Go back' }))
    expect(navigate).toHaveBeenCalledWith(-1)
  })
})

describe('ClusterLayout mobile sections menu', () => {
  it('opens the section menu and closes it after choosing a section', () => {
    render(<ClusterLayout />)

    const trigger = screen.getByRole('button', { name: 'Cluster sections' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(trigger)

    const menu = screen.getByRole('menu', { name: 'Cluster sections' })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(within(menu).getByRole('menuitem', { name: 'Appearance' })).toHaveAttribute(
      'href',
      '/cluster/c1/appearance',
    )

    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Members' }))
    expect(screen.queryByRole('menu', { name: 'Cluster sections' })).toBeNull()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('closes the menu on Escape', () => {
    render(<ClusterLayout />)
    fireEvent.click(screen.getByRole('button', { name: 'Cluster sections' }))
    expect(screen.getByRole('menu', { name: 'Cluster sections' })).toBeVisible()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu', { name: 'Cluster sections' })).toBeNull()
  })

  it('closes the menu on an outside click', () => {
    render(<ClusterLayout />)
    fireEvent.click(screen.getByRole('button', { name: 'Cluster sections' }))

    fireEvent.click(document.body)
    expect(screen.queryByRole('menu', { name: 'Cluster sections' })).toBeNull()
  })
})

describe('ClusterLayout created cluster lock', () => {
  it('locks the room until three members join', () => {
    setCluster({ origin: 'created' })
    hooks.members.data = [member('m1')]
    render(<ClusterLayout />)

    expect(screen.getByText('Waiting for members')).toBeVisible()
    expect(
      screen.getByText(
        'This cluster activates once 2 more members join. Chat, signals, votes, and calls unlock then.',
      ),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'View members' })).toHaveAttribute(
      'href',
      '/cluster/c1/members',
    )
    expect(screen.queryByTestId('outlet')).toBeNull()
  })

  it('uses singular copy when one more member is needed', () => {
    setCluster({ origin: 'created' })
    hooks.members.data = [member('m1'), member('m2')]
    render(<ClusterLayout />)
    expect(
      screen.getByText(
        'This cluster activates once 1 more member joins. Chat, signals, votes, and calls unlock then.',
      ),
    ).toBeVisible()
  })

  it('shows neutral copy while the created cluster roster loads', () => {
    setCluster({ origin: 'created' })
    hooks.members.data = []
    hooks.members.isPending = true
    render(<ClusterLayout />)
    expect(
      screen.getByText(
        'This cluster activates once 3 members have joined. Chat, signals, votes, and calls unlock then.',
      ),
    ).toBeVisible()
  })

  it('opens the members tab while the cluster is still pending', () => {
    setCluster({ origin: 'created' })
    hooks.members.data = [member('m1')]
    hooks.location = { pathname: '/cluster/c1/members', key: 'abc' }
    render(<ClusterLayout />)
    expect(screen.getByTestId('outlet')).toBeVisible()
    expect(screen.queryByText('Waiting for members')).toBeNull()
  })

  it('fails open to the tabs when the roster errors', () => {
    setCluster({ origin: 'created' })
    hooks.members.data = []
    hooks.members.isError = true
    render(<ClusterLayout />)

    expect(screen.getByTestId('outlet')).toBeVisible()
    expect(screen.queryByText('Waiting for members')).toBeNull()
  })
})
