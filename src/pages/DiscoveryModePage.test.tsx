import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DiscoveryModePage } from './DiscoveryModePage'
import { useClustersByMode } from '../features/discovery'
import { useMyClusters } from '../features/matching'
import { useDocumentTitle } from '../lib/use-document-title'

interface Tile {
  id: string
  name: string
}

const h = vi.hoisted(() => ({
  params: {} as { modeId?: string },
  clusters: { data: [] as Tile[], isLoading: false, isError: false },
  mine: { data: [] as { cluster: { id: string } }[], isLoading: false, isError: false },
}))

vi.mock('react-router', () => ({
  Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>,
  useParams: () => h.params,
}))
vi.mock('../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../features/discovery', () => ({
  useClustersByMode: vi.fn(),
}))
vi.mock('../features/matching', () => ({
  useMyClusters: vi.fn(),
}))
vi.mock('./discovery/ModePanel', () => ({
  ModePanel: ({ mode }: { mode: string }) => <div data-testid="mode-panel">{mode}</div>,
}))
vi.mock('../components/PublicClusterCard', () => ({
  PublicClusterCard: ({ cluster, isMember }: { cluster: Tile; isMember: boolean }) => (
    <div data-testid="cluster-card">
      {cluster.name}
      {isMember ? ' (member)' : ''}
    </div>
  ),
}))

const useClustersByModeMock = vi.mocked(useClustersByMode)
const useMyClustersMock = vi.mocked(useMyClusters)
const useDocumentTitleMock = vi.mocked(useDocumentTitle)

beforeEach(() => {
  h.params = {}
  h.clusters = { data: [], isLoading: false, isError: false }
  h.mine = { data: [], isLoading: false, isError: false }
  useClustersByModeMock.mockReset()
  useClustersByModeMock.mockImplementation(() => h.clusters as never)
  useMyClustersMock.mockReset()
  useMyClustersMock.mockImplementation(() => h.mine as never)
  useDocumentTitleMock.mockClear()
})

describe('DiscoveryModePage invalid modes', () => {
  it('shows the missing-mode message for an unknown mode', () => {
    h.params = { modeId: 'not_a_mode' }
    render(<DiscoveryModePage />)

    expect(screen.getByText(/doesn’t exist/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to clusters/ })).toHaveAttribute('href', '/clusters')
    expect(screen.queryByTestId('mode-panel')).toBeNull()
    expect(useClustersByModeMock).toHaveBeenCalledWith(null)
    expect(useDocumentTitleMock).toHaveBeenCalledWith('Clusters')
  })

  it('treats a hidden mode as unavailable', () => {
    h.params = { modeId: 'local' }
    render(<DiscoveryModePage />)

    expect(screen.getByText(/doesn’t exist/)).toBeInTheDocument()
    expect(useClustersByModeMock).toHaveBeenCalledWith(null)
  })

  it('treats a missing route param as an unknown mode', () => {
    render(<DiscoveryModePage />)
    expect(screen.getByText(/doesn’t exist/)).toBeInTheDocument()
  })
})

describe('DiscoveryModePage valid modes', () => {
  it('renders the mode header, panel, and title', () => {
    h.params = { modeId: 'exact_birthdate' }
    render(<DiscoveryModePage />)

    expect(screen.getByRole('heading', { name: 'Exact Birthdate', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Born on the same day, month, and year')).toBeInTheDocument()
    expect(screen.getByTestId('mode-panel')).toHaveTextContent('exact_birthdate')
    expect(screen.getByRole('link', { name: 'Clusters' })).toHaveAttribute('href', '/clusters')
    expect(useClustersByModeMock).toHaveBeenCalledWith('exact_birthdate')
    expect(useDocumentTitleMock).toHaveBeenCalledWith('Exact Birthdate · Clusters')
  })

  it('shows a loading state while cluster results are pending', () => {
    h.params = { modeId: 'generation' }
    h.clusters = { data: [], isLoading: true, isError: false }
    render(<DiscoveryModePage />)

    expect(screen.getByText(/Loading/)).toBeInTheDocument()
    expect(screen.queryByText('No clusters in this mode yet.')).toBeNull()
  })

  it('shows an empty state when the mode has no clusters', () => {
    h.params = { modeId: 'generation' }
    render(<DiscoveryModePage />)

    expect(screen.getByText('No clusters in this mode yet.')).toBeInTheDocument()
  })

  it('renders cluster cards and flags the ones the viewer belongs to', () => {
    h.params = { modeId: 'generation' }
    h.clusters = {
      data: [
        { id: 'c1', name: 'First Cluster' },
        { id: 'c2', name: 'Second Cluster' },
      ],
      isLoading: false,
      isError: false,
    }
    h.mine = { data: [{ cluster: { id: 'c2' } }], isLoading: false, isError: false }
    render(<DiscoveryModePage />)

    expect(screen.getAllByTestId('cluster-card')).toHaveLength(2)
    expect(screen.getByText('First Cluster')).toBeInTheDocument()
    expect(screen.getByText('Second Cluster (member)')).toBeInTheDocument()
  })

  it('tolerates a missing cluster result set', () => {
    h.params = { modeId: 'generation' }
    h.clusters = { data: undefined as never, isLoading: false, isError: false }
    render(<DiscoveryModePage />)

    expect(screen.getByText('No clusters in this mode yet.')).toBeInTheDocument()
  })
})
