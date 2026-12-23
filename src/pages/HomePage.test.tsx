import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { HomePage } from './HomePage'
import type { MyCluster, MatchingStatus } from '../features/matching'
import type { PendingInvitation } from '../features/votes'

const navigate = vi.hoisted(() => vi.fn())

const hooks = vi.hoisted(() => ({
  profile: { data: { display_name: 'Diya Sharma' } as { display_name: string | null } | undefined },
  clusters: {
    data: [] as MyCluster[],
    isPending: false,
    isError: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
  members: { data: [] as { id: string }[] | undefined },
  formed: {
    data: null as { id: string; cluster_id: string | null; payload: Record<string, unknown> | null } | null,
    isPending: false,
    isError: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
  queueStatus: { data: [] as MatchingStatus[], isPending: false, isError: false },
  formedCluster: { data: null as { origin: string } | null },
  invitations: {
    data: [] as PendingInvitation[],
    isPending: false,
    isError: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
  accept: { mutateAsync: vi.fn(), isPending: false, error: null as unknown },
  decline: { mutateAsync: vi.fn(), isPending: false, error: null as unknown },
  unread: { data: new Map<string, number>() },
}))

vi.mock('react-router', () => ({
  Link: ({ to, children, ...rest }: { to: string; children?: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => navigate,
}))
vi.mock('../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../lib/use-profile', () => ({ useProfile: () => hooks.profile }))
vi.mock('../app/auth-context', () => ({ useAuth: () => ({ state: 'signedIn', userId: 'u1' }) }))
vi.mock('../features/matching', () => ({
  useMyClusters: () => hooks.clusters,
  useClusterMembers: () => hooks.members,
  useLatestClusterFormed: () => hooks.formed,
  useMyQueueStatus: () => hooks.queueStatus,
}))
vi.mock('../features/introductions', () => ({ useCluster: () => hooks.formedCluster }))
vi.mock('../features/votes', () => ({
  useMyPendingInvitations: () => hooks.invitations,
  useAcceptInvitation: () => hooks.accept,
  useDeclineInvitation: () => hooks.decline,
}))
vi.mock('../features/notifications', () => ({ useUnreadChatCounts: () => hooks.unread }))

function cluster(id: string, name: string): MyCluster {
  return {
    cluster: {
      id,
      name,
      matching_mode: 'generation',
      mode_label: 'Generation',
      status: 'active',
      origin: 'queue',
      created_by: 'u9',
      introductions_deadline: '2026-01-08T00:00:00Z',
      introductions_completed_at: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
      queue_key: 'gen',
    } as MyCluster['cluster'],
    joinedAt: '2026-01-01T00:00:00Z',
    memberCount: 8,
  }
}

function invitation(overrides: Partial<PendingInvitation> = {}): PendingInvitation {
  return {
    id: 'i1',
    cluster_id: 'c1',
    cluster_name: 'Aurora',
    mode_label: 'Open Mix',
    origin: 'queue',
    inviter_id: 'u9',
    inviter_name: 'Sam',
    created_at: '2026-01-01T00:00:00Z',
    expires_at: '2026-01-08T00:00:00Z',
    ...overrides,
  } as PendingInvitation
}

function queueRow(overrides: Partial<MatchingStatus> = {}): MatchingStatus {
  return {
    mode: 'open_mix',
    queue_key: 'open',
    label: 'Open Mix',
    joined: true,
    cluster_id: null as unknown as string,
    waiting: 5,
    ...overrides,
  } as MatchingStatus
}

beforeEach(() => {
  navigate.mockClear()
  hooks.profile.data = { display_name: 'Diya Sharma' }
  hooks.clusters.data = []
  hooks.clusters.isPending = false
  hooks.clusters.isError = false
  hooks.clusters.error = null
  hooks.clusters.refetch.mockClear()
  hooks.members.data = []
  hooks.formed.data = null
  hooks.formed.isPending = false
  hooks.formed.isError = false
  hooks.formed.error = null
  hooks.formed.refetch.mockClear()
  hooks.queueStatus.data = []
  hooks.queueStatus.isPending = false
  hooks.queueStatus.isError = false
  hooks.formedCluster.data = null
  hooks.invitations.data = []
  hooks.invitations.isPending = false
  hooks.invitations.isError = false
  hooks.invitations.error = null
  hooks.invitations.refetch.mockClear()
  hooks.accept.mutateAsync.mockReset()
  hooks.accept.mutateAsync.mockResolvedValue(undefined)
  hooks.accept.isPending = false
  hooks.accept.error = null
  hooks.decline.mutateAsync.mockReset()
  hooks.decline.mutateAsync.mockResolvedValue(undefined)
  hooks.decline.isPending = false
  hooks.decline.error = null
  hooks.unread.data = new Map<string, number>()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('HomePage greeting', () => {
  it('greets the signed-in member by first name', () => {
    render(<HomePage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Welcome, Diya' })).toBeVisible()
  })

  it('falls back to Home without a profile name', () => {
    hooks.profile.data = undefined
    render(<HomePage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible()
  })

  it('uses the morning daypart before noon', () => {
    const hours = vi.spyOn(Date.prototype, 'getHours').mockReturnValue(8)
    render(<HomePage />)
    expect(screen.getByText('Good morning')).toBeVisible()
    hours.mockRestore()
  })

  it('uses the afternoon daypart in the afternoon', () => {
    const hours = vi.spyOn(Date.prototype, 'getHours').mockReturnValue(13)
    render(<HomePage />)
    expect(screen.getByText('Good afternoon')).toBeVisible()
    hours.mockRestore()
  })

  it('keeps Good evening overnight', () => {
    const hours = vi.spyOn(Date.prototype, 'getHours').mockReturnValue(23)
    render(<HomePage />)
    expect(screen.getByText('Good evening')).toBeVisible()
    hours.mockRestore()
  })
})

describe('HomePage home states', () => {
  it('shows skeletons instead of get-started while lists are loading', () => {
    hooks.clusters.isPending = true
    hooks.invitations.isPending = true
    hooks.formed.isPending = true
    render(<HomePage />)

    expect(screen.queryByText('Welcome to Sensorium')).toBeNull()
    expect(screen.queryByText('Your clusters')).toBeNull()
  })

  it('shows get-started steps for a fresh account and hides hidden modes', () => {
    render(<HomePage />)

    expect(screen.getByRole('heading', { name: 'Welcome to Sensorium' })).toBeVisible()
    expect(screen.getByText('Set up your profile')).toBeVisible()
    expect(screen.getByText('Join a queue')).toBeVisible()
    expect(screen.queryByText('Set your local area')).toBeNull()
    expect(screen.getByRole('link', { name: /Set up your profile/ })).toHaveAttribute(
      'href',
      '/settings/profile',
    )
  })

  it('lists the member clusters with unread counts', () => {
    hooks.clusters.data = [cluster('c1', 'Aurora')]
    hooks.unread.data = new Map([['c1', 3]])
    render(<HomePage />)

    expect(screen.getByRole('heading', { name: 'Your clusters' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Open Aurora, 3 unread messages' })).toHaveAttribute(
      'href',
      '/cluster/c1',
    )
    expect(screen.getByRole('link', { name: /View all clusters/ })).toHaveAttribute(
      'href',
      '/clusters',
    )
    expect(screen.queryByText('Welcome to Sensorium')).toBeNull()
  })

  it('shows a retryable banner when the lists fail instead of get-started', () => {
    hooks.clusters.isError = true
    hooks.clusters.error = new Error('down')
    render(<HomePage />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Couldn’t load your clusters. Please try again.',
    )
    expect(screen.queryByText('Welcome to Sensorium')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(hooks.clusters.refetch).toHaveBeenCalledTimes(1)
    expect(hooks.invitations.refetch).toHaveBeenCalledTimes(1)
    expect(hooks.formed.refetch).toHaveBeenCalledTimes(1)
  })

  it('reports invitation failures on the list banner', () => {
    hooks.invitations.isError = true
    render(<HomePage />)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Couldn’t load your invitations. Please try again.',
    )
    expect(screen.queryByText('Welcome to Sensorium')).toBeNull()
  })

  it('does not mistake a formed-notification failure for a fresh account', () => {
    hooks.formed.isError = true
    render(<HomePage />)
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Couldn’t load your latest updates. Please try again.',
    )
    expect(screen.queryByText('Welcome to Sensorium')).toBeNull()
  })
})

describe('HomePage invitations', () => {
  it('shows a created-cluster invitation with the creator and details link', () => {
    hooks.invitations.data = [invitation({ origin: 'created', inviter_name: 'Sam' })]
    render(<HomePage />)

    expect(screen.getByText('You’re invited to join a cluster')).toBeVisible()
    expect(screen.getByText('Aurora')).toBeVisible()
    expect(screen.getByText('Created by Sam')).toBeVisible()
    expect(screen.getByRole('link', { name: 'View invitation details' })).toHaveAttribute(
      'href',
      '/invites/i1',
    )
    expect(screen.queryByText('Welcome to Sensorium')).toBeNull()
  })

  it('shows a queue invitation as name and mode without the details link', () => {
    hooks.invitations.data = [invitation()]
    render(<HomePage />)

    expect(screen.getByText('Aurora · Open Mix')).toBeVisible()
    expect(screen.queryByText('Created by Sam')).toBeNull()
    expect(screen.queryByRole('link', { name: 'View invitation details' })).toBeNull()
  })

  it('accepts an invitation', () => {
    hooks.invitations.data = [invitation()]
    render(<HomePage />)

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }))
    expect(hooks.accept.mutateAsync).toHaveBeenCalledWith('i1')
  })

  it('disables invite actions while a response is pending', () => {
    hooks.invitations.data = [invitation()]
    hooks.accept.isPending = true
    render(<HomePage />)

    expect(screen.getByRole('button', { name: 'Decline' })).toBeDisabled()
  })

  it('confirms before declining and closes the dialog on success', async () => {
    hooks.invitations.data = [invitation()]
    render(<HomePage />)

    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    const dialog = screen.getByRole('dialog', { name: 'Decline invitation?' })
    expect(dialog).toHaveTextContent(
      'You won’t be invited to Aurora again. You can still be invited to other clusters.',
    )

    fireEvent.click(within(dialog).getByRole('button', { name: 'Decline' }))
    expect(hooks.decline.mutateAsync).toHaveBeenCalledWith('i1')
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Decline invitation?' })).toBeNull()
    })
  })

  it('keeps the dialog open on a decline error and surfaces the message', async () => {
    hooks.invitations.data = [invitation()]
    hooks.decline.error = new Error('Could not decline')
    hooks.decline.mutateAsync.mockRejectedValue(new Error('nope'))
    render(<HomePage />)

    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    const dialog = screen.getByRole('dialog', { name: 'Decline invitation?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Decline' }))

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent('Could not decline')
    })
    expect(screen.getByRole('dialog', { name: 'Decline invitation?' })).toBeVisible()
  })

  it('closes the confirm dialog without declining', () => {
    hooks.invitations.data = [invitation()]
    render(<HomePage />)

    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    fireEvent.click(screen.getByRole('button', { name: 'Keep invitation' }))

    expect(hooks.decline.mutateAsync).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog', { name: 'Decline invitation?' })).toBeNull()
  })

  it('surfaces invite action errors on the invitation card', () => {
    hooks.invitations.data = [invitation()]
    hooks.accept.error = new Error('Invitation expired')
    render(<HomePage />)

    const card = document.querySelector('[data-e2e="invite-card"]') as HTMLElement
    expect(within(card).getByRole('alert')).toHaveTextContent('Invitation expired')
  })
})

describe('HomePage formed cluster banner', () => {
  function formed(overrides: {
    clusterId?: string | null
    origin?: string
    memberCount?: number | null
  } = {}) {
    hooks.formed.data = {
      id: 'n1',
      cluster_id: overrides.clusterId === undefined ? 'c1' : overrides.clusterId,
      payload: {},
    }
    if (overrides.origin) hooks.formedCluster.data = { origin: overrides.origin }
    if (overrides.memberCount !== undefined && overrides.memberCount !== null) {
      hooks.members.data = Array.from({ length: overrides.memberCount }, (_, i) => ({ id: `m${i}` }))
    }
  }

  it('opens the cluster-created screen from the ready banner', () => {
    formed({ origin: 'queue' })
    render(<HomePage />)

    expect(screen.getByText('Your cluster is ready')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /Your cluster is ready/ }))
    expect(navigate).toHaveBeenCalledWith('/cluster-created')
  })

  it('uses the eight-of-you copy for a queue cluster', () => {
    formed({ origin: 'queue', memberCount: 5 })
    render(<HomePage />)
    expect(screen.getByText('Eight of you were matched. Jump in and say hello.')).toBeVisible()
  })

  it('counts a user-created cluster roster below eight', () => {
    formed({ origin: 'created', memberCount: 5 })
    render(<HomePage />)
    expect(screen.getByText('5 of you are in. Jump in and say hello.')).toBeVisible()
  })

  it('uses eight-of-you copy when a created cluster is full', () => {
    formed({ origin: 'created', memberCount: 8 })
    render(<HomePage />)
    expect(screen.getByText('Eight of you were matched. Jump in and say hello.')).toBeVisible()
  })

  it('shows neutral copy while the created cluster roster is unknown', () => {
    formed({ origin: 'created' })
    hooks.members.data = undefined
    render(<HomePage />)
    expect(screen.getByText('Your cluster is active. Jump in and say hello.')).toBeVisible()
  })
})

describe('HomePage queues', () => {
  it('lists only waiting, available queues', () => {
    hooks.queueStatus.data = [
      queueRow({ waiting: 11 }),
      queueRow({ mode: 'local', waiting: 3 }),
      queueRow({ mode: 'birth_year', cluster_id: 'c1' }),
      queueRow({ mode: 'generation', waiting: 11 }),
    ]
    render(<HomePage />)

    expect(screen.getByRole('heading', { name: 'In queue' })).toBeVisible()
    expect(screen.getByText('Open Mix')).toBeVisible()
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '8',
    )
    expect(screen.getByText('8 of 8 in queue')).toBeVisible()
    expect(screen.getByText('11 waiting')).toBeVisible()
    expect(screen.getByRole('link', { name: /Open Mix/ })).toHaveAttribute(
      'href',
      '/discovery/open_mix',
    )
    expect(screen.queryByText('Local Radius')).toBeNull()
    expect(screen.queryByText('Birth Year')).toBeNull()
  })

  it('hides the queue list while queue status is loading', () => {
    hooks.queueStatus.data = [queueRow()]
    hooks.queueStatus.isPending = true
    render(<HomePage />)
    expect(screen.queryByRole('heading', { name: 'In queue' })).toBeNull()
  })
})
