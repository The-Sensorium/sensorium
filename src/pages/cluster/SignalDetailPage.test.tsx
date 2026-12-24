import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { SignalDetailPage } from './SignalDetailPage'

const hooks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useClusterMembers: vi.fn(),
  useClusterSignals: vi.fn(),
  useSignalReplies: vi.fn(),
  useReplySignal: vi.fn(),
  useSetSignalStatus: vi.fn(),
  useAvatarUrl: vi.fn(),
  useMyMutes: vi.fn(),
}))

vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>()
  return {
    ...actual,
    useParams: () => ({ clusterId: 'c1', signalId: 's1' }),
    useLocation: () => ({ key: 'default' }),
  }
})
vi.mock('../../app/auth-context', () => ({ useAuth: hooks.useAuth }))
vi.mock('../../features/matching', () => ({ useClusterMembers: hooks.useClusterMembers }))
vi.mock('../../features/avatars', () => ({ useAvatarUrl: hooks.useAvatarUrl, useAvatarThumbUrl: hooks.useAvatarUrl, useAvatarFullUrl: hooks.useAvatarUrl, avatarThumbFor: (s: string | null | undefined) => s ?? null, avatarFullFor: (s: string | null | undefined) => s ?? null }))
vi.mock('../../features/signals', () => ({
  useClusterSignals: hooks.useClusterSignals,
  useSignalReplies: hooks.useSignalReplies,
  useReplySignal: hooks.useReplySignal,
  useSetSignalStatus: hooks.useSetSignalStatus,
  SIGNAL_STATUS_ORDER: ['open', 'in_progress', 'resolved'],
}))
vi.mock('../../features/moderation', () => ({ useMyMutes: hooks.useMyMutes, isMutedAuthor: (muted: Set<string>, id: string) => muted.has(id), mutedIds: (mutes: Array<{ muted_user_id: string }> | undefined) => new Set((mutes ?? []).map((m) => m.muted_user_id)), toggleRevealedId: (prev: Set<string>, id: string) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next } }))

const members = [
  { id: 'm1', display_name: 'Bo', avatar_url: null },
  { id: 'u1', display_name: 'Ally', avatar_url: null },
]

const signal = {
  id: 's1',
  cluster_id: 'c1',
  author_id: 'm1',
  prompt: 'Can someone review my intro?',
  created_at: '2026-01-01T00:00:00Z',
  status: 'open',
  resolved_at: null,
  resolved_by: null,
}

const reply = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }
const setStatus = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }

function renderPage() {
  return render(
    <MemoryRouter>
      <SignalDetailPage />
    </MemoryRouter>,
  )
}

function queryStub(data: unknown) {
  return { data, isLoading: false, isError: false }
}

describe('SignalDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'u1' })
    hooks.useClusterMembers.mockReturnValue(queryStub(members))
    hooks.useClusterSignals.mockReturnValue(queryStub([signal]))
    hooks.useSignalReplies.mockReturnValue(queryStub([]))
    hooks.useReplySignal.mockReturnValue(reply)
    hooks.useSetSignalStatus.mockReturnValue(setStatus)
    hooks.useAvatarUrl.mockReturnValue({ data: undefined })
    hooks.useMyMutes.mockReturnValue(queryStub([]))
  })

  it('shows the loading state while signals load', () => {
    hooks.useClusterSignals.mockReturnValue({ data: [], isLoading: true, isError: false })
    hooks.useSignalReplies.mockReturnValue({ data: [], isLoading: true, isError: false })
    renderPage()
    expect(screen.getByText('Loading signal…')).toBeInTheDocument()
  })

  it('shows an unavailable message when the signal is missing', () => {
    hooks.useClusterSignals.mockReturnValue(queryStub([]))
    renderPage()
    expect(screen.getByText('This signal isn’t available.')).toBeInTheDocument()
  })

  it('renders the signal with a reply list and count', () => {
    hooks.useSignalReplies.mockReturnValue(
      queryStub([{ id: 'r1', signal_id: 's1', author_id: 'm1', content: 'On it!', created_at: '2026-01-01T01:00:00Z' }]),
    )
    renderPage()
    expect(screen.getByText('Can someone review my intro?')).toBeInTheDocument()
    expect(screen.getByText('1 reply')).toBeInTheDocument()
    expect(screen.getByText('On it!')).toBeInTheDocument()
    expect(screen.getAllByText('Bo').length).toBeGreaterThan(0)
  })

  it('shows the empty-replies message', () => {
    renderPage()
    expect(screen.getByText('No replies yet. Offer a hand below.')).toBeInTheDocument()
  })

  it('sends a reply', async () => {
    renderPage()
    fireEvent.change(screen.getByPlaceholderText('Offer a hand or share a thought…'), {
      target: { value: 'I can help' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }))
    await waitFor(() => expect(reply.mutateAsync).toHaveBeenCalledWith('I can help'))
  })

  it('suggests members while typing @ and inserts the mention on select', () => {
    hooks.useClusterMembers.mockReturnValue(
      queryStub([
        { id: 'm1', display_name: 'Bo', avatar_url: null },
        { id: 'u1', display_name: 'Ally', avatar_url: null },
        { id: 'm2', display_name: 'Albert', avatar_url: null },
      ]),
    )
    renderPage()
    const box = screen.getByLabelText('Reply to this signal') as HTMLTextAreaElement
    fireEvent.change(box, { target: { value: 'Hi @A' } })
    box.setSelectionRange(5, 5)
    fireEvent.change(box, { target: { value: 'Hi @Al' } })
    expect(screen.getByRole('listbox', { name: 'Mention a member' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('option', { name: 'Albert' }))
    expect(box.value).toBe('Hi @Albert ')
  })

  it('renders @-mentions in replies as profile links', () => {
    hooks.useClusterMembers.mockReturnValue(
      queryStub([
        { id: 'm1', display_name: 'Bo', avatar_url: null },
        { id: 'u1', display_name: 'Ally', avatar_url: null },
        { id: 'm2', display_name: 'Albert', avatar_url: null },
      ]),
    )
    hooks.useSignalReplies.mockReturnValue(
      queryStub([{ id: 'r1', signal_id: 's1', author_id: 'm1', content: 'Hey @Albert, on it', created_at: '2026-01-01T01:00:00Z' }]),
    )
    renderPage()
    expect(screen.getByRole('link', { name: '@Albert' })).toHaveAttribute(
      'href',
      '/profile/m2?cluster=c1',
    )
  })

  it('renders mentions of the viewer in replies', () => {
    hooks.useSignalReplies.mockReturnValue(
      queryStub([{ id: 'r2', signal_id: 's1', author_id: 'm1', content: 'Hey @Ally, thanks', created_at: '2026-01-01T01:00:00Z' }]),
    )
    renderPage()
    expect(screen.getByRole('link', { name: '@Ally' })).toHaveAttribute(
      'href',
      '/profile/u1?cluster=c1',
    )
  })

  it('surfaces an error when the reply fails', async () => {
    hooks.useReplySignal.mockReturnValue({
      mutateAsync: vi.fn().mockRejectedValue(new Error('nope')),
      isPending: false,
    })
    renderPage()
    fireEvent.change(screen.getByPlaceholderText('Offer a hand or share a thought…'), {
      target: { value: 'I can help' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }))
    await waitFor(() =>
      expect(screen.getByText('Something went wrong. Please try again.')).toBeInTheDocument(),
    )
  })

  it('lets the raiser advance the status', async () => {
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'm1' })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Mark in progress' }))
    await waitFor(() =>
      expect(setStatus.mutateAsync).toHaveBeenCalledWith({ signalId: 's1', status: 'in_progress' }),
    )
  })

  it('hides the status button from non-raisers', () => {
    renderPage()
    expect(screen.queryByRole('button', { name: 'Mark in progress' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark resolved' })).not.toBeInTheDocument()
  })

  it('surfaces an error when updating the status fails', async () => {
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'm1' })
    hooks.useSetSignalStatus.mockReturnValue({
      mutateAsync: vi.fn().mockRejectedValue(new Error('nope')),
      isPending: false,
    })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Mark in progress' }))
    await waitFor(() =>
      expect(screen.getByText('Something went wrong updating the status.')).toBeInTheDocument(),
    )
  })

  it('requires confirmation before resolving and calls the status mutation only on confirm', async () => {
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'm1' })
    hooks.useClusterSignals.mockReturnValue(queryStub([{ ...signal, status: 'in_progress' }]))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Mark resolved' }))
    expect(setStatus.mutateAsync).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Confirm resolve' }))
    await waitFor(() =>
      expect(setStatus.mutateAsync).toHaveBeenCalledWith({ signalId: 's1', status: 'resolved' }),
    )
  })

  it('cancelling resolve keeps the status unchanged', () => {
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'm1' })
    hooks.useClusterSignals.mockReturnValue(queryStub([{ ...signal, status: 'in_progress' }]))
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Mark resolved' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(setStatus.mutateAsync).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Mark resolved' })).toBeInTheDocument()
  })

  it('keeps the confirm state and shows an error when resolving fails', async () => {
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'm1' })
    hooks.useClusterSignals.mockReturnValue(queryStub([{ ...signal, status: 'in_progress' }]))
    hooks.useSetSignalStatus.mockReturnValue({
      mutateAsync: vi.fn().mockRejectedValue(new Error('nope')),
      isPending: false,
    })
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'Mark resolved' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm resolve' }))
    await waitFor(() =>
      expect(screen.getByText('Something went wrong updating the status.')).toBeInTheDocument(),
    )
    expect(screen.getByRole('button', { name: 'Confirm resolve' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByText('Something went wrong updating the status.')).not.toBeInTheDocument()
  })
})

describe('SignalDetailPage navigation and metadata', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'u1' })
    hooks.useClusterMembers.mockReturnValue(queryStub(members))
    hooks.useClusterSignals.mockReturnValue(queryStub([signal]))
    hooks.useSignalReplies.mockReturnValue(queryStub([]))
    hooks.useReplySignal.mockReturnValue(reply)
    hooks.useSetSignalStatus.mockReturnValue(setStatus)
    hooks.useAvatarUrl.mockReturnValue({ data: undefined })
    hooks.useMyMutes.mockReturnValue(queryStub([]))
  })

  it('returns to the signals list from the back button', () => {
    render(
      <MemoryRouter initialEntries={['/cluster/c1/signals/s1']}>
        <Routes>
          <Route path="/cluster/:clusterId/signals/:signalId" element={<SignalDetailPage />} />
          <Route path="/cluster/:clusterId/signals" element={<div>Signals list</div>} />
        </Routes>
      </MemoryRouter>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Back to signals' }))
    expect(screen.getByText('Signals list')).toBeInTheDocument()
  })

  it('shows the resolver name and timestamp on a resolved signal', () => {
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'm1' })
    hooks.useClusterSignals.mockReturnValue(
      queryStub([
        {
          ...signal,
          status: 'resolved',
          resolved_at: '2026-01-02T03:04:00Z',
          resolved_by: 'u1',
        },
      ]),
    )
    renderPage()

    expect(screen.getByText('Resolved')).toBeInTheDocument()
    expect(screen.getByText(/by Ally/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Mark resolved' })).toBeNull()
  })

  it('falls back to a member label when the resolver is unknown', () => {
    hooks.useClusterSignals.mockReturnValue(
      queryStub([
        {
          ...signal,
          status: 'resolved',
          resolved_at: '2026-01-02T03:04:00Z',
          resolved_by: 'ghost',
        },
      ]),
    )
    renderPage()

    expect(screen.getByText(/by a member/)).toBeInTheDocument()
  })

  it('pluralizes the reply count', () => {
    hooks.useSignalReplies.mockReturnValue(
      queryStub([
        { id: 'r1', signal_id: 's1', author_id: 'm1', content: 'One', created_at: '2026-01-01T01:00:00Z' },
        { id: 'r2', signal_id: 's1', author_id: 'm1', content: 'Two', created_at: '2026-01-01T02:00:00Z' },
      ]),
    )
    renderPage()
    expect(screen.getByText('2 replies')).toBeInTheDocument()
  })

  it('updates the character counter and disables an empty reply', () => {
    renderPage()

    const box = screen.getByLabelText('Reply to this signal')
    expect(screen.getByRole('button', { name: 'Reply' })).toBeDisabled()
    expect(screen.getByText('0/2000')).toBeInTheDocument()

    fireEvent.change(box, { target: { value: '   ' } })
    expect(screen.getByRole('button', { name: 'Reply' })).toBeDisabled()

    fireEvent.change(box, { target: { value: 'hello' } })
    expect(screen.getByText('5/2000')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reply' })).toBeEnabled()
  })

  it('shows the sending state and keeps submit disabled while pending', () => {
    hooks.useReplySignal.mockReturnValue({ mutateAsync: vi.fn(), isPending: true })
    renderPage()

    fireEvent.change(screen.getByLabelText('Reply to this signal'), {
      target: { value: 'I can help' },
    })
    const sending = screen.getByRole('button', { name: 'Sending…' })
    expect(sending).toBeDisabled()
  })
})

describe('SignalDetailPage muted content', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'u1' })
    hooks.useClusterMembers.mockReturnValue(queryStub(members))
    hooks.useClusterSignals.mockReturnValue(queryStub([signal]))
    hooks.useSignalReplies.mockReturnValue(queryStub([]))
    hooks.useReplySignal.mockReturnValue(reply)
    hooks.useSetSignalStatus.mockReturnValue(setStatus)
    hooks.useAvatarUrl.mockReturnValue({ data: undefined })
  })

  it('hides and reveals a signal from a muted author', () => {
    hooks.useMyMutes.mockReturnValue(queryStub([{ muted_user_id: 'm1' }]))
    renderPage()

    expect(screen.getByText(/Muted signal from Bo\./)).toBeInTheDocument()
    expect(screen.queryByText('Can someone review my intro?')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Show muted signal' }))
    expect(screen.getByText('Can someone review my intro?')).toBeInTheDocument()
    expect(screen.getByText(/Showing muted signal from Bo\./)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Hide muted signal' }))
    expect(screen.getByText(/Muted signal from Bo\./)).toBeInTheDocument()
    expect(screen.queryByText('Can someone review my intro?')).toBeNull()
  })

  it('hides and reveals replies from a muted author', () => {
    hooks.useMyMutes.mockReturnValue(queryStub([{ muted_user_id: 'm2' }]))
    hooks.useClusterMembers.mockReturnValue(
      queryStub([
        { id: 'm1', display_name: 'Bo', avatar_url: null },
        { id: 'u1', display_name: 'Ally', avatar_url: null },
        { id: 'm2', display_name: 'Cy', avatar_url: null },
      ]),
    )
    hooks.useSignalReplies.mockReturnValue(
      queryStub([
        {
          id: 'r1',
          signal_id: 's1',
          author_id: 'm2',
          content: 'Hidden reply text',
          created_at: '2026-01-01T01:00:00Z',
        },
      ]),
    )
    renderPage()

    expect(screen.getByText(/Muted content from Cy\./)).toBeInTheDocument()
    expect(screen.queryByText('Hidden reply text')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Show muted message' }))
    expect(screen.getByText('Hidden reply text')).toBeInTheDocument()
    expect(screen.getByText(/Showing muted message from Cy\./)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Hide muted message' }))
    expect(screen.getByText(/Muted content from Cy\./)).toBeInTheDocument()
  })
})

describe('SignalDetailPage mention keyboard navigation', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'u1' })
    hooks.useClusterMembers.mockReturnValue(
      queryStub([
        { id: 'm1', display_name: 'Bo', avatar_url: null },
        { id: 'u1', display_name: 'Ally', avatar_url: null },
        { id: 'm2', display_name: 'Cy', avatar_url: null },
      ]),
    )
    hooks.useClusterSignals.mockReturnValue(queryStub([signal]))
    hooks.useSignalReplies.mockReturnValue(queryStub([]))
    hooks.useReplySignal.mockReturnValue(reply)
    hooks.useSetSignalStatus.mockReturnValue(setStatus)
    hooks.useAvatarUrl.mockReturnValue({ data: undefined })
    hooks.useMyMutes.mockReturnValue(queryStub([]))
  })

  function typeMention(value: string) {
    const box = screen.getByLabelText('Reply to this signal') as HTMLTextAreaElement
    fireEvent.change(box, { target: { value } })
    box.setSelectionRange(value.length, value.length)
    return box
  }

  it('inserts @everyone with Enter on the first option', () => {
    renderPage()
    const box = typeMention('@')

    expect(screen.getByRole('listbox', { name: 'Mention a member' })).toBeInTheDocument()
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(box.value).toBe('@everyone ')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('moves down to the first member and inserts it', () => {
    renderPage()
    const box = typeMention('@')

    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(box.value).toBe('@Bo ')
  })

  it('places the caret after an inserted mention before the next keystroke', async () => {
    renderPage()
    const box = screen.getByLabelText('Reply to this signal') as HTMLTextAreaElement
    fireEvent.change(box, { target: { value: 'hi  there' } })
    box.setSelectionRange(3, 3)
    await userEvent.type(box, '@Bo', { initialSelectionStart: 3, initialSelectionEnd: 3 })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(box).toHaveValue('hi @Bo  there')
    // Asserted synchronously: a caret moved in a later frame would land behind
    // anything typed before that frame.
    expect(box.selectionStart).toBe('hi @Bo '.length)
    expect(box).toHaveFocus()
  })

  it('wraps upward to the last option', () => {
    renderPage()
    const box = typeMention('@')

    fireEvent.keyDown(box, { key: 'ArrowUp' })
    const listbox = screen.getByRole('listbox', { name: 'Mention a member' })
    expect(within(listbox).getByRole('option', { name: /Cy/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('closes the mention list on Escape', () => {
    renderPage()
    const box = typeMention('@')
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    fireEvent.keyDown(box, { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
  })
})
