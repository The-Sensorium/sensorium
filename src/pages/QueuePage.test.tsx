import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { QueuePage } from './QueuePage'

const route = vi.hoisted(() => ({ queueId: 'open_mix' }))
const location = vi.hoisted(() => ({ key: 'default' }))
const navigate = vi.hoisted(() => vi.fn())

const hooks = vi.hoisted(() => ({
  queues: { data: [] as { mode: string; queue_key: string; waiting: number }[], isLoading: false },
  status: { data: [] as { mode: string; label?: string }[] },
  leave: { mutateAsync: vi.fn(), isPending: false },
}))

vi.mock('react-router', () => ({
  Link: ({ to, children }: { to: string; children?: ReactNode }) => <a href={to}>{children}</a>,
  useNavigate: () => navigate,
  useParams: () => ({ queueId: route.queueId }),
  useLocation: () => location,
}))
vi.mock('../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../features/matching', () => ({
  useMyQueueKeys: () => hooks.queues,
  useMyQueueStatus: () => hooks.status,
  useLeaveQueue: () => hooks.leave,
  useQueueCount: () => ({ count: 3, isLoading: false }),
}))

beforeEach(() => {
  route.queueId = 'open_mix'
  location.key = 'default'
  hooks.queues = {
    data: [{ mode: 'open_mix', queue_key: 'mix-1', waiting: 4 }],
    isLoading: false,
  }
  hooks.status = { data: [] }
  hooks.leave = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }
  navigate.mockClear()
})

describe('QueuePage states', () => {
  it('shows a not-found state when the route mode is unknown', () => {
    route.queueId = 'birth_month'
    render(<QueuePage />)
    expect(screen.getByRole('heading', { name: 'Queue not found' })).toBeVisible()
    expect(screen.queryByText(/Open Mix/)).toBeNull()
  })

  it('shows a loading state while queue keys load', () => {
    hooks.queues = { data: [], isLoading: true }
    render(<QueuePage />)
    expect(screen.getByText(/Loading/)).toBeVisible()
  })

  it('shows the not-in-queue state with a link to clusters', () => {
    hooks.queues = { data: [], isLoading: false }
    render(<QueuePage />)
    expect(screen.getByRole('heading', { name: 'You’re not in this queue' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Go to Clusters' })).toHaveAttribute('href', '/clusters')
  })
})

describe('QueuePage populated', () => {
  it('renders the open pool, live count and next steps', () => {
    render(<QueuePage />)

    expect(screen.getByRole('heading', { name: 'Open pool' })).toBeVisible()
    expect(screen.getByText('Open Mix')).toBeVisible()
    expect(screen.getByText('3 waiting')).toBeVisible()
    expect(screen.getByText('A cluster forms when 8 people fit each other’s age preferences.')).toBeVisible()
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.getByRole('region', { name: 'What happens next' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Explore other modes' })).toHaveAttribute('href', '/clusters')
  })

  it('uses the saved status label as the key for local mode', () => {
    route.queueId = 'local'
    hooks.queues = { data: [{ mode: 'local', queue_key: '42', waiting: 2 }], isLoading: false }
    hooks.status = { data: [{ mode: 'local', label: 'Berlin' }] }
    render(<QueuePage />)

    expect(screen.getByRole('heading', { name: 'Berlin' })).toBeVisible()
    expect(screen.queryByRole('heading', { name: '42' })).toBeNull()
  })

  it('shows the raw queue key for other modes', () => {
    route.queueId = 'exact_birthdate'
    hooks.queues = { data: [{ mode: 'exact_birthdate', queue_key: '1990-01-01', waiting: 1 }], isLoading: false }
    render(<QueuePage />)

    expect(screen.getByRole('heading', { name: '1990-01-01' })).toBeVisible()
  })
})

describe('QueuePage leave flow', () => {
  it('confirms, cancels and then leaves the queue', async () => {
    render(<QueuePage />)

    fireEvent.click(screen.getByRole('button', { name: 'Leave queue' }))
    expect(screen.getByRole('button', { name: 'Confirm leave' })).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('button', { name: 'Confirm leave' })).toBeNull()
    expect(hooks.leave.mutateAsync).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Leave queue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm leave' }))

    await waitFor(() => expect(hooks.leave.mutateAsync).toHaveBeenCalledWith('open_mix'))
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('/home'))
  })

  it('surfaces a leave failure and stays on the page', async () => {
    hooks.leave = {
      mutateAsync: vi.fn().mockRejectedValue(new Error('Queue is locked')),
      isPending: false,
    }
    render(<QueuePage />)

    fireEvent.click(screen.getByRole('button', { name: 'Leave queue' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm leave' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Queue is locked')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('disables the confirming controls while leaving', () => {
    hooks.leave.isPending = true
    render(<QueuePage />)

    fireEvent.click(screen.getByRole('button', { name: 'Leave queue' }))
    expect(screen.getByRole('button', { name: 'Confirm leave' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })
})

describe('QueuePage back navigation', () => {
  it('uses the mode discovery fallback when there is no history', () => {
    location.key = 'default'
    render(<QueuePage />)
    fireEvent.click(screen.getByRole('button', { name: /Back/ }))
    expect(navigate).toHaveBeenCalledWith('/discovery/open_mix', { replace: true })
  })

  it('goes back in history when a previous entry exists', () => {
    location.key = 'abc123'
    render(<QueuePage />)
    fireEvent.click(screen.getByRole('button', { name: /Back/ }))
    expect(navigate).toHaveBeenCalledWith(-1)
  })
})
