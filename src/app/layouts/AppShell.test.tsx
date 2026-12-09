import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AppShell } from './AppShell'
import type { MyCluster } from '../../features/matching'

const hooks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useNotificationsChannel: vi.fn(),
  useUnreadCount: vi.fn(),
  useMyClusters: vi.fn(),
  useNewPostsCounts: vi.fn(),
}))

vi.mock('../auth-context', () => ({ useAuth: hooks.useAuth }))
vi.mock('../../features/notifications', () => ({
  useNotificationsChannel: hooks.useNotificationsChannel,
  useUnreadCount: hooks.useUnreadCount,
}))
vi.mock('../../features/matching', () => ({ useMyClusters: hooks.useMyClusters }))
vi.mock('../../features/posts-badge', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../features/posts-badge')>()
  return { ...actual, useNewPostsCounts: hooks.useNewPostsCounts }
})
vi.mock('../../components/ProfileMenu', () => ({ ProfileMenu: () => null }))
vi.mock('../../components/theme-toggle', () => ({ ThemeToggle: () => null }))
vi.mock('../../components/SwitchRoleButton', () => ({ SwitchRoleButton: () => null }))

function cluster(id: string): MyCluster {
  return { cluster: { id } as MyCluster['cluster'], joinedAt: '2026-01-01T00:00:00Z', memberCount: 8 }
}

function renderShell(entry = '/home') {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <AppShell />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.test' })
  hooks.useUnreadCount.mockReturnValue({ data: 0 })
  hooks.useMyClusters.mockReturnValue({ data: [cluster('c1'), cluster('c2')] })
  hooks.useNewPostsCounts.mockReturnValue({ data: new Map<string, number>() })
})

describe('AppShell', () => {
  it('renders the skip link, brand, desktop nav, and mobile bottom nav', () => {
    const { container } = renderShell()

    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main-content')
    expect(screen.getByRole('link', { name: 'Sensorium' })).toHaveAttribute('href', '/home')
    expect(screen.getAllByRole('link', { name: 'Home' })[0]).toHaveAttribute('href', '/home')
    expect(screen.getAllByRole('link', { name: 'Home' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Posts' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Clusters' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Settings' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'Notifications' })).toHaveLength(2)
    expect(container.querySelector('[data-bottom-nav]')).not.toBeNull()
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content')
  })

  it('wires the notifications channel and cluster post counts', () => {
    renderShell()

    expect(hooks.useNotificationsChannel).toHaveBeenCalledWith('u1')
    expect(hooks.useMyClusters).toHaveBeenCalled()
    expect(hooks.useNewPostsCounts).toHaveBeenCalledWith(['c1', 'c2'])
  })

  it('uses a null user for the notifications channel when signed out', () => {
    hooks.useAuth.mockReturnValue({ state: 'signedOut' })
    hooks.useMyClusters.mockReturnValue({ data: undefined })
    renderShell()

    expect(hooks.useNotificationsChannel).toHaveBeenCalledWith(null)
    expect(hooks.useNewPostsCounts).toHaveBeenCalledWith([])
  })

  it('shows the new-posts badge on both Posts links', () => {
    hooks.useNewPostsCounts.mockReturnValue({ data: new Map([['c1', 2], ['c2', 1]]) })
    renderShell()

    const badges = screen.getAllByLabelText('3 new posts')
    expect(badges).toHaveLength(2)
    expect(badges[0]).toHaveTextContent('3')
  })

  it('uses singular copy for one new post', () => {
    hooks.useNewPostsCounts.mockReturnValue({ data: new Map([['c1', 1]]) })
    renderShell()

    expect(screen.getAllByLabelText('1 new post')).toHaveLength(2)
  })

  it('hides the Posts badge when there are no new posts', () => {
    renderShell()
    expect(screen.queryByLabelText(/new posts?$/)).not.toBeInTheDocument()
  })

  it('keeps all chrome on a normal page', () => {
    const { container } = renderShell('/home')
    const header = container.querySelector('header')!
    const bottomNav = container.querySelector('[data-bottom-nav]')!

    expect(header.classList.contains('max-lg:hidden')).toBe(false)
    expect(bottomNav.classList.contains('hidden')).toBe(false)
  })

  it('hides the header and bottom nav on the mobile cluster room', () => {
    const { container } = renderShell('/cluster/c1')
    const header = container.querySelector('header')!
    const bottomNav = container.querySelector('[data-bottom-nav]')!

    expect(header.classList.contains('max-lg:hidden')).toBe(true)
    expect(bottomNav.classList.contains('hidden')).toBe(true)
  })

  it('treats a trailing slash on the cluster room as immersive', () => {
    const { container } = renderShell('/cluster/c1/')
    expect(container.querySelector('header')!.classList.contains('max-lg:hidden')).toBe(true)
  })

  it('does not treat cluster subpages or post feeds as immersive', () => {
    const members = renderShell('/cluster/c1/members')
    expect(members.container.querySelector('header')!.classList.contains('max-lg:hidden')).toBe(false)
    members.unmount()

    const feed = renderShell('/posts')
    expect(feed.container.querySelector('header')!.classList.contains('max-lg:hidden')).toBe(false)
    feed.unmount()
  })

  it('hides the chrome on post detail pages', () => {
    const { container } = renderShell('/posts/p1')
    expect(container.querySelector('header')!.classList.contains('max-lg:hidden')).toBe(true)
    expect(container.querySelector('[data-bottom-nav]')!.classList.contains('hidden')).toBe(true)
  })
})
