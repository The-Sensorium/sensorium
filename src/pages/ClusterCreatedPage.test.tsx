import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { ClusterCreatedPage } from './ClusterCreatedPage'

type Member = {
  id: string
  display_name: string
  country_code: string | null
  birth_year: number | null
}

const hooks = vi.hoisted(() => ({
  formed: {
    data: null as { id: string; cluster_id: string | null; payload: Record<string, unknown> | null } | null,
    isLoading: false,
  },
  members: { data: undefined as Member[] | undefined, isLoading: false },
  cluster: { data: null as { origin: string } | null },
  from: vi.fn(),
  eq: vi.fn(),
  update: vi.fn(),
  invalidateQueries: vi.fn(),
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
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: hooks.invalidateQueries }) }))
vi.mock('../lib/supabase', () => ({ requireSupabase: () => ({ from: hooks.from }) }))
vi.mock('../features/matching', () => ({
  useLatestClusterFormed: () => hooks.formed,
  useClusterMembers: () => hooks.members,
}))
vi.mock('../features/introductions', () => ({ useCluster: () => hooks.cluster }))

const navigate = hooks.navigate

function member(overrides: Partial<Member> & { id: string }): Member {
  return {
    display_name: `Member ${overrides.id}`,
    country_code: null,
    birth_year: null,
    ...overrides,
  }
}

beforeEach(() => {
  hooks.formed = { data: null, isLoading: false }
  hooks.members = { data: [], isLoading: false }
  hooks.cluster = { data: null }
  hooks.eq.mockReset()
  hooks.eq.mockResolvedValue({ error: null })
  hooks.update.mockReset()
  hooks.update.mockReturnValue({ eq: hooks.eq })
  hooks.from.mockReset()
  hooks.from.mockReturnValue({ update: hooks.update })
  hooks.invalidateQueries.mockReset()
  navigate.mockClear()
})

describe('ClusterCreatedPage states', () => {
  it('shows a loading state while the latest formed cluster loads', () => {
    hooks.formed = { data: null, isLoading: true }
    render(<ClusterCreatedPage />)
    expect(screen.getByText(/Loading/)).toBeVisible()
  })

  it('shows the no-new-cluster state when nothing formed', () => {
    render(<ClusterCreatedPage />)
    expect(screen.getByRole('heading', { name: 'No new cluster' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/home')
  })
})

describe('ClusterCreatedPage formed cluster', () => {
  beforeEach(() => {
    hooks.formed = {
      data: { id: 'n1', cluster_id: 'c1', payload: null },
      isLoading: false,
    }
  })

  it('renders members, marks the notification read and invalidates the banner query', async () => {
    hooks.cluster = { data: { origin: 'queue' } }
    hooks.members = {
      data: [
        member({ id: 'm1', display_name: 'Ana', country_code: 'DE', birth_year: 1992 }),
        member({ id: 'm2', display_name: 'Bo' }),
      ],
      isLoading: false,
    }
    render(<ClusterCreatedPage />)

    expect(await screen.findByRole('heading', { name: 'Your cluster is ready' })).toBeVisible()
    expect(screen.getByText('Eight people matched. Jump in and say hello.')).toBeVisible()
    expect(screen.getByText('Ana')).toBeVisible()
    expect(screen.getByText('Germany')).toBeVisible()
    expect(screen.getByText('1992')).toBeVisible()
    expect(screen.getByText('Bo')).toBeVisible()

    await waitFor(() => expect(hooks.update).toHaveBeenCalledWith({ read_at: expect.any(String) }))
    expect(hooks.eq).toHaveBeenCalledWith('id', 'n1')
    await waitFor(() =>
      expect(hooks.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['cluster-formed'] }),
    )
  })

  it('uses the roster count for a created cluster below eight members', async () => {
    hooks.cluster = { data: { origin: 'created' } }
    hooks.members = {
      data: [member({ id: 'm1' }), member({ id: 'm2' }), member({ id: 'm3' })],
      isLoading: false,
    }
    render(<ClusterCreatedPage />)

    expect(await screen.findByText('3 of you are in. Jump in and say hello.')).toBeVisible()
  })

  it('keeps the eight-person copy for a created cluster at full size', async () => {
    hooks.cluster = { data: { origin: 'created' } }
    hooks.members = {
      data: Array.from({ length: 8 }, (_, i) => member({ id: `m${i}` })),
      isLoading: false,
    }
    render(<ClusterCreatedPage />)

    expect(await screen.findByText('Eight people matched. Jump in and say hello.')).toBeVisible()
  })

  it('shows the neutral line and member loader while the origin is unknown', async () => {
    hooks.cluster = { data: null }
    hooks.members = { data: undefined, isLoading: true }
    render(<ClusterCreatedPage />)

    expect(await screen.findByText('Your cluster is active. Jump in and say hello.')).toBeVisible()
    expect(screen.getByText(/Loading members/)).toBeVisible()
  })

  it('opens the cluster and links to introductions', async () => {
    render(<ClusterCreatedPage />)

    const open = await screen.findByRole('button', { name: /Open your cluster/ })
    fireEvent.click(open)
    expect(navigate).toHaveBeenCalledWith('/cluster/c1')
    expect(screen.getByRole('link', { name: 'Or answer the intro questions first' })).toHaveAttribute(
      'href',
      '/cluster/c1/introductions',
    )
  })
})
