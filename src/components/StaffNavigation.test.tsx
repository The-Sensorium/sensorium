import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { Flag, Gavel, ScrollText, Users } from 'lucide-react'
import { StaffMobileNav, StaffNavigation, type StaffNavItem } from './StaffNavigation'
import type { StaffUnreadCounts } from '../features/notifications'

const hooks = vi.hoisted(() => ({
  unread: { data: undefined as StaffUnreadCounts | undefined },
}))

vi.mock('../features/notifications', () => ({
  useStaffUnreadCounts: () => hooks.unread,
}))

const items: StaffNavItem[] = [
  { to: '/admin/reports', label: 'Reports', icon: Flag, unreadKey: 'report_new' },
  { to: '/admin/appeals', label: 'Appeals', icon: Gavel, unreadKey: 'appeal_new' },
  { to: '/admin/accounts', label: 'Accounts', icon: Users },
  { to: '/admin/audit', label: 'Audit log', icon: ScrollText },
  { to: '/admin/roles', label: 'Roles', icon: Users },
]

function renderNav(ui = <StaffNavigation items={items} />, entry = '/admin/reports') {
  return render(<MemoryRouter initialEntries={[entry]}>{ui}</MemoryRouter>)
}

beforeEach(() => {
  hooks.unread.data = undefined
})

describe('StaffNavigation desktop', () => {
  it('renders the primary links and a More menu for overflow items', () => {
    renderNav()

    expect(screen.getByRole('navigation', { name: 'Staff navigation' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/admin/reports')
    expect(screen.getByRole('link', { name: 'Appeals' })).toHaveAttribute('href', '/admin/appeals')
    expect(screen.getByRole('link', { name: 'Accounts' })).toHaveAttribute('href', '/admin/accounts')
    const more = screen.getByRole('button', { name: 'More' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('omits the More button when every item fits', () => {
    renderNav(<StaffNavigation items={items.slice(0, 3)} />)
    expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
  })

  it('opens the overflow menu and closes it after choosing an item', () => {
    renderNav()
    fireEvent.click(screen.getByRole('button', { name: 'More' }))

    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Audit log' })).toHaveAttribute('href', '/admin/audit')
    expect(screen.getByRole('menuitem', { name: 'Roles' })).toHaveAttribute('href', '/admin/roles')

    fireEvent.click(screen.getByRole('menuitem', { name: 'Audit log' }))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('closes the overflow menu from the backdrop', () => {
    renderNav()
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Close menu' }))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('shows per-link unread counts and the summed overflow count', () => {
    hooks.unread.data = { reports: 2, appeals: 14 }
    renderNav()

    expect(screen.getByLabelText('2 unread notifications')).toHaveTextContent('2')
    expect(screen.getByLabelText('14 unread notifications')).toHaveTextContent('9+')
  })

  it('does not render badges when counts are zero or missing', () => {
    hooks.unread.data = { reports: 0, appeals: 0 }
    renderNav()

    expect(screen.queryByLabelText(/unread notifications/)).not.toBeInTheDocument()
  })
})

describe('StaffMobileNav', () => {
  it('renders primary links and an overflow sheet', () => {
    renderNav(<StaffMobileNav items={items} />)

    expect(screen.getByRole('navigation', { name: 'Staff navigation' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Reports' })).toHaveAttribute('href', '/admin/reports')
    expect(screen.getByRole('button', { name: 'More' })).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Roles' })).toHaveAttribute('href', '/admin/roles')
    expect(screen.getByRole('button', { name: 'Close menu' })).toBeInTheDocument()
  })

  it('shows unread badges for primary links and overflow', () => {
    hooks.unread.data = { reports: 3, appeals: 4 }
    renderNav(<StaffMobileNav items={items} />)

    expect(screen.getByLabelText('3 unread notifications')).toHaveTextContent('3')
    expect(screen.getByLabelText('4 unread notifications')).toHaveTextContent('4')
  })

  it('closes the menu when an overflow item is selected', () => {
    renderNav(<StaffMobileNav items={items} />)
    fireEvent.click(screen.getByRole('button', { name: 'More' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Audit log' }))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})
