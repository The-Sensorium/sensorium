import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { CreateClusterPage } from './CreateClusterPage'
import type { EligibleComember } from '../features/created-clusters'

const navigate = vi.hoisted(() => vi.fn())

const hooks = vi.hoisted(() => ({
  profile: {
    data: {
      display_name: 'Diya Sharma',
      avatar_url: null,
      avatar_thumb_url: null,
    } as Record<string, unknown>,
  },
  eligible: {
    data: [] as EligibleComember[],
    isLoading: false,
    error: null as unknown,
  },
  create: {
    mutateAsync: vi.fn(),
    isPending: false,
    error: null as unknown,
  },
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
vi.mock('../features/created-clusters', () => ({
  useEligibleComembers: () => hooks.eligible,
  useCreateCluster: () => hooks.create,
}))
vi.mock('../features/avatars', () => ({
  useAvatarThumbUrl: () => ({ data: null, isError: false }),
  useAvatarFullUrl: () => ({ data: null }),
  avatarFullFor: () => null,
}))

function person(id: string, name: string): EligibleComember {
  return {
    user_id: id,
    display_name: name,
    avatar_url: null,
    avatar_thumb_url: null,
  } as EligibleComember
}

const people = [person('m1', 'Amelia Chen'), person('m2', 'Ben Osei')]

function renderPage() {
  return render(<CreateClusterPage />)
}

function goToInvite() {
  const result = renderPage()
  fireEvent.change(screen.getByRole('textbox', { name: 'Cluster name' }), { target: { value: 'Night Crew' } })
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  return result
}

function goToReview(ids = ['m1', 'm2']) {
  const result = goToInvite()
  for (const id of ids) {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(people.find((p) => p.user_id === id)?.display_name ?? id) }))
  }
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
  return result
}

beforeEach(() => {
  navigate.mockClear()
  hooks.profile.data = {
    display_name: 'Diya Sharma',
    avatar_url: null,
    avatar_thumb_url: null,
  }
  hooks.eligible.data = people
  hooks.eligible.isLoading = false
  hooks.eligible.error = null
  hooks.create.mutateAsync.mockReset()
  hooks.create.mutateAsync.mockResolvedValue('new-1')
  hooks.create.isPending = false
  hooks.create.error = null
})

describe('CreateClusterPage name step', () => {
  it('requires a trimmed name before continuing', () => {
    renderPage()

    expect(screen.getByRole('heading', { name: 'Name your cluster' })).toBeVisible()
    const continueButton = screen.getByRole('button', { name: 'Continue' })
    expect(continueButton).toBeDisabled()
    expect(screen.getByText('0/50')).toBeVisible()

    fireEvent.change(screen.getByRole('textbox', { name: 'Cluster name' }), { target: { value: '   ' } })
    expect(continueButton).toBeDisabled()

    fireEvent.change(screen.getByRole('textbox', { name: 'Cluster name' }), { target: { value: 'Crew' } })
    expect(screen.getByText('4/50')).toBeVisible()
    expect(continueButton).toBeEnabled()
  })

  it('rejects a name over the 50 character limit', () => {
    renderPage()
    fireEvent.change(screen.getByRole('textbox', { name: 'Cluster name' }), { target: { value: 'x'.repeat(51) } })
    expect(screen.getByText('51/50')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled()
  })

  it('advances to the invite step and links back to clusters', () => {
    renderPage()
    expect(screen.getByRole('link', { name: /Clusters/ })).toHaveAttribute('href', '/clusters')

    fireEvent.change(screen.getByRole('textbox', { name: 'Cluster name' }), { target: { value: 'Night Crew' } })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    expect(screen.getByRole('heading', { name: 'Invite people' })).toBeVisible()
    expect(
      screen.getByText('You can invite people you’ve previously shared a cluster with.'),
    ).toBeVisible()
  })
})

describe('CreateClusterPage invite step', () => {
  it('shows a loading state for eligible people', () => {
    hooks.eligible.isLoading = true
    goToInvite()
    expect(screen.getByText('Loading people…')).toBeVisible()
  })

  it('shows the empty state when there is no one to invite', () => {
    hooks.eligible.data = []
    goToInvite()

    expect(screen.getByText(/No one to invite yet/)).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to clusters' })).toHaveAttribute(
      'href',
      '/clusters',
    )
  })

  it('surfaces an eligible-people fetch error', () => {
    hooks.eligible.error = new Error('Network failed')
    goToInvite()
    expect(screen.getByRole('alert')).toHaveTextContent('Network failed')
  })

  it('filters the people list case-insensitively', () => {
    goToInvite()
    expect(screen.getByText('Amelia Chen')).toBeVisible()
    expect(screen.getByText('Ben Osei')).toBeVisible()

    fireEvent.change(screen.getByLabelText('Search people'), { target: { value: 'AM' } })
    expect(screen.getByText('Amelia Chen')).toBeVisible()
    expect(screen.queryByText('Ben Osei')).toBeNull()

    fireEvent.change(screen.getByLabelText('Search people'), { target: { value: 'zzz' } })
    expect(screen.getByText('No matches for “zzz”.')).toBeVisible()
  })

  it('requires at least two invitees before review', () => {
    goToInvite()

    const continueButton = screen.getByRole('button', { name: 'Continue' })
    expect(continueButton).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Amelia Chen' }))
    expect(screen.getByText('1 selected · pick at least 2')).toBeVisible()
    expect(continueButton).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Ben Osei' }))
    expect(screen.getByText('2 selected')).toBeVisible()
    expect(continueButton).toBeEnabled()
  })

  it('caps the invitees at seven and clears the cap when deselecting', () => {
    hooks.eligible.data = Array.from({ length: 8 }, (_, i) => person(`m${i + 1}`, `Person ${i + 1}`))
    goToInvite()

    for (let i = 1; i <= 7; i++) {
      fireEvent.click(screen.getByRole('button', { name: `Person ${i}` }))
    }
    expect(screen.getByText('7 selected')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Person 8' }))
    expect(screen.getByText('7 selected · up to 7 people per cluster')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Person 8' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Person 1' }))
    expect(screen.queryByText(/up to 7 people per cluster/)).toBeNull()
  })

  it('goes back to the name step with the name preserved', () => {
    goToInvite()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('heading', { name: 'Name your cluster' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Cluster name' })).toHaveValue('Night Crew')
  })
})

describe('CreateClusterPage review step', () => {
  it('summarizes the cluster name, creator and invitees', () => {
    goToReview()

    expect(screen.getByRole('heading', { name: 'Review your cluster' })).toBeVisible()
    expect(screen.getByText('Night Crew')).toBeVisible()
    expect(screen.getByText('Invitations (2 people)')).toBeVisible()
    expect(screen.getByText('You')).toBeVisible()
    expect(screen.getByText('Creator')).toBeVisible()
    expect(screen.getByText('Amelia Chen')).toBeVisible()
    expect(screen.getByText('Ben Osei')).toBeVisible()
  })

  it('returns to the invite step from review', () => {
    goToReview()
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('heading', { name: 'Invite people' })).toBeVisible()
  })

  it('confirms and sends the invitations, then opens the members tab', async () => {
    goToReview()

    fireEvent.click(screen.getByRole('button', { name: 'Send invitations' }))
    const dialog = screen.getByRole('dialog', { name: 'Send invitations?' })
    expect(dialog).toHaveTextContent(
      'Invite 2 people to “Night Crew”? They’ll all be notified right away.',
    )

    fireEvent.click(within(dialog).getByRole('button', { name: 'Send' }))
    await waitFor(() => {
      expect(hooks.create.mutateAsync).toHaveBeenCalledWith({
        name: 'Night Crew',
        inviteeIds: ['m1', 'm2'],
      })
    })
    await waitFor(() => {
      expect(navigate).toHaveBeenCalledWith('/cluster/new-1/members')
    })
  })

  it('cancels the confirmation without sending', () => {
    goToReview()

    fireEvent.click(screen.getByRole('button', { name: 'Send invitations' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog', { name: 'Send invitations?' })).toBeNull()
    expect(hooks.create.mutateAsync).not.toHaveBeenCalled()
  })

  it('keeps the dialog open and stays put when sending fails', async () => {
    goToReview()
    hooks.create.mutateAsync.mockRejectedValue(new Error('boom'))

    fireEvent.click(screen.getByRole('button', { name: 'Send invitations' }))
    const dialog = screen.getByRole('dialog', { name: 'Send invitations?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send' }))

    await waitFor(() => {
      expect(hooks.create.mutateAsync).toHaveBeenCalledTimes(1)
    })
    expect(navigate).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Send invitations?' })).toBeVisible()
  })

  it('disables send controls while the request is pending', () => {
    const { rerender } = goToReview()
    fireEvent.click(screen.getByRole('button', { name: 'Send invitations' }))
    const dialog = screen.getByRole('dialog', { name: 'Send invitations?' })

    hooks.create.isPending = true
    rerender(<CreateClusterPage />)

    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Send' })).toBeDisabled()
  })

  it('shows a friendly create error in the confirmation dialog', () => {
    hooks.create.error = new Error('cluster_full')
    goToReview()

    fireEvent.click(screen.getByRole('button', { name: 'Send invitations' }))
    const dialog = screen.getByRole('dialog', { name: 'Send invitations?' })
    expect(within(dialog).getByRole('alert')).toHaveTextContent('This cluster is full (8 members max).')
  })
})
