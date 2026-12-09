import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ClusterRail } from './ClusterRail'

const hooks = vi.hoisted(() => ({
  signals: vi.fn(),
  replyCounts: vi.fn(),
  votes: vi.fn(),
}))

vi.mock('../features/signals', () => ({
  useClusterSignals: hooks.signals,
  useSignalReplyCounts: hooks.replyCounts,
}))
vi.mock('../features/votes', () => ({ useClusterVotes: hooks.votes }))
vi.mock('./CountdownTimer', () => ({
  CountdownTimer: ({ deadline }: { deadline: string }) => <span>timer {deadline}</span>,
}))

function signal(id: string, prompt: string, status: 'open' | 'in_progress' | 'resolved') {
  return { id, prompt, status }
}

function vote(id: string, type: 'replace_member' | 'change_name' | 'select_candidate', status: string) {
  return { id, type, status, closes_at: `2026-01-0${id.slice(1)}T00:00:00Z` }
}

function renderRail() {
  return render(
    <MemoryRouter>
      <ClusterRail clusterId="c1" />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  hooks.signals.mockReturnValue({ data: [], isLoading: false })
  hooks.replyCounts.mockReturnValue({ data: [], isLoading: false })
  hooks.votes.mockReturnValue({ data: [], isLoading: false })
})

describe('ClusterRail signals', () => {
  it('shows loading states for both cards', () => {
    hooks.signals.mockReturnValue({ data: undefined, isLoading: true })
    hooks.votes.mockReturnValue({ data: undefined, isLoading: true })
    renderRail()

    expect(screen.getAllByText('Loading…')).toHaveLength(2)
  })

  it('shows empty states when nothing is active', () => {
    hooks.signals.mockReturnValue({
      data: [signal('s1', 'Done', 'resolved')],
      isLoading: false,
    })
    renderRail()

    expect(screen.getByText('No open signals.')).toBeVisible()
    expect(screen.getByText('No open votes right now.')).toBeVisible()
    expect(screen.getByRole('link', { name: /Signals\s*0/ })).toHaveAttribute(
      'href',
      '/cluster/c1/signals',
    )
    expect(screen.getByRole('link', { name: /Open votes\s*0/ })).toHaveAttribute(
      'href',
      '/cluster/c1/votes',
    )
  })

  it('lists at most three active signals, skipping resolved ones', () => {
    hooks.signals.mockReturnValue({
      data: [
        signal('s1', 'First open', 'open'),
        signal('s2', 'Already done', 'resolved'),
        signal('s3', 'Working on it', 'in_progress'),
        signal('s4', 'Fourth open', 'open'),
        signal('s5', 'Hidden fifth', 'open'),
      ],
      isLoading: false,
    })
    renderRail()

    expect(screen.getByText('First open')).toBeVisible()
    expect(screen.getByText('Working on it')).toBeVisible()
    expect(screen.getByText('Fourth open')).toBeVisible()
    expect(screen.queryByText('Already done')).toBeNull()
    expect(screen.queryByText('Hidden fifth')).toBeNull()
    expect(screen.getByRole('link', { name: /Signals\s*3/ })).toBeVisible()
  })

  it('shows status labels and reply counts only when positive', () => {
    hooks.signals.mockReturnValue({
      data: [
        signal('s1', 'Needs a hand', 'open'),
        signal('s2', 'In flight', 'in_progress'),
        signal('s3', 'Quiet one', 'open'),
      ],
      isLoading: false,
    })
    hooks.replyCounts.mockReturnValue({
      data: [
        { signal_id: 's1', reply_count: 2 },
        { signal_id: 's3', reply_count: 0 },
      ],
      isLoading: false,
    })
    renderRail()

    const first = screen.getByText('Needs a hand').closest('li')!
    expect(within(first).getByText('Open')).toBeVisible()
    expect(within(first).getByText('2')).toBeVisible()
    expect(first.querySelector('a')).toHaveAttribute('href', '/cluster/c1/signals/s1')

    const second = screen.getByText('In flight').closest('li')!
    expect(within(second).getByText('In progress')).toBeVisible()
    expect(within(second).queryByText('0')).toBeNull()

    const third = screen.getByText('Quiet one').closest('li')!
    expect(within(third).queryByText('0')).toBeNull()
  })

  it('falls back to zero reply counts when the counts query has no data', () => {
    hooks.signals.mockReturnValue({
      data: [signal('s1', 'Needs a hand', 'open')],
      isLoading: false,
    })
    hooks.replyCounts.mockReturnValue({ data: undefined, isLoading: false })
    renderRail()

    expect(screen.getByText('Needs a hand')).toBeVisible()
    expect(within(screen.getByText('Needs a hand').closest('li')!).queryByText('0')).toBeNull()
  })
})

describe('ClusterRail votes', () => {
  it('lists open, non-candidate votes with their deadline', () => {
    hooks.votes.mockReturnValue({
      data: [
        vote('v1', 'replace_member', 'open'),
        vote('v2', 'change_name', 'closed'),
        vote('v3', 'select_candidate', 'open'),
        vote('v4', 'change_name', 'open'),
      ],
      isLoading: false,
    })
    renderRail()

    expect(screen.getByText('Replace a member')).toBeVisible()
    expect(screen.getByText('Rename the cluster')).toBeVisible()
    expect(screen.queryByText('Choose a new member')).toBeNull()
    expect(screen.getAllByText(/Ends in/)[0]).toHaveTextContent('timer 2026-01-01T00:00:00Z')
    expect(screen.getByRole('link', { name: /Open votes\s*2/ })).toBeVisible()

    const item = screen.getByText('Replace a member').closest('li')!
    expect(item.querySelector('a')).toHaveAttribute('href', '/cluster/c1/votes')
  })

  it('limits the list to three open votes', () => {
    hooks.votes.mockReturnValue({
      data: [
        vote('v1', 'replace_member', 'open'),
        vote('v2', 'change_name', 'open'),
        vote('v3', 'replace_member', 'open'),
        vote('v4', 'change_name', 'open'),
      ],
      isLoading: false,
    })
    renderRail()

    expect(screen.getAllByText('Replace a member')).toHaveLength(2)
    expect(screen.getAllByText('Rename the cluster')).toHaveLength(1)
    expect(screen.getByRole('link', { name: /Open votes\s*3/ })).toBeVisible()
  })

  it('handles a missing votes response', () => {
    hooks.votes.mockReturnValue({ data: undefined, isLoading: false })
    renderRail()

    expect(screen.getByText('No open votes right now.')).toBeVisible()
  })
})

