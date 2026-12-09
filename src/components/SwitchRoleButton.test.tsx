import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SwitchRoleButton } from './SwitchRoleButton'

const hooks = vi.hoisted(() => ({
  useMyAccess: vi.fn(),
  useSessionRole: vi.fn(),
  isMobileDevice: vi.fn(),
}))

vi.mock('../features/access', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/access')>()
  return { ...actual, useMyAccess: hooks.useMyAccess }
})

vi.mock('../app/session-role-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../app/session-role-context')>()
  return { ...actual, useSessionRole: hooks.useSessionRole }
})

vi.mock('../lib/device', () => ({ isMobileDevice: hooks.isMobileDevice }))

const adminAccess = {
  isLoading: false,
  isError: false,
  data: {
    user_id: 'u1',
    roles: ['admin'],
    available_session_roles: ['member', 'admin'],
    capabilities: ['can_moderate', 'can_manage_roles'],
    account_status: 'active',
  },
}

function renderButton() {
  const queryClient = new QueryClient()
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SwitchRoleButton />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('SwitchRoleButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.useMyAccess.mockReturnValue(adminAccess)
    hooks.useSessionRole.mockReturnValue({ role: 'member', setRole: vi.fn(), clearRole: vi.fn() })
  })

  it('shows the workspace switcher on desktop for staff', () => {
    hooks.isMobileDevice.mockReturnValue(false)
    renderButton()
    expect(screen.getByRole('button', { name: 'Choose workspace' })).toBeVisible()
  })

  it('hides the workspace switcher on mobile even for staff', () => {
    hooks.isMobileDevice.mockReturnValue(true)
    const { container } = renderButton()
    expect(screen.queryByRole('button', { name: 'Choose workspace' })).toBeNull()
    expect(container).toBeEmptyDOMElement()
  })
})

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="location">{location.pathname}</span>
}

function renderSwitcher() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <SwitchRoleButton />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function openMenu() {
  fireEvent.click(screen.getByRole('button', { name: 'Choose workspace' }))
  return screen.getByRole('menu', { name: 'Available workspaces' })
}

describe('SwitchRoleButton workspace menu', () => {
  beforeEach(() => {
    hooks.isMobileDevice.mockReturnValue(false)
    hooks.useMyAccess.mockReturnValue(adminAccess)
    hooks.useSessionRole.mockReturnValue({ role: 'member', setRole: vi.fn(), clearRole: vi.fn() })
  })

  it('lists each available workspace with descriptions and marks the current one', () => {
    renderSwitcher()
    const button = screen.getByRole('button', { name: 'Choose workspace' })
    expect(button).toHaveAttribute('aria-expanded', 'false')

    const menu = openMenu()
    expect(button).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Choose which part of Sensorium to open.')).toBeVisible()

    const member = within(menu).getByRole('menuitem', { name: /Member/ })
    expect(within(member).getByText('Current')).toBeVisible()
    expect(within(menu).getByRole('menuitem', { name: /Admin/ })).toBeVisible()
    expect(
      within(menu).getByText(
        'Administration: moderation plus role management and the audit log.',
      ),
    ).toBeVisible()
    expect(screen.queryByRole('menuitem', { name: /Moderator/ })).toBeNull()
  })

  it('closes the menu when the current workspace is chosen', () => {
    const setRole = vi.fn()
    hooks.useSessionRole.mockReturnValue({ role: 'member', setRole, clearRole: vi.fn() })
    renderSwitcher()
    const menu = openMenu()

    fireEvent.click(within(menu).getByRole('menuitem', { name: /Member/ }))
    expect(screen.queryByRole('menu')).toBeNull()
    expect(setRole).not.toHaveBeenCalled()
  })

  it('asks before switching and then changes role and navigates to the admin shell', () => {
    const setRole = vi.fn()
    hooks.useSessionRole.mockReturnValue({ role: 'member', setRole, clearRole: vi.fn() })
    renderSwitcher()
    const menu = openMenu()

    fireEvent.click(within(menu).getByRole('menuitem', { name: /Admin/ }))
    expect(screen.getByText('Switch to Admin?')).toBeVisible()
    expect(screen.getByText('You will leave this workspace and open the other one.')).toBeVisible()
    expect(setRole).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Switch workspace' }))
    expect(setRole).toHaveBeenCalledWith('admin')
    expect(screen.getByTestId('location')).toHaveTextContent('/admin')
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('navigates to the member home when switching back to member', () => {
    const setRole = vi.fn()
    hooks.useSessionRole.mockReturnValue({ role: 'admin', setRole, clearRole: vi.fn() })
    renderSwitcher()
    const menu = openMenu()

    fireEvent.click(within(menu).getByRole('menuitem', { name: /Member/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Switch workspace' }))

    expect(setRole).toHaveBeenCalledWith('member')
    expect(screen.getByTestId('location')).toHaveTextContent('/home')
  })

  it('cancels a pending switch and keeps the menu open', () => {
    const setRole = vi.fn()
    hooks.useSessionRole.mockReturnValue({ role: 'member', setRole, clearRole: vi.fn() })
    renderSwitcher()
    const menu = openMenu()

    fireEvent.click(within(menu).getByRole('menuitem', { name: /Admin/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByText('Switch to Admin?')).toBeNull()
    expect(screen.getByRole('menu', { name: 'Available workspaces' })).toBeVisible()
    expect(setRole).not.toHaveBeenCalled()
  })

  it('defaults the current role to the first available workspace', () => {
    hooks.useMyAccess.mockReturnValue({
      ...adminAccess,
      data: { ...adminAccess.data, available_session_roles: ['moderator', 'admin'] },
    })
    hooks.useSessionRole.mockReturnValue({ role: null, setRole: vi.fn(), clearRole: vi.fn() })
    renderSwitcher()
    const menu = openMenu()

    const moderator = within(menu).getByRole('menuitem', { name: /Moderator/ })
    expect(within(moderator).getByText('Current')).toBeVisible()
  })

  it('closes on Escape and on an outside pointer down', () => {
    renderSwitcher()
    openMenu()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()

    const menu = openMenu()
    fireEvent.pointerDown(menu)
    expect(screen.getByRole('menu')).toBeVisible()

    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('renders nothing while loading, on error, or without access data', () => {
    const cases = [
      { data: adminAccess.data, isLoading: true, isError: false },
      { data: adminAccess.data, isLoading: false, isError: true },
      { data: null, isLoading: false, isError: false },
    ]
    for (const access of cases) {
      hooks.useMyAccess.mockReturnValue(access)
      const { unmount } = renderSwitcher()
      expect(screen.queryByRole('button', { name: 'Choose workspace' })).toBeNull()
      unmount()
    }
  })

  it('renders nothing when only one workspace is available', () => {
    hooks.useMyAccess.mockReturnValue({
      ...adminAccess,
      data: { ...adminAccess.data, available_session_roles: ['member'] },
    })
    renderSwitcher()
    expect(screen.queryByRole('button', { name: 'Choose workspace' })).toBeNull()
  })
})
