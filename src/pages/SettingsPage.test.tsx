import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { SettingsPage } from './SettingsPage'
import { MutedMembersPage } from './settings/SafetyListPages'
import { ThemeContext } from '../lib/theme'

const theme = vi.hoisted(() => ({
  setMode: vi.fn(),
}))

const hooks = vi.hoisted(() => ({
  useProfile: vi.fn(),
  useUpdateProfile: vi.fn(),
  useDeleteAccount: vi.fn(),
  useMyMutes: vi.fn(),
  useUnmuteUser: vi.fn(),
  useMyClusters: vi.fn(),
  useNotificationPrefs: vi.fn(),
  useUpsertNotificationPrefs: vi.fn(),
  useAvatarUrl: vi.fn(),
  deleteAvatarObject: vi.fn(),
  requireSupabase: vi.fn(),
  prepareImage: vi.fn(),
}))

vi.mock('../lib/use-profile', () => ({ useProfile: hooks.useProfile }))
vi.mock('../features/cluster', () => ({ useUpdateProfile: hooks.useUpdateProfile }))
vi.mock('../features/moderation', () => ({ useDeleteAccount: hooks.useDeleteAccount, useMyMutes: hooks.useMyMutes, useMyBlocks: () => ({ data: [], isLoading: false, isError: false, refetch: () => {} }), useUnmuteUser: hooks.useUnmuteUser }))
vi.mock('../features/matching', () => ({ useMyClusters: hooks.useMyClusters }))
vi.mock('../features/avatars', () => ({
  useAvatarUrl: hooks.useAvatarUrl,
  useAvatarThumbUrl: hooks.useAvatarUrl,
  useAvatarFullUrl: hooks.useAvatarUrl,
  avatarThumbFor: (s: string | null | undefined) => s ?? null,
  avatarFullFor: (s: string | null | undefined) => s ?? null,
  deleteAvatarObject: hooks.deleteAvatarObject,
  deleteAvatarObjects: hooks.deleteAvatarObject,
}))
vi.mock('../lib/supabase', () => ({ requireSupabase: hooks.requireSupabase }))
vi.mock('../lib/image', () => ({ prepareImage: hooks.prepareImage }))
vi.mock('../components/MuteButton', () => ({ MuteButton: () => <button type="button">Unmute</button> }))
vi.mock('../features/notifications', () => {
  const PREF_TOGGLES = ['messages', 'mentions', 'reactions', 'votes', 'invitations', 'signals']
  const PREF_LABELS = {
    messages: 'Messages',
    mentions: 'Mentions',
    reactions: 'Reactions',
    votes: 'Votes & replacements',
    invitations: 'Invitations',
    signals: 'Signals',
  }
  return {
    PREF_TOGGLES,
    PREF_LABELS,
    useNotificationPrefs: hooks.useNotificationPrefs,
    useUpsertNotificationPrefs: hooks.useUpsertNotificationPrefs,
  }
})

const profile = {
  id: 'u1',
  display_name: 'Ally',
  email: 'ally@example.com',
  bio: 'Hello there',
  current_status: 'busy',
  manual_status: 'online',
  pronouns: 'she/her',
  avatar_url: null,
}

const updateProfile = { mutateAsync: vi.fn().mockResolvedValue(undefined), mutate: vi.fn(), isPending: false, isError: false }

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <ThemeContext.Provider value={{ mode: 'system', resolved: 'light', setMode: theme.setMode }}>
          <SettingsPage />
        </ThemeContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('SettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.useProfile.mockReturnValue({ data: profile, isLoading: false })
    hooks.useUpdateProfile.mockReturnValue(updateProfile)
    hooks.useDeleteAccount.mockReturnValue({ mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false })
    hooks.useMyMutes.mockReturnValue({ data: [], isLoading: false, isError: false })
    hooks.useUnmuteUser.mockReturnValue({ mutate: vi.fn(), isPending: false })
    hooks.useMyClusters.mockReturnValue({ data: [], isLoading: false, isError: false })
    hooks.useNotificationPrefs.mockReturnValue({ data: [], isLoading: false, isError: false })
    hooks.useUpsertNotificationPrefs.mockReturnValue({ mutateAsync: vi.fn().mockResolvedValue({}) })
    hooks.useAvatarUrl.mockReturnValue({ data: undefined })
    hooks.deleteAvatarObject.mockResolvedValue(undefined)
    hooks.requireSupabase.mockReturnValue({
      auth: { signOut: vi.fn().mockResolvedValue({ error: null }) },
      storage: {
        from: vi.fn().mockReturnValue({
          upload: vi.fn().mockResolvedValue({ data: { path: 'u1/123.png' }, error: null }),
        }),
      },
    })
  })

  it('links to the edit profile page', () => {
    renderPage()
    expect(screen.getByText('Ally')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Edit profile' })).toHaveAttribute('href', '/settings/profile')
    expect(screen.getByText('Settings')).toBeInTheDocument()
  })

  it('offers appearance options on the settings page', () => {
    renderPage()
    expect(screen.getByRole('radio', { name: 'Light theme' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('radio', { name: 'System theme' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Dark theme' })).toHaveAttribute('aria-checked', 'false')
    fireEvent.click(screen.getByRole('radio', { name: 'Dark theme' }))
    expect(theme.setMode).toHaveBeenCalledWith('dark')
  })

  it('signs the user out', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    const dialog = screen.getByRole('dialog', { name: 'Sign out?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(hooks.requireSupabase().auth.signOut).toHaveBeenCalled())
  })

  it('surfaces a sign-out error', async () => {
    hooks.requireSupabase.mockReturnValue({
      auth: { signOut: vi.fn().mockRejectedValue(new Error('nope')) },
      storage: { from: vi.fn() },
    })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    const dialog = screen.getByRole('dialog', { name: 'Sign out?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(screen.getByText('Could not sign out. Please try again.')).toBeInTheDocument())
  })

  it('requires typing DELETE before deleting the account', async () => {
    const deleteAccount = hooks.useDeleteAccount().mutateAsync
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Delete account' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete account' })
    const confirm = within(dialog).getByRole('button', { name: 'Delete my account' })
    expect(confirm).toBeDisabled()
    fireEvent.change(within(dialog).getByPlaceholderText('Type DELETE to confirm'), {
      target: { value: 'DELETE' },
    })
    expect(confirm).toBeEnabled()
    fireEvent.click(confirm)
    await waitFor(() => expect(deleteAccount).toHaveBeenCalled())
  })

  it('toggles notification preferences per cluster', async () => {
    hooks.useMyClusters.mockReturnValue({
      data: [{ cluster: { id: 'c1', name: 'Aurora' }, joinedAt: '', memberCount: 2 }],
      isLoading: false,
      isError: false,
    })
    const upsert = vi.fn().mockResolvedValue({})
    hooks.useUpsertNotificationPrefs.mockReturnValue({ mutateAsync: upsert })
    renderPage()
    expect(screen.getByText('Aurora')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('switch', { name: 'Messages' }))
    await waitFor(() =>
      expect(upsert).toHaveBeenCalledWith({
        clusterId: 'c1',
        toggles: expect.objectContaining({ messages: false, mentions: true, reactions: true }),
      }),
    )
  })

  it('collapses notification preferences when there are multiple clusters', async () => {
    hooks.useMyClusters.mockReturnValue({
      data: [
        { cluster: { id: 'c1', name: 'Aurora' }, joinedAt: '', memberCount: 2 },
        { cluster: { id: 'c2', name: 'Borealis' }, joinedAt: '', memberCount: 3 },
      ],
      isLoading: false,
      isError: false,
    })
    const upsert = vi.fn().mockResolvedValue({})
    hooks.useUpsertNotificationPrefs.mockReturnValue({ mutateAsync: upsert })
    renderPage()
    const aurora = screen.getByRole('button', { name: /Aurora/ })
    expect(aurora).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('button', { name: /Borealis/ })).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(aurora)
    expect(aurora).toHaveAttribute('aria-expanded', 'true')
    const region = document.getElementById('notif-prefs-c1') as HTMLElement
    fireEvent.click(within(region).getByRole('switch', { name: 'Messages' }))
    await waitFor(() =>
      expect(upsert).toHaveBeenCalledWith({
        clusterId: 'c1',
        toggles: expect.objectContaining({ messages: false, mentions: true }),
      }),
    )
  })

  it('shows an empty state when there are no clusters yet', () => {
    renderPage()
    expect(screen.getByText('No clusters yet. Preferences appear here once you join a cluster.')).toBeInTheDocument()
  })

  it('links Safety to the muted, blocked and reports pages', () => {
    renderPage()
    expect(screen.getByRole('link', { name: 'Muted members' })).toHaveAttribute('href', '/settings/muted')
    expect(screen.getByRole('link', { name: 'Blocked members' })).toHaveAttribute('href', '/settings/blocked')
    expect(screen.getByRole('link', { name: 'My reports' })).toHaveAttribute('href', '/settings/reports')
  })
})

describe('MutedMembersPage', () => {
  function renderMuted() {
    return render(
      <MemoryRouter>
        <MutedMembersPage />
      </MemoryRouter>,
    )
  }

  it('lists muted members by name', () => {
    hooks.useMyMutes.mockReturnValue({
      data: [{ muted_user_id: 'u2', display_name: 'Bo', avatar_url: null }],
      isLoading: false,
      isError: false,
    })
    renderMuted()
    expect(screen.getByText('Bo')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Unmute' })).toBeInTheDocument()
  })

  it('shows an empty state', () => {
    hooks.useMyMutes.mockReturnValue({ data: [], isLoading: false, isError: false })
    renderMuted()
    expect(screen.getByText('You haven’t muted anyone.')).toBeInTheDocument()
  })

  it('shows an error when muted members fail to load', () => {
    hooks.useMyMutes.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch: vi.fn() })
    renderMuted()
    expect(screen.getByText('Couldn’t load your muted members. Please try again.')).toBeInTheDocument()
  })
})
