import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { ClustersPage } from './ClustersPage'

type ClusterRow = {
  id: string
  name: string
  matching_mode: string
  origin: string
}

type MyClusterFixture = {
  cluster: ClusterRow
  joinedAt: string
  memberCount: number
}

const hooks = vi.hoisted(() => ({
  clusters: {
    data: [] as MyClusterFixture[],
    isLoading: false,
    isError: false,
  },
  counts: {
    data: [] as { mode: string; cluster_count: number }[],
    isLoading: false,
  },
  status: {
    data: [] as { mode: string; cluster_id: string | null; joined: boolean; waiting: number }[],
  },
  unread: { data: new Map<string, number>() },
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
}))
vi.mock('../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../features/matching', () => ({
  useMyClusters: () => hooks.clusters,
  useMyQueueStatus: () => hooks.status,
}))
vi.mock('../features/discovery', () => ({
  usePublicClusterCounts: () => hooks.counts,
}))
vi.mock('../features/notifications', () => ({
  useUnreadChatCounts: () => hooks.unread,
}))

function cluster(overrides: Partial<ClusterRow> & { id: string }): MyClusterFixture {
  return {
    cluster: {
      name: `Cluster ${overrides.id}`,
      matching_mode: 'open_mix',
      origin: 'queue',
      ...overrides,
    },
    joinedAt: '2026-01-01T00:00:00Z',
    memberCount: 8,
  }
}

beforeEach(() => {
  hooks.clusters = { data: [], isLoading: false, isError: false }
  hooks.counts = { data: [], isLoading: false }
  hooks.status = { data: [] }
  hooks.unread = { data: new Map<string, number>() }
})

describe('ClustersPage header', () => {  it('shows the loading state and create button while clusters load', () => {
    hooks.clusters.isLoading = true
    render(<ClustersPage />)

    expect(screen.getByText(/Loading/)).toBeVisible()
    expect(screen.getByRole('link', { name: /Create a cluster/ })).toHaveAttribute('href', '/clusters/new')
  })

  it('shows the empty state without a create button when there are no clusters', () => {
    render(<ClustersPage />)

    expect(screen.getByText(/No clusters yet/)).toBeVisible()
    expect(screen.queryByRole('link', { name: /Create a cluster/ })).toBeNull()
  })

  it('keeps the create button visible when loading fails', () => {
    hooks.clusters.isError = true
    render(<ClustersPage />)

    expect(screen.getByRole('link', { name: /Create a cluster/ })).toBeVisible()
  })
})

describe('ClustersPage cluster list', () => {
  it('renders active clusters with unread counts', () => {
    hooks.clusters.data = [
      cluster({ id: 'c1', name: 'Aurora' }),
      cluster({ id: 'c2', name: 'Drift' }),
    ]
    hooks.unread.data = new Map([
      ['c1', 2],
      ['c2', 1],
    ])
    render(<ClustersPage />)

    expect(screen.getByRole('link', { name: 'Open Aurora, 2 unread messages' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Open Drift, 1 unread message' })).toBeVisible()
    expect(screen.getAllByText('8 members').length).toBe(2)
  })

  it('splits pending created clusters into their own section', () => {
    hooks.clusters.data = [
      cluster({ id: 'p1', name: 'Pending one', origin: 'created' }),
      cluster({ id: 'a1', name: 'Active one', origin: 'created', matching_mode: 'generation' }),
    ]
    hooks.clusters.data[0]!.memberCount = 2
    hooks.clusters.data[1]!.memberCount = 3
    render(<ClustersPage />)

    const pending = screen.getByLabelText('Pending clusters')
    expect(pending).toHaveTextContent('Pending one')
    expect(screen.getByRole('link', { name: 'Open Active one' })).toBeVisible()
  })
})

describe('ClustersPage matching modes', () => {
  it('renders available mode tiles with counts and queue state', () => {
    hooks.counts.data = [
      { mode: 'open_mix', cluster_count: 1 },
      { mode: 'generation', cluster_count: 4 },
    ]
    hooks.status.data = [
      { mode: 'open_mix', cluster_id: null, joined: true, waiting: 3 },
      { mode: 'generation', cluster_id: 'g1', joined: true, waiting: 8 },
      { mode: 'birth_year', cluster_id: null, joined: false, waiting: 0 },
    ]
    render(<ClustersPage />)

    expect(screen.getByRole('link', { name: /Open Mix/ })).toHaveAttribute('href', '/discovery/open_mix')
    expect(screen.getByText('1 cluster', { exact: false })).toBeVisible()
    expect(screen.getByText('4 clusters', { exact: false })).toBeVisible()
    expect(screen.getByText('3 of 8 in queue')).toBeVisible()
    expect(screen.getByText("You're in a cluster")).toBeVisible()
    expect(screen.getAllByText('No queue yet').length).toBeGreaterThan(0)
    expect(screen.queryByText('Local Radius')).toBeNull()
  })

  it('shows placeholder counts while the public counts load', () => {
    hooks.counts.isLoading = true
    render(<ClustersPage />)

    expect(screen.getAllByText('…').length).toBeGreaterThan(0)
  })
})

describe('ClustersPage error state', () => {
  it('offers a retry instead of the empty state when clusters fail to load', async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    hooks.clusters = {
      data: undefined as unknown as MyClusterFixture[],
      isLoading: false,
      isError: true,
      isFetching: false,
      refetch,
    } as typeof hooks.clusters
    render(<ClustersPage />)

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn’t load your clusters.")
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })
})
