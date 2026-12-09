import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { SettingsView } from './SettingsView'

const hooks = vi.hoisted(() => ({
  useCluster: vi.fn(),
  useClusterMembers: vi.fn(),
  useLeaveCluster: vi.fn(),
}))

const params = vi.hoisted(() => ({ clusterId: 'c1' }))

vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>()
  return { ...actual, useParams: () => ({ clusterId: params.clusterId }) }
})
vi.mock('../../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../../features/introductions', () => ({ useCluster: hooks.useCluster }))
vi.mock('../../features/matching', () => ({ useClusterMembers: hooks.useClusterMembers }))
vi.mock('../../features/cluster', () => ({ useLeaveCluster: hooks.useLeaveCluster }))

const cluster = {
  id: 'c1',
  name: 'Aurora',
  matching_mode: 'open_mix',
  origin: 'matched',
  created_at: new Date(2026, 0, 5, 12, 0, 0).toISOString(),
}

const leave = vi.fn()
const defaultMembers = [{ id: 'm1' }, { id: 'm2' }, { id: 'm3' }]

// The view formats with the runtime default locale, which differs between a
// developer machine (5 Jan 2026) and CI (Jan 5, 2026). Derive the expected
// label the same way so the assertion checks the date wiring, not the locale.
const formedLabel = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
}).format(new Date(cluster.created_at))

function renderView(clusterId = 'c1') {
  params.clusterId = clusterId
  return render(
    <MemoryRouter initialEntries={['/cluster/c1']}>
      <Routes>
        <Route path="/cluster/:clusterId" element={<SettingsView />} />
        <Route path="/home" element={<div>Home page</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  leave.mockReset()
  leave.mockResolvedValue(undefined)
  hooks.useCluster.mockReturnValue({ data: cluster, isLoading: false, isError: false })
  hooks.useClusterMembers.mockReturnValue({ data: defaultMembers, isLoading: false })
  hooks.useLeaveCluster.mockReturnValue({ mutateAsync: leave, isPending: false })
})

describe('SettingsView details', () => {
  it('renders the cluster name, matching mode, member count, and formed date', () => {
    renderView()

    expect(screen.getByRole('region', { name: 'Cluster settings' })).toBeVisible()
    expect(screen.getByText('Aurora')).toBeVisible()
    expect(screen.getByText('Open Mix')).toBeVisible()
    expect(screen.getByText('3 / 8')).toBeVisible()
    expect(screen.getByText(formedLabel)).toBeVisible()
  })

  it('uses placeholders and a default cooldown when the cluster is missing', () => {
    hooks.useCluster.mockReturnValue({ data: undefined, isLoading: false, isError: false })
    hooks.useClusterMembers.mockReturnValue({ data: undefined, isLoading: false })
    renderView()

    expect(screen.getAllByText('-')).toHaveLength(3)
    expect(screen.getByText('0 / 8')).toBeVisible()
    expect(screen.getByText(/Leaving starts a 7-day/)).toBeVisible()
  })

  it('describes a created cluster as having no cooldown', () => {
    hooks.useCluster.mockReturnValue({
      data: { ...cluster, origin: 'created', matching_mode: 'open_mix' },
      isLoading: false,
      isError: false,
    })
    renderView()

    expect(screen.getByText('Created cluster')).toBeVisible()
    expect(
      screen.getByText('Leaving a created cluster frees your spot right away. There is no cooldown.'),
    ).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Leave cluster' }))
    expect(
      screen.getByText('Leaving frees your spot right away. There is no cooldown.'),
    ).toBeVisible()
  })
})

describe('SettingsView leave flow', () => {
  it('opens a confirmation modal from Leave cluster', () => {
    renderView()

    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Leave cluster' }))

    expect(screen.getByRole('dialog', { name: 'Leave cluster?' })).toBeVisible()
    expect(
      within(screen.getByRole('dialog', { name: 'Leave cluster?' })).getByText(
        /Leaving starts a 3-day/,
      ),
    ).toBeVisible()
    expect(leave).not.toHaveBeenCalled()
  })

  it('cancels without leaving the cluster', () => {
    renderView()

    fireEvent.click(screen.getByRole('button', { name: 'Leave cluster' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(leave).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Leave cluster' })).toBeVisible()
  })

  it('leaves the cluster and navigates home on confirm', async () => {
    renderView()

    fireEvent.click(screen.getByRole('button', { name: 'Leave cluster' }))
    fireEvent.click(screen.getByRole('button', { name: 'Leave cluster' }))

    await waitFor(() => expect(leave).toHaveBeenCalledWith('c1'))
    expect(await screen.findByText('Home page')).toBeVisible()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('surfaces a failure inside the dialog and keeps it open', async () => {
    leave.mockRejectedValue(new Error('Could not leave right now'))
    renderView()

    fireEvent.click(screen.getByRole('button', { name: 'Leave cluster' }))
    fireEvent.click(screen.getByRole('button', { name: 'Leave cluster' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not leave right now')
    expect(screen.getByRole('dialog', { name: 'Leave cluster?' })).toBeVisible()
    expect(screen.queryByText('Home page')).toBeNull()
  })

  it('falls back to the standard message for a network failure', async () => {
    leave.mockRejectedValue(new Error('Failed to fetch'))
    renderView()

    fireEvent.click(screen.getByRole('button', { name: 'Leave cluster' }))
    fireEvent.click(screen.getByRole('button', { name: 'Leave cluster' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not leave the cluster. Please try again.',
    )
  })

  it('disables the dialog actions while leaving', () => {
    hooks.useLeaveCluster.mockReturnValue({ mutateAsync: leave, isPending: true })
    renderView()

    fireEvent.click(screen.getByRole('button', { name: 'Leave cluster' }))

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Leave cluster' })).toBeDisabled()
  })

  it('does nothing when no cluster id is in the route', async () => {
    renderView('')
    fireEvent.click(screen.getByRole('button', { name: 'Leave cluster' }))
    fireEvent.click(screen.getByRole('button', { name: 'Leave cluster' }))

    await Promise.resolve()
    expect(leave).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Leave cluster?' })).toBeVisible()
  })
})
