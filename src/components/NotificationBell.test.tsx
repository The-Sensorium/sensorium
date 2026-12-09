import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { NotificationBell } from './NotificationBell'
import { useUnreadCount } from '../features/notifications'

const notifications = vi.hoisted(() => ({
  unread: { data: 0, isLoading: false, isError: false },
}))

vi.mock('../features/notifications', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/notifications')>()
  return { ...actual, useUnreadCount: vi.fn(() => notifications.unread) }
})

const useUnreadCountMock = vi.mocked(useUnreadCount)

function renderBell(variant: 'top' | 'bottom', path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <NotificationBell variant={variant} />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  useUnreadCountMock.mockClear()
  notifications.unread = { data: 0, isLoading: false, isError: false }
})

describe('NotificationBell', () => {
  it('links to notifications and shows no badge at zero unread', () => {
    renderBell('top')

    const link = screen.getByRole('link', { name: /Notifications/ })
    expect(link).toHaveAttribute('href', '/notifications')
    expect(screen.queryByLabelText(/unread notifications/)).toBeNull()
  })

  it('shows the unread count badge from the hook result', () => {
    notifications.unread = { data: 5, isLoading: false, isError: false }
    renderBell('top')

    expect(screen.getByLabelText('5 unread notifications')).toHaveTextContent('5')
  })

  it('caps large unread counts at 9+', () => {
    notifications.unread = { data: 12, isLoading: false, isError: false }
    renderBell('bottom')

    expect(screen.getByLabelText('12 unread notifications')).toHaveTextContent('9+')
  })

  it('treats missing data as zero unread', () => {
    notifications.unread = { data: undefined, isLoading: false, isError: false }
    renderBell('top')

    expect(screen.queryByLabelText(/unread notifications/)).toBeNull()
  })

  it('marks the active route with aria-current', () => {
    notifications.unread = { data: 1, isLoading: false, isError: false }
    renderBell('top', '/notifications')

    expect(screen.getByRole('link', { name: /Notifications/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('renders the bottom variant with the same destination', () => {
    renderBell('bottom', '/home')
    const link = screen.getByRole('link', { name: /Notifications/ })
    expect(link).toHaveAttribute('href', '/notifications')
    expect(link).not.toHaveAttribute('aria-current')
  })
})
