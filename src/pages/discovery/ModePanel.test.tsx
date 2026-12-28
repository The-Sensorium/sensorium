import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { ModePanel } from './ModePanel'
import type { MatchingStatus } from '../../features/matching'

const hooks = vi.hoisted(() => ({
  auth: { state: 'signedIn' as 'signedIn' | 'signedOut' },
  profile: {
    data: {} as Record<string, unknown> | undefined,
    isLoading: false,
  },
  status: { data: [] as MatchingStatus[], isLoading: false },
  join: { mutateAsync: vi.fn(), isPending: false, isError: false, error: null as unknown },
  leaveLocal: { mutateAsync: vi.fn() },
  setLocalArea: { mutateAsync: vi.fn() },
  queueCount: vi.fn(),
  matchLine: null as string | null,
  getCurrentPosition: vi.fn(),
  reverseGeocode: vi.fn(),
}))

vi.mock('react-router', () => ({
  Link: ({ to, children, ...rest }: { to: string; children?: ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}))
vi.mock('../../app/auth-context', () => ({ useAuth: () => hooks.auth }))
vi.mock('../../lib/use-profile', () => ({ useProfile: () => hooks.profile }))
vi.mock('../../lib/geo', () => ({
  getCurrentPosition: hooks.getCurrentPosition,
  reverseGeocode: hooks.reverseGeocode,
}))
vi.mock('../../features/matching', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../features/matching')>()
  return {
    ...actual,
    useMyQueueStatus: () => hooks.status,
    useJoinQueue: () => hooks.join,
    useLeaveLocalQueue: () => hooks.leaveLocal,
    useSetLocalArea: () => hooks.setLocalArea,
    useQueueCount: (mode: string, queueKey: string | null) => hooks.queueCount(mode, queueKey),
    useLocalMatchLine: () => hooks.matchLine,
  }
})
vi.mock('../../components/MatchPreferences', () => ({
  MatchPreferencesSheet: ({
    open,
    mode,
    initialMin,
    initialMax,
    queueKey,
  }: {
    open: boolean
    mode?: string
    initialMin: number | null
    initialMax: number | null
    queueKey: string | null
  }) =>
    open ? (
      <div data-e2e="prefs-sheet">
        prefs {mode} {initialMin}-{initialMax} {queueKey}
      </div>
    ) : null,
}))

function row(overrides: Partial<MatchingStatus> = {}): MatchingStatus {
  return {
    mode: 'open_mix',
    queue_key: 'open',
    label: 'Open Mix',
    joined: false,
    cluster_id: null as unknown as string,
    waiting: 4,
    ...overrides,
  } as MatchingStatus
}

function profile(overrides: Record<string, unknown> = {}) {
  hooks.profile.data = {
    local_area: null,
    local_radius_km: null,
    country_code: 'US',
    local_country_code: null,
    open_mix_pref_age_min: null,
    open_mix_pref_age_max: null,
    local_pref_age_min: null,
    local_pref_age_max: null,
    ...overrides,
  }
}

function countsByKey() {
  hooks.queueCount.mockImplementation((_mode: string, key: string | null) => {
    if (key == null) return { count: null, isLoading: false, isError: false }
    if (key.endsWith(':10')) return { count: 3, isLoading: false, isError: false }
    if (key.endsWith(':50')) return { count: 2, isLoading: false, isError: false }
    if (key.endsWith(':100')) return { count: 5, isLoading: false, isError: false }
    return { count: 7, isLoading: false, isError: false }
  })
}

beforeEach(() => {
  hooks.auth = { state: 'signedIn' }
  hooks.profile.isLoading = false
  profile()
  hooks.status.data = []
  hooks.status.isLoading = false
  hooks.join.mutateAsync.mockReset()
  hooks.join.mutateAsync.mockResolvedValue(undefined)
  hooks.join.isPending = false
  hooks.join.isError = false
  hooks.join.error = null
  hooks.leaveLocal.mutateAsync.mockReset()
  hooks.leaveLocal.mutateAsync.mockResolvedValue(undefined)
  hooks.setLocalArea.mutateAsync.mockReset()
  hooks.setLocalArea.mutateAsync.mockResolvedValue(undefined)
  hooks.matchLine = null
  hooks.queueCount.mockReset()
  countsByKey()
  hooks.getCurrentPosition.mockReset()
  hooks.getCurrentPosition.mockResolvedValue({ lat: 30.27, lng: -97.74 })
  hooks.reverseGeocode.mockReset()
  hooks.reverseGeocode.mockResolvedValue({ slug: 'austin', label: 'Austin', countryCode: 'US' })
})

describe('ModePanel states', () => {
  it('shows a loader while queue status is loading', () => {
    hooks.status.isLoading = true
    render(<ModePanel mode="open_mix" />)
    expect(screen.getByLabelText('Your queue')).toHaveTextContent('Loading…')
  })

  it('waits for the profile before showing local setup', () => {
    hooks.profile.isLoading = true
    render(<ModePanel mode="local" />)
    expect(screen.getByLabelText('Your queue')).toHaveTextContent('Loading…')
  })

  it('reports a mode without a queue row as unavailable', () => {
    render(<ModePanel mode="open_mix" />)
    expect(screen.getByText('This mode isn’t available yet.')).toBeVisible()
  })

  it('points an already-matched member back to their cluster', () => {
    hooks.status.data = [row({ cluster_id: 'c9', joined: true })]
    render(<ModePanel mode="open_mix" />)
    expect(screen.getByText('You’re already in an active cluster')).toBeVisible()
    expect(screen.getByRole('link', { name: /Open your cluster/ })).toHaveAttribute(
      'href',
      '/cluster/c9',
    )
  })
})

describe('ModePanel join card', () => {
  it('shows the queue size and joins with no radius for open mix', () => {
    hooks.status.data = [row({ queue_key: 'open', label: 'Open pool', waiting: 4 })]
    hooks.queueCount.mockReturnValue({ count: null, isLoading: false, isError: false })
    render(<ModePanel mode="open_mix" />)

    expect(screen.getByText('Open pool')).toBeVisible()
    expect(screen.getByText('4 waiting')).toBeVisible()
    expect(
      screen.getByText('Join now. A cluster forms when 8 people fit each other’s age preferences.'),
    ).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Join this queue' }))
    expect(hooks.join.mutateAsync).toHaveBeenCalledWith({ mode: 'open_mix', radiusKm: undefined })
  })

  it('joins local with the saved radius', () => {
    profile({ local_area: 'austin', local_radius_km: 10 })
    hooks.status.data = [row({ mode: 'local', queue_key: 'US:austin:10', label: 'Austin' })]
    render(<ModePanel mode="local" />)

    fireEvent.click(screen.getByRole('button', { name: 'Join this queue' }))
    expect(hooks.join.mutateAsync).toHaveBeenCalledWith({ mode: 'local', radiusKm: 10 })
  })

  it('shows the joining state and disables the button', () => {
    hooks.status.data = [row()]
    hooks.join.isPending = true
    render(<ModePanel mode="open_mix" />)

    expect(screen.getByRole('button', { name: 'Joining…' })).toBeDisabled()
  })

  it('maps join errors to friendly mode copy', () => {
    hooks.status.data = [row()]
    hooks.join.isError = true
    hooks.join.error = new Error('cooldown active')
    render(<ModePanel mode="open_mix" />)

    expect(screen.getByRole('alert')).toHaveTextContent(
      'You recently left a cluster in this mode. A 3-day cooldown is active.',
    )
  })

  it('prefers the live queue count over the snapshot', () => {
    hooks.status.data = [row({ waiting: 4 })]
    hooks.queueCount.mockReturnValue({ count: 6, isLoading: false, isError: false })
    render(<ModePanel mode="open_mix" />)
    expect(screen.getByText('6 waiting')).toBeVisible()
  })

  it('describes narrowed open-mix preferences and opens the sheet', () => {
    profile({ open_mix_pref_age_min: 25, open_mix_pref_age_max: 35 })
    hooks.status.data = [row({ queue_key: 'open', label: 'Open pool' })]
    render(<ModePanel mode="open_mix" />)

    expect(
      screen.getByText(
        'Join and you’ll be grouped with 7 people who match your preferences (25 to 35 years).',
      ),
    ).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /Match preferences/ }))
    expect(screen.getByText(/prefs open_mix 25-35 open/)).toBeVisible()
  })
})

describe('ModePanel birthday queues', () => {
  it('warns about the wait before joining, without the next steps list', () => {
    hooks.status.data = [row({ mode: 'birth_year', queue_key: '1996', label: '1996', waiting: 2 })]
    hooks.queueCount.mockReturnValue({ count: 2, isLoading: false, isError: false })
    render(<ModePanel mode="birth_year" />)

    expect(
      screen.getByText(
        'Join this queue and you’ll be grouped with 7 people sharing this match. A cluster needs 8 people born in the same year, so this queue can take a long time to fill.',
      ),
    ).toBeVisible()
    expect(screen.queryByText('What happens next')).toBeNull()
  })

  it('drops the wait note once joined and shows the next steps', () => {
    hooks.status.data = [row({ mode: 'birth_year', queue_key: '1996', label: '1996', joined: true, waiting: 3 })]
    hooks.queueCount.mockReturnValue({ count: 3, isLoading: false, isError: false })
    render(<ModePanel mode="birth_year" />)

    expect(screen.getByText('3 of 8 in queue')).toBeVisible()
    expect(screen.queryByText(/long time to fill/)).toBeNull()
    expect(screen.getByText('What happens next')).toBeVisible()
  })
})

describe('ModePanel joined card', () => {
  it('shows the queue position and links to the waiting room', () => {
    hooks.status.data = [row({ joined: true, queue_key: 'open' })]
    hooks.queueCount.mockReturnValue({ count: 3, isLoading: false, isError: false })
    render(<ModePanel mode="open_mix" />)

    expect(screen.getByText('You’re queued')).toBeVisible()
    expect(screen.getByText('Open pool')).toBeVisible()
    expect(screen.getByText('3 waiting')).toBeVisible()
    expect(screen.getByText('A cluster forms when 8 people fit each other’s age preferences.')).toBeVisible()
    expect(screen.getByRole('link', { name: /View queue/ })).toHaveAttribute(
      'href',
      '/queue/open_mix',
    )
  })

  it('shows the match line for narrowed preferences', () => {
    profile({ open_mix_pref_age_min: 25, open_mix_pref_age_max: 35 })
    hooks.status.data = [row({ joined: true, queue_key: 'open' })]
    hooks.matchLine = '2 other matches'
    render(<ModePanel mode="open_mix" />)

    expect(screen.getByText('2 other matches')).toBeVisible()
    expect(screen.getByText('25 to 35 years')).toBeVisible()
  })

  it('edits a joined local queue location and returns to the joined card', () => {
    profile({ local_area: 'austin', local_radius_km: 10 })
    hooks.status.data = [
      row({ mode: 'local', joined: true, queue_key: 'US:austin:10', label: 'Austin' }),
    ]
    render(<ModePanel mode="local" />)

    fireEvent.click(screen.getByRole('button', { name: 'Update my location' }))
    expect(screen.getByText('Update your local area')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('You’re queued')).toBeVisible()
  })
})

describe('ModePanel local setup', () => {
  it('sets the area from the browser location and shows radius counts', async () => {
    hooks.status.data = [row({ mode: 'local', queue_key: '', label: '' })]
    render(<ModePanel mode="local" />)

    expect(screen.getByText('Set your local area')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Share my location' }))

    await waitFor(() => {
      expect(hooks.setLocalArea.mutateAsync).toHaveBeenCalledWith({
        area: 'austin',
        countryCode: 'US',
      })
    })
    expect(await screen.findByText('Austin')).toBeVisible()
    expect(screen.getByRole('button', { name: /10 km/ })).toHaveTextContent('3/8')
    expect(screen.getByRole('button', { name: /50 km/ })).toHaveTextContent('2/8')
    expect(screen.getByRole('button', { name: /100 km/ })).toHaveTextContent('5/8')
  })

  it('shows a location error and does not save', async () => {
    hooks.status.data = [row({ mode: 'local', queue_key: '', label: '' })]
    hooks.getCurrentPosition.mockRejectedValue(new Error('Location permission was denied.'))
    render(<ModePanel mode="local" />)

    fireEvent.click(screen.getByRole('button', { name: 'Share my location' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Location permission was denied.')
    expect(hooks.setLocalArea.mutateAsync).not.toHaveBeenCalled()
  })

  it('does not persist the area while signed out', async () => {
    hooks.auth = { state: 'signedOut' }
    hooks.status.data = [row({ mode: 'local', queue_key: '', label: '' })]
    render(<ModePanel mode="local" />)

    fireEvent.click(screen.getByRole('button', { name: 'Share my location' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Share my location' })).toBeEnabled()
    })
    expect(hooks.setLocalArea.mutateAsync).not.toHaveBeenCalled()
    expect(screen.queryByText('Austin')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('confirms and joins a new radius queue', async () => {
    profile({ local_area: 'austin', local_radius_km: 10 })
    hooks.status.data = [row({ mode: 'local', queue_key: '', label: '' })]
    render(<ModePanel mode="local" />)

    fireEvent.click(screen.getByRole('button', { name: /50 km/ }))
    const dialog = screen.getByRole('dialog', { name: 'Join the 50 km queue?' })
    expect(dialog).toHaveTextContent('You’ll be matched within 50 km of Austin, where 2 people are waiting.')

    fireEvent.click(within(dialog).getByRole('button', { name: 'Join queue' }))
    await waitFor(() => {
      expect(hooks.join.mutateAsync).toHaveBeenCalledWith({ mode: 'local', radiusKm: 50 })
    })
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Join the 50 km queue?' })).toBeNull()
    })
  })

  it('cancels the join dialog without joining', () => {
    profile({ local_area: 'austin', local_radius_km: 10 })
    hooks.status.data = [row({ mode: 'local', queue_key: '', label: '' })]
    render(<ModePanel mode="local" />)

    fireEvent.click(screen.getByRole('button', { name: /50 km/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog', { name: 'Join the 50 km queue?' })).toBeNull()
    expect(hooks.join.mutateAsync).not.toHaveBeenCalled()
  })

  it('keeps the join dialog open with a friendly error when joining fails', async () => {
    profile({ local_area: 'austin', local_radius_km: 10 })
    hooks.status.data = [row({ mode: 'local', queue_key: '', label: '' })]
    hooks.join.mutateAsync.mockRejectedValue(new Error('location_not_set'))
    render(<ModePanel mode="local" />)

    fireEvent.click(screen.getByRole('button', { name: /50 km/ }))
    const dialog = screen.getByRole('dialog', { name: 'Join the 50 km queue?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Join queue' }))

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent(
        'Set your local radius first, then try again.',
      )
    })
  })

  it('confirms leaving the queue for the radius already joined', async () => {
    profile({ local_area: 'austin', local_radius_km: 10 })
    hooks.status.data = [
      row({ mode: 'local', joined: true, queue_key: 'US:austin:10', label: 'Austin' }),
    ]
    render(<ModePanel mode="local" />)

    fireEvent.click(screen.getByRole('button', { name: 'Update my location' }))
    fireEvent.click(screen.getByRole('button', { name: /10 km/ }))
    const dialog = screen.getByRole('dialog', { name: 'Leave the 10 km queue?' })
    expect(dialog).toHaveTextContent(
      'You’ll stop waiting within 10 km of Austin. Your radius choice will be cleared, but your area stays saved.',
    )

    fireEvent.click(within(dialog).getByRole('button', { name: 'Leave queue' }))
    await waitFor(() => {
      expect(hooks.leaveLocal.mutateAsync).toHaveBeenCalledTimes(1)
    })
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Leave the 10 km queue?' })).toBeNull()
    })
    expect(screen.getByRole('button', { name: /10 km/ })).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows an error when leaving the queue fails', async () => {
    profile({ local_area: 'austin', local_radius_km: 10 })
    hooks.status.data = [
      row({ mode: 'local', joined: true, queue_key: 'US:austin:10', label: 'Austin' }),
    ]
    hooks.leaveLocal.mutateAsync.mockRejectedValue(new Error('boom'))
    render(<ModePanel mode="local" />)

    fireEvent.click(screen.getByRole('button', { name: 'Update my location' }))
    fireEvent.click(screen.getByRole('button', { name: /10 km/ }))
    const dialog = screen.getByRole('dialog', { name: 'Leave the 10 km queue?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Leave queue' }))

    await waitFor(() => {
      expect(within(dialog).getByRole('alert')).toHaveTextContent('boom')
    })
  })

  it('offers to update a saved area and lets the caller close the editor', () => {
    profile({ local_area: 'austin', local_radius_km: 10 })
    hooks.status.data = [
      row({ mode: 'local', joined: true, queue_key: 'US:austin:10', label: 'Austin' }),
    ]
    render(<ModePanel mode="local" />)

    fireEvent.click(screen.getByRole('button', { name: 'Update my location' }))
    expect(screen.getByText('Update your local area')).toBeVisible()
    expect(screen.getByText('Wrong area?')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('You’re queued')).toBeVisible()
  })
})
