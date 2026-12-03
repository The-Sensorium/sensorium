import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ClusterCard } from './ClusterCard'
import type { MyCluster } from '../features/matching'

vi.mock('../app/auth-context', () => ({ useAuth: () => ({ state: 'signedIn', userId: 'u1' }) }))

function makeCluster(overrides: Partial<MyCluster['cluster']> = {}): MyCluster {
  return {
    cluster: {
      id: 'c1',
      name: 'My Cluster',
      matching_mode: 'generation',
      status: 'active',
      introductions_completed_at: '2026-01-01T00:00:00Z',
      created_at: '2026-01-01T00:00:00Z',
      ...overrides,
    } as MyCluster['cluster'],
    joinedAt: '2026-01-01T00:00:00Z',
    memberCount: 8,
  }
}

function renderCard(item: MyCluster, unreadCount?: number) {
  return render(
    <MemoryRouter>
      <ClusterCard item={item} unreadCount={unreadCount} />
    </MemoryRouter>,
  )
}

describe('ClusterCard', () => {
  beforeEach(() => window.localStorage.clear())

  it('renders the cluster name, mode, and member count without status lines', () => {
    renderCard(makeCluster())
    expect(screen.getByText('My Cluster')).toBeInTheDocument()
    expect(screen.getByText('Generation')).toBeInTheDocument()
    expect(screen.getByText('8 members')).toBeInTheDocument()
    expect(screen.queryByText('Active')).not.toBeInTheDocument()
    expect(screen.queryByText('Complete your introductions')).not.toBeInTheDocument()
  })

  it('opens the cluster chat', () => {
    renderCard(makeCluster())
    expect(screen.getByRole('link', { name: 'Open My Cluster' })).toHaveAttribute('href', '/cluster/c1')
  })

  it('labels created clusters', () => {
    renderCard(makeCluster({ origin: 'created' } as Partial<MyCluster['cluster']>))
    expect(screen.getByText('Created cluster')).toBeInTheDocument()
  })

  it('hides the unread badge at zero', () => {
    const { container } = renderCard(makeCluster(), 0)
    expect(container.querySelector('[data-e2e="cluster-unread-badge-c1"]')).toBeNull()
  })

  it('shows the unread count in the badge and the link name', () => {
    renderCard(makeCluster(), 3)
    expect(screen.getByRole('link', { name: 'Open My Cluster, 3 unread messages' })).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('caps the badge at 9+', () => {
    renderCard(makeCluster(), 42)
    expect(screen.getByText('9+')).toBeInTheDocument()
  })

  it('carries the cluster theme when one is chosen', () => {
    window.localStorage.setItem('sensorium:cluster-appearance:u1:c1', 'sage')
    renderCard(makeCluster())
    expect(screen.getByRole('link')).toHaveAttribute('data-cluster-appearance', 'sage')
  })
})
