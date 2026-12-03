import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { NotificationsPage, meetupClusterName } from './NotificationsPage'
import type { MyNotification } from '../features/notifications'

const hooks = vi.hoisted(() => ({
  list: { data: [] as MyNotification[], isLoading: false, isError: false },
  markRead: { mutate: vi.fn() },
  markAll: { mutate: vi.fn(), isPending: false },
  clearAll: { mutate: vi.fn(), isPending: false, error: null },
}))

const navigate = vi.hoisted(() => vi.fn())

vi.mock('react-router', () => ({ useNavigate: () => navigate }))
vi.mock('../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../features/notifications', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/notifications')>()
  return {
    ...actual,
    useMyNotifications: () => hooks.list,
    useMarkNotificationRead: () => hooks.markRead,
    useMarkAllNotificationsRead: () => hooks.markAll,
    useClearAllNotifications: () => hooks.clearAll,
  }
})
vi.mock('../features/matching', () => ({
  useMyClusters: () => ({ data: [], isLoading: false, isError: false }),
}))

function row(overrides: Partial<MyNotification> & { id: string }): MyNotification {
  return {
    type: 'mention',
    cluster_id: 'c1',
    title: `title ${overrides.id}`,
    body: null,
    payload: {},
    read_at: null,
    created_at: new Date().toISOString(),
    ...overrides,
  } as MyNotification
}

beforeEach(() => {
  hooks.list.data = []
  hooks.list.isLoading = false
  hooks.list.isError = false
  hooks.markRead.mutate.mockClear()
  hooks.markAll.mutate.mockClear()
  hooks.markAll.isPending = false
  hooks.clearAll.mutate.mockClear()
  hooks.clearAll.isPending = false
  hooks.clearAll.error = null
  navigate.mockClear()
})

describe('NotificationsPage seen-vs-clear', () => {
  it('clicking an unread row marks it read and navigates', () => {
    hooks.list.data = [row({ id: 'n1' })]
    render(<NotificationsPage />)

    fireEvent.click(screen.getByRole('button', { name: /title n1/ }))
    expect(hooks.markRead.mutate).toHaveBeenCalledWith('n1')
    expect(navigate).toHaveBeenCalledWith('/cluster/c1')
  })

  it('clicking a read row navigates without marking', () => {
    hooks.list.data = [row({ id: 'n2', read_at: '2026-01-01T00:00:00Z' })]
    render(<NotificationsPage />)

    expect(screen.queryByLabelText('Unread')).toBeNull()
    expect(screen.getByText(/all caught up/i)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /title n2/ }))
    expect(hooks.markRead.mutate).not.toHaveBeenCalled()
    expect(navigate).toHaveBeenCalledWith('/cluster/c1')
  })

  it('keeps read history visible with a caught-up subtitle', () => {
    hooks.list.data = [
      row({ id: 'n1' }),
      row({ id: 'n2', read_at: '2026-01-01T00:00:00Z' }),
    ]
    render(<NotificationsPage />)

    expect(screen.getByText('1 unread')).toBeVisible()
    expect(screen.getByRole('button', { name: /title n1/ })).toBeVisible()
    expect(screen.getByRole('button', { name: /title n2/ })).toBeVisible()
  })

  it('enables Mark all read whenever rows exist, even with zero unread', () => {
    hooks.list.data = [row({ id: 'n2', read_at: '2026-01-01T00:00:00Z' })]
    render(<NotificationsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'More notification options' }))
    const item = screen.getByRole('menuitem', { name: 'Mark all read' })
    expect(item).toBeEnabled()
    fireEvent.click(item)
    expect(hooks.markAll.mutate).toHaveBeenCalledTimes(1)
  })

  it('hides the options menu when the list is empty', () => {
    hooks.list.data = []
    render(<NotificationsPage />)

    expect(screen.queryByRole('button', { name: 'More notification options' })).toBeNull()
    expect(screen.getByText(/no notifications yet/i)).toBeVisible()
  })
})

describe('NotificationsPage filter', () => {
  it('shows All and Unread segments and filters to unread only', () => {
    hooks.list.data = [
      row({ id: 'n1' }),
      row({ id: 'n2', read_at: '2026-01-01T00:00:00Z' }),
    ]
    render(<NotificationsPage />)

    expect(screen.getByRole('button', { name: 'All' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Unread · 1' })).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Unread · 1' }))
    expect(screen.getByRole('button', { name: /title n1/ })).toBeVisible()
    expect(screen.queryByRole('button', { name: /title n2/ })).toBeNull()
  })

  it('shows a caught-up empty state when the unread filter has nothing', () => {
    hooks.list.data = [row({ id: 'n2', read_at: '2026-01-01T00:00:00Z' })]
    render(<NotificationsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Unread' }))
    expect(screen.getByText('You’re all caught up. Nothing unread right now.')).toBeVisible()
  })

  it('hides the filter when the list is empty', () => {
    hooks.list.data = []
    render(<NotificationsPage />)

    expect(screen.queryByRole('button', { name: 'All' })).toBeNull()
  })
})

describe('meetupClusterName', () => {
  it('returns the cluster name for meetup rows only', () => {
    const names = new Map([['c1', 'Open Mix Cluster']])
    expect(
      meetupClusterName(row({ id: 'm1', type: 'meetup_confirmed', cluster_id: 'c1' }), names),
    ).toBe('Open Mix Cluster')
    expect(meetupClusterName(row({ id: 'm2', type: 'meetup_confirmed', cluster_id: 'c9' }), names)).toBeNull()
    expect(meetupClusterName(row({ id: 'm3', type: 'mention', cluster_id: 'c1' }), names)).toBeNull()
  })
})

describe('NotificationsPage delete all', () => {
  it('deletes all notifications from the more menu without a confirmation', () => {
    hooks.list.data = [row({ id: 'n1' })]
    render(<NotificationsPage />)

    fireEvent.click(screen.getByRole('button', { name: 'More notification options' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete all notifications' }))
    expect(hooks.clearAll.mutate).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
