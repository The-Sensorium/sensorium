import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, createMemoryRouter, RouterProvider } from 'react-router'
import { RoomView } from './RoomView'
import type { Message } from '../../features/cluster'
import type { Call, CallParticipant } from '../../features/cluster-calls'
import type { Signal } from '../../features/signals'
import type { Vote } from '../../features/votes'

// jsdom has no layout engine, so scrolling primitives are stubs.
Element.prototype.scrollIntoView = vi.fn()
window.scrollTo = vi.fn()

const hooks = vi.hoisted(() => ({
  CHAT_PAGE_SIZE: 3,
  messages: { data: [] as Message[], isLoading: false },
  reactions: { data: [] as Array<{ id: string; message_id: string; user_id: string; emoji: string }> },
  messageReads: {
    data: [] as Array<{ id: string; display_name: string; avatar_url: string | null; read_at: string }>,
  },
  replyTargets: { data: [] as Array<[string, Message]> },
  loadEarlier: {
    mutateAsync: vi.fn().mockResolvedValue({ added: 0, hasMore: false }),
    isPending: false,
  },
  send: { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false },
  toggleReaction: { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false },
  editMessage: { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false },
  deleteMessage: { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false },
  uploadChatImage: vi.fn(),
  deleteChatImage: vi.fn(),
  signals: { data: [] as Signal[], isLoading: false },
  signalReplyCounts: {
    data: [] as Array<{ signal_id: string; reply_count: number }>,
  },
  raise: { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false },
  votes: { data: [] as Vote[], isLoading: false },
  markRead: { mutate: vi.fn() },
  members: {
    data: [
      { id: 'u1', display_name: 'Ally', avatar_url: null, last_read_message_at: '2026-01-01T00:00:00Z' },
      { id: 'u2', display_name: 'Bo', avatar_url: null, last_read_message_at: '2026-01-01T00:00:00Z' },
      { id: 'u3', display_name: 'Cy', avatar_url: null, last_read_message_at: '2026-01-01T00:00:00Z' },
    ],
    isLoading: false,
  },
  myMutes: { data: [] as string[], isLoading: false, isError: false },
  activeCall: { data: null as Call | null, isSuccess: true },
  callParticipants: { data: [] as CallParticipant[] },
  startCall: { mutateAsync: vi.fn().mockResolvedValue('call-1'), isPending: false },
  joinCall: { mutateAsync: vi.fn().mockResolvedValue('call-1'), isPending: false },
  endCall: { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false },
  leaveCall: { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false },
  retakeSeat: { mutateAsync: vi.fn().mockResolvedValue('call-1'), isPending: false },
  reportMember: {
    mutateAsync: vi.fn().mockResolvedValue(undefined),
    reset: vi.fn(),
    isPending: false,
    isSuccess: false,
  },
}))

vi.mock('../../app/auth-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/auth-context')>()
  return {
    ...actual,
    useAuth: () => ({ state: 'signedIn', userId: 'u1', email: 'a@b.test' }),
  }
})
vi.mock('../../lib/supabase', () => ({ requireSupabase: vi.fn() }))
vi.mock('../../features/cluster', () => ({
  CHAT_PAGE_SIZE: hooks.CHAT_PAGE_SIZE,
  useClusterMessages: () => hooks.messages,
  useClusterReactions: () => hooks.reactions,
  useLoadEarlierMessages: () => hooks.loadEarlier,
  useReplyTargets: () => hooks.replyTargets,
  useMessageReads: () => hooks.messageReads,
  useSendMessage: () => hooks.send,
  useToggleReaction: () => hooks.toggleReaction,
  useEditMessage: () => hooks.editMessage,
  useDeleteMessage: () => hooks.deleteMessage,
  useChatImageUrl: () => ({ data: undefined }),
  uploadChatImage: hooks.uploadChatImage,
  deleteChatImage: hooks.deleteChatImage,
}))
vi.mock('../../features/signals', () => ({
  useClusterSignals: () => hooks.signals,
  useSignalReplyCounts: () => hooks.signalReplyCounts,
  useRaiseSignal: () => hooks.raise,
}))
vi.mock('../../features/votes', () => ({ useClusterVotes: () => hooks.votes }))
vi.mock('../../features/matching', () => ({ useClusterMembers: () => hooks.members }))
vi.mock('../../features/notifications', () => ({ useMarkClusterRead: () => hooks.markRead }))
vi.mock('../../features/moderation', () => ({
  useMyMutes: () => hooks.myMutes,
  isMutedAuthor: (muted: Set<string>, id: string) => muted.has(id),
  mutedIds: (mutes: Array<{ muted_user_id: string }> | undefined) => new Set((mutes ?? []).map((m) => m.muted_user_id)),
  useIsMuted: () => false,
  useMuteUser: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  useReportMember: () => hooks.reportMember,
  REPORT_REASONS: [
    { value: 'harassment', label: 'Harassment' },
    { value: 'hate_speech', label: 'Hate Speech' },
    { value: 'spam', label: 'Spam' },
    { value: 'inappropriate_content', label: 'Inappropriate Content' },
    { value: 'other', label: 'Other' },
  ],
}))
vi.mock('../../features/cluster-calls', () => ({
  useActiveCall: () => hooks.activeCall,
  useCallParticipants: () => hooks.callParticipants,
  useStartCall: () => hooks.startCall,
  useJoinCall: () => hooks.joinCall,
  useEndCall: () => hooks.endCall,
  useLeaveCall: () => hooks.leaveCall,
  useRetakeCallSeat: () => hooks.retakeSeat,
}))
vi.mock('./room/CallOverlay', () => ({
  CallOverlay: ({
    callId,
    micOnJoin,
    videoOnJoin,
    onHangUp,
    onReplaced,
    onReconnected,
  }: {
    callId: string
    micOnJoin: boolean
    videoOnJoin: boolean
    onHangUp: () => void
    onReplaced: () => void
    onReconnected: (sessionSid: string) => void
  }) => (
    <div data-testid="call-overlay-stub" data-mic={String(micOnJoin)} data-video={String(videoOnJoin)}>
      {callId}
      <button type="button" onClick={onHangUp}>stub hang up</button>
      <button type="button" onClick={onReplaced}>stub replaced</button>
      <button type="button" onClick={() => onReconnected('PA_test')}>stub reconnected</button>
    </div>
  ),
}))
vi.mock('../../features/avatars', () => ({ useAvatarUrl: () => ({ data: undefined }), useAvatarThumbUrl: () => ({ data: undefined }), useAvatarFullUrl: () => ({ data: undefined }), avatarThumbFor: (s: string | null | undefined) => s ?? null, avatarFullFor: (s: string | null | undefined) => s ?? null }))
vi.mock('../../features/gifs', () => ({
  gifSearchEnabled: false,
  useSearchGifs: () => ({ data: [], isPending: false }),
  useTrendingGifs: () => ({ data: [], isPending: false }),
}))

const dayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
})

function msg(over: Partial<Message>): Message {
  return {
    id: 'm1',
    cluster_id: 'c1',
    author_id: 'u2',
    content: 'hello',
    image_url: null,
    reply_to_id: null,
    deleted_at: null,
    edited_at: null,
    moderation_status: 'pending',
    created_at: '2026-01-01T10:00:00Z',
    ...over,
  } as Message
}

function signal(over: Partial<Signal>): Signal {
  return {
    id: 's1',
    cluster_id: 'c1',
    author_id: 'u2',
    prompt: 'I need a hand',
    status: 'open',
    created_at: '2026-01-01T11:00:00Z',
    resolved_at: null,
    resolved_by: null,
    ...over,
  } as Signal
}

function vote(over: Partial<Vote>): Vote {
  return {
    id: 'v1',
    type: 'replace_member',
    status: 'open',
    created_at: '2026-01-01T09:00:00Z',
    closes_at: '2026-01-02T09:00:00Z',
    initiated_by: 'u1',
    target_member_id: 'u2',
    name_suggestion: null,
    result: null,
    ...over,
  } as Vote
}

let queryClient: QueryClient

function resetHooks() {
  hooks.messages = { data: [], isLoading: false }
  hooks.reactions = { data: [] }
  hooks.messageReads = { data: [] }
  hooks.replyTargets = { data: [] }
  hooks.loadEarlier = {
    mutateAsync: vi.fn().mockResolvedValue({ added: 0, hasMore: false }),
    isPending: false,
  }
  hooks.send = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }
  hooks.toggleReaction = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }
  hooks.editMessage = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }
  hooks.deleteMessage = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }
  hooks.signals = { data: [], isLoading: false }
  hooks.signalReplyCounts = { data: [] }
  hooks.raise = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }
  hooks.votes = { data: [], isLoading: false }
  hooks.markRead = { mutate: vi.fn() }
  hooks.members = {
    data: [
      { id: 'u1', display_name: 'Ally', avatar_url: null, last_read_message_at: '2026-01-01T00:00:00Z' },
      { id: 'u2', display_name: 'Bo', avatar_url: null, last_read_message_at: '2026-01-01T00:00:00Z' },
      { id: 'u3', display_name: 'Cy', avatar_url: null, last_read_message_at: '2026-01-01T00:00:00Z' },
    ],
    isLoading: false,
  }
  hooks.activeCall = { data: null, isSuccess: true }
  hooks.callParticipants = { data: [] }
  hooks.startCall = { mutateAsync: vi.fn().mockResolvedValue('call-1'), isPending: false }
  hooks.joinCall = { mutateAsync: vi.fn().mockResolvedValue('call-1'), isPending: false }
  hooks.retakeSeat = { mutateAsync: vi.fn().mockResolvedValue('call-1'), isPending: false }
  hooks.endCall = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }
  hooks.leaveCall = { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false }
}

function makeUi() {
  return (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/cluster/c1']}>
        <Routes>
          <Route path="/cluster/:clusterId" element={<RoomView />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  )
}

function renderRoom() {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(makeUi())
}

function renderRoomAt(entry: string) {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/cluster/:clusterId" element={<RoomView />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function timeline() {
  return screen.getByRole('list', { name: 'Room timeline' })
}

// Message info hides receipts for messages 90+ days old, so tests that read the
// dialog pin the clock to the day after the January 2026 fixtures.
function pinClockNearFixtures() {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-01-02T00:00:00Z'))
}

beforeEach(() => {
  resetHooks()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('RoomView timeline', () => {
  it('offers a retry instead of the empty room when loading fails', async () => {
    const user = userEvent.setup()
    const refetch = vi.fn()
    Object.assign(hooks.messages, { data: undefined, isError: true, isFetching: false, refetch })
    renderRoom()

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn’t load the room.")
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('locks page scroll while the room is mounted and restores it on exit', () => {
    const prev = document.documentElement.style.overflow
    const { unmount } = renderRoom()
    expect(document.documentElement.style.overflow).toBe('hidden')
    unmount()
    expect(document.documentElement.style.overflow).toBe(prev)
  })

  it('docks the room to the visible viewport while the keyboard is open', async () => {
    const originalVv = Object.getOwnPropertyDescriptor(window, 'visualViewport')
    const originalInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight')
    let vvHeight = 844
    const vv = {
      get height() {
        return vvHeight
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    try {
      const { unmount } = renderRoom()
      // Android's interactive-widget=resizes-content shrinks the layout
      // viewport together with the visual one, so detection must not lean on
      // innerHeight: it stays small here while the keyboard still opens.
      Object.defineProperty(window, 'innerHeight', { value: 500, configurable: true })
      vvHeight = 500
      await userEvent.click(screen.getByRole('combobox', { name: 'Message' }))
      expect(document.documentElement.classList.contains('keyboard-open')).toBe(true)
      expect(document.documentElement.style.getPropertyValue('--vv-h')).toBe('500px')
      // The resize path (how real devices report the keyboard) stays in sync too.
      const resizeSync = vv.addEventListener.mock.calls.find((call) => call[0] === 'resize')?.[1] as
        | (() => void)
        | undefined
      vvHeight = 450
      resizeSync?.()
      expect(document.documentElement.style.getPropertyValue('--vv-h')).toBe('450px')
      await userEvent.click(document.body)
      expect(document.documentElement.classList.contains('keyboard-open')).toBe(false)
      expect(document.documentElement.style.getPropertyValue('--vv-h')).toBe('')
      unmount()
      expect(document.documentElement.classList.contains('keyboard-open')).toBe(false)
    } finally {
      document.documentElement.classList.remove('keyboard-open')
      document.documentElement.style.removeProperty('--vv-h')
      if (originalVv) Object.defineProperty(window, 'visualViewport', originalVv)
      else delete (window as { visualViewport?: unknown }).visualViewport
      if (originalInnerHeight) Object.defineProperty(window, 'innerHeight', originalInnerHeight)
    }
  })

  it('renders messages, signals and votes in created_at order', () => {
    hooks.messages.data = [msg({ content: 'a message in the middle' })]
    hooks.signals.data = [signal({ created_at: '2026-01-01T11:00:00Z' })]
    hooks.votes.data = [vote({ created_at: '2026-01-01T09:00:00Z' })]

    renderRoom()

    const text = timeline().textContent ?? ''
    expect(text.indexOf('Replace Bo')).toBeLessThan(text.indexOf('a message in the middle'))
    expect(text.indexOf('a message in the middle')).toBeLessThan(text.indexOf('I need a hand'))
  })

  it('hides deleted messages, resolved signals and closed votes', () => {
    hooks.messages.data = [
      msg({ content: 'visible' }),
      msg({ id: 'm2', content: 'deleted message', deleted_at: '2026-01-01T12:00:00Z' }),
    ]
    hooks.signals.data = [signal({ id: 's2', prompt: 'resolved signal', status: 'resolved' })]
    hooks.votes.data = [vote({ id: 'v2', status: 'closed' })]

    renderRoom()

    expect(screen.getByText('visible')).toBeInTheDocument()
    expect(screen.queryByText('deleted message')).not.toBeInTheDocument()
    expect(screen.queryByText('resolved signal')).not.toBeInTheDocument()
    expect(screen.queryByText(/closed/i)).not.toBeInTheDocument()
  })

  it('renders a day divider between different days but not within the same day', () => {
    hooks.messages.data = [
      msg({ created_at: '2026-01-01T10:00:00Z' }),
      msg({ id: 'm2', created_at: '2026-01-01T11:00:00Z' }),
      msg({ id: 'm3', created_at: '2026-01-02T10:00:00Z' }),
    ]

    renderRoom()

    const dayOne = dayFormatter.format(new Date('2026-01-01T00:00:00Z'))
    const dayTwo = dayFormatter.format(new Date('2026-01-02T00:00:00Z'))
    expect(screen.getAllByText(dayOne)).toHaveLength(1)
    expect(screen.getAllByText(dayTwo)).toHaveLength(1)
  })

  it('shows the loading state', () => {
    hooks.messages = { data: [], isLoading: true }
    renderRoom()
    expect(screen.getByText('Loading the room…')).toBeInTheDocument()
  })

  it('shows the empty state', () => {
    renderRoom()
    expect(screen.getByText(/Nothing here yet/)).toBeInTheDocument()
  })

  it('offers Load earlier for a full page and hides it once history is drained', async () => {
    hooks.messages.data = [
      msg({ id: 'm1', created_at: '2026-01-01T10:00:00Z' }),
      msg({ id: 'm2', created_at: '2026-01-01T11:00:00Z' }),
      msg({ id: 'm3', created_at: '2026-01-01T12:00:00Z' }),
    ]

    const { rerender } = renderRoom()
    const button = await screen.findByRole('button', { name: 'Load earlier messages' })

    await userEvent.click(button)
    await waitFor(() => expect(hooks.loadEarlier.mutateAsync).toHaveBeenCalled())

    rerender(makeUi())
    expect(screen.queryByRole('button', { name: 'Load earlier messages' })).not.toBeInTheDocument()
  })

  it('shows a new-message badge when scrolled up and jumps to the end on click', async () => {
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(500)
    hooks.messages.data = [msg({ id: 'm1' })]

    const { rerender } = renderRoom()
    hooks.messages.data = [msg({ id: 'm1' }), msg({ id: 'm2' })]
    rerender(makeUi())

    const badge = await screen.findByRole('button', { name: 'Jump to 1 new message' })
    await userEvent.click(badge)
    expect(screen.queryByRole('button', { name: 'Jump to 1 new message' })).not.toBeInTheDocument()
  })

  it('counts only other members messages as new arrivals', async () => {
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(500)
    hooks.messages.data = [msg({ id: 'm1' })]

    const { rerender } = renderRoom()

    hooks.messages.data = [msg({ id: 'm1' }), msg({ id: 'own-1', author_id: 'u1' })]
    rerender(makeUi())
    expect(screen.queryByRole('button', { name: /Jump to .* new message/ })).not.toBeInTheDocument()

    hooks.messages.data = [
      msg({ id: 'm1' }),
      msg({ id: 'own-1', author_id: 'u1' }),
      msg({ id: 'm2', author_id: 'u2' }),
    ]
    rerender(makeUi())
    expect(await screen.findByRole('button', { name: 'Jump to 1 new message' })).toBeInTheDocument()

    hooks.messages.data = [
      msg({ id: 'm1' }),
      msg({ id: 'own-1', author_id: 'u1' }),
      msg({ id: 'm2', author_id: 'u2' }),
      msg({ id: 'own-2', author_id: 'u1' }),
    ]
    rerender(makeUi())
    expect(screen.getByRole('button', { name: 'Jump to 1 new message' })).toBeInTheDocument()
  })

  it('renders the member strip with member links and no status indicators', () => {
    renderRoom()
    expect(screen.getByRole('link', { name: /View all members/i })).toHaveAttribute(
      'href',
      '/cluster/c1/members',
    )
    const boLinks = screen.getAllByTitle('Bo')
    expect(boLinks[0]).toHaveAttribute('href', '/profile/u2?cluster=c1')
    expect(screen.queryByText(/of 3 here/)).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('links the member strip heading to the members page', () => {
    renderRoom()
    expect(screen.getByRole('link', { name: /In the cluster/i })).toHaveAttribute(
      'href',
      '/cluster/c1/members',
    )
  })

  it('suppresses the reply quote when the parent is deleted', () => {
    hooks.messages.data = [
      msg({ id: 'parent', content: 'the original', deleted_at: '2026-01-01T09:00:00Z' }),
      msg({ id: 'child', content: 'a reply', reply_to_id: 'parent' }),
    ]
    renderRoom()
    expect(screen.getByText('a reply')).toBeInTheDocument()
    expect(screen.getByText('message')).toBeInTheDocument()
    expect(screen.queryByText('the original')).not.toBeInTheDocument()
  })

  it('quotes a live parent in the reply preview', () => {
    hooks.messages.data = [
      msg({ id: 'parent', content: 'the original' }),
      msg({ id: 'child', content: 'a reply', reply_to_id: 'parent' }),
    ]
    renderRoom()
    // Once as the parent bubble, once inside the reply quote.
    expect(screen.getAllByText('the original')).toHaveLength(2)
  })

  it('falls back when the quoted parent content is blank', () => {
    hooks.messages.data = [
      msg({ id: 'parent', content: '   ' }),
      msg({ id: 'child', content: 'a reply', reply_to_id: 'parent' }),
    ]
    renderRoom()
    expect(screen.getByText('a reply')).toBeInTheDocument()
    expect(screen.getByText('message')).toBeInTheDocument()
  })

  it('falls back when the quoted parent author name is blank', () => {
    hooks.members.data = [
      { id: 'u1', display_name: 'Ally', avatar_url: null, last_read_message_at: '2026-01-01T00:00:00Z' },
      { id: 'u2', display_name: '   ', avatar_url: null, last_read_message_at: '2026-01-01T00:00:00Z' },
      { id: 'u3', display_name: 'Cy', avatar_url: null, last_read_message_at: '2026-01-01T00:00:00Z' },
    ]
    hooks.messages.data = [
      msg({ id: 'parent', content: 'the original' }),
      msg({ id: 'child', content: 'a reply', reply_to_id: 'parent' }),
    ]
    renderRoom()
    expect(screen.getByText('Member')).toBeInTheDocument()
  })

  it('jumps to the original message when the reply quote is clicked', async () => {
    hooks.messages.data = [
      msg({ id: 'parent', content: 'the original' }),
      msg({ id: 'child', content: 'a reply', reply_to_id: 'parent' }),
    ]
    renderRoom()
    const quote = screen.getByRole('button', { name: 'Go to replied message' })
    vi.mocked(Element.prototype.scrollIntoView).mockClear()
    await userEvent.click(quote)
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
    const parentRow = document.getElementById('message-parent')
    expect(parentRow).not.toBeNull()
    expect(parentRow!.querySelector('.ring-primary')).not.toBeNull()
  })

  it('jumps to the linked message on ?message= deep link', async () => {
    hooks.messages.data = [
      msg({ id: 'm1', content: 'first' }),
      msg({ id: 'm2', content: 'second' }),
    ]
    vi.mocked(Element.prototype.scrollIntoView).mockClear()
    renderRoomAt('/cluster/c1?message=m1')
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled())
    const row = document.getElementById('message-m1')
    expect(row).not.toBeNull()
    expect(row!.querySelector('.ring-primary')).not.toBeNull()
  })

  it('jumps to the muted placeholder when the linked message is muted-hidden', async () => {
    hooks.messages.data = [msg({ id: 'm1', author_id: 'u2', content: 'first' })]
    const prevMutes = hooks.myMutes
    hooks.myMutes = {
      data: [{ muted_user_id: 'u2' }],
      isLoading: false,
      isError: false,
    }
    try {
      renderRoomAt('/cluster/c1?message=m1')
      const placeholder = await screen.findByText(/Muted content from/)
      expect(placeholder).toBeInTheDocument()
      const anchor = document.getElementById('message-m1')
      expect(anchor).not.toBeNull()
      expect(anchor!.className).toContain('border-primary')
      expect(screen.queryByText('That message is no longer available.')).not.toBeInTheDocument()
    } finally {
      hooks.myMutes = prevMutes
    }
  })

  it('leaves the reply quote inert when the parent is deleted', async () => {
    hooks.messages.data = [
      msg({ id: 'parent', content: 'the original', deleted_at: '2026-01-01T09:00:00Z' }),
      msg({ id: 'child', content: 'a reply', reply_to_id: 'parent' }),
    ]
    renderRoom()
    expect(screen.queryByRole('button', { name: 'Go to replied message' })).not.toBeInTheDocument()
    expect(screen.getByText('message')).toBeInTheDocument()
  })

  it('surfaces reaction failures', async () => {
    hooks.messages.data = [msg({ id: 'm1' })]
    hooks.toggleReaction = {
      mutateAsync: vi.fn().mockRejectedValue(new Error('reaction boom')),
      isPending: false,
    }
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Add reaction' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add 👍' }))

    expect(await screen.findByText('reaction boom')).toBeInTheDocument()
  })

  it('sends a message through the composer', async () => {
    renderRoom()
    await userEvent.type(screen.getByRole('combobox', { name: 'Message' }), 'hi there')
    await userEvent.keyboard('{Enter}')

    await waitFor(() =>
      expect(hooks.send.mutateAsync).toHaveBeenCalledWith({
        clusterId: 'c1',
        content: 'hi there',
        replyToId: undefined,
      }),
    )
  })

  it('scrolls to the end after a successful send', async () => {
    const scrollSpy = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {})
    renderRoom()
    scrollSpy.mockClear()

    await userEvent.type(screen.getByRole('combobox', { name: 'Message' }), 'mine')
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(scrollSpy).toHaveBeenCalled())
  })

  it('attaches the reply target when replying', async () => {
    hooks.messages.data = [msg({ id: 'm1', content: 'original' })]
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Reply' }))
    await userEvent.type(screen.getByRole('combobox', { name: 'Message' }), 'a reply')
    await userEvent.keyboard('{Enter}')

    await waitFor(() =>
      expect(hooks.send.mutateAsync).toHaveBeenCalledWith({
        clusterId: 'c1',
        content: 'a reply',
        replyToId: 'm1',
      }),
    )
  })

  it('reclaims an uploaded chat image when the send fails', async () => {
    hooks.uploadChatImage.mockResolvedValue('c1/up.png')
    hooks.send = { mutateAsync: vi.fn().mockRejectedValue(new Error('send boom')), isPending: false }
    renderRoom()

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement | null
    expect(fileInput).not.toBeNull()
    fireEvent.change(fileInput as HTMLInputElement, {
      target: { files: [new File(['x'], 'up.png', { type: 'image/png' })] },
    })

    await waitFor(() => expect(hooks.deleteChatImage).toHaveBeenCalledWith('c1/up.png'))
  })

  it('reveals who has seen a message via the Info action', async () => {
    pinClockNearFixtures()
    hooks.messages.data = [
      msg({
        id: 'm1',
        author_id: 'u1',
        content: 'my message',
        created_at: '2026-01-01T10:00:00Z',
      }),
    ]
    hooks.messageReads.data = [
      { id: 'u2', display_name: 'Bo', avatar_url: null, read_at: '2026-01-01T11:00:00Z' },
    ]
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Message actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Info' }))

    const dialog = await screen.findByRole('dialog', { name: 'Message info' })
    expect(within(dialog).getByRole('region', { name: 'Seen by' }).textContent).toContain('Bo')
    expect(within(dialog).getByRole('region', { name: 'Not seen yet' }).textContent).toContain('Cy')
  })

  it('offers only Report on other members messages', async () => {
    hooks.messages.data = [msg({ id: 'm1', author_id: 'u2', content: 'their message' })]
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Message actions' }))
    expect(screen.getByRole('menuitem', { name: 'Report' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Info' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('asks for confirmation before deleting a message', async () => {
    hooks.messages.data = [msg({ id: 'm1', author_id: 'u1', content: 'my message' })]
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Message actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))

    const dialog = await screen.findByRole('dialog', { name: 'Delete message?' })
    expect(hooks.deleteMessage.mutateAsync).not.toHaveBeenCalled()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(hooks.deleteMessage.mutateAsync).toHaveBeenCalledWith('m1')
  })

  it('cancels the message delete confirmation without deleting', async () => {
    hooks.messages.data = [msg({ id: 'm1', author_id: 'u1', content: 'my message' })]
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Message actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))

    const dialog = await screen.findByRole('dialog', { name: 'Delete message?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(hooks.deleteMessage.mutateAsync).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog', { name: 'Delete message?' })).not.toBeInTheDocument()
  })

  it('shows the empty seen state when no one has read the message', async () => {
    pinClockNearFixtures()
    hooks.messages.data = [
      msg({ id: 'm1', author_id: 'u1', content: 'my message', created_at: '2026-01-01T10:00:00Z' }),
    ]
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Message actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Info' }))

    const dialog = await screen.findByRole('dialog', { name: 'Message info' })
    expect(within(dialog).getByText('No one has seen it yet.')).toBeInTheDocument()
    expect(within(dialog).queryByText('Everyone has seen it.')).not.toBeInTheDocument()
  })

  it('explains that receipts are gone instead of listing members on a message 90+ days old', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-06-01T00:00:00Z'))
    hooks.messages.data = [
      msg({ id: 'm1', author_id: 'u1', content: 'my message', created_at: '2026-01-01T10:00:00Z' }),
    ]
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Message actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Info' }))

    const dialog = await screen.findByRole('dialog', { name: 'Message info' })
    expect(within(dialog).getByText(/Read receipts are kept for 90 days/)).toBeInTheDocument()
    expect(within(dialog).queryByRole('region', { name: 'Not seen yet' })).not.toBeInTheDocument()
  })

  it('updates the info dialog live as members read', async () => {
    pinClockNearFixtures()
    hooks.messages.data = [
      msg({ id: 'm1', author_id: 'u1', content: 'my message', created_at: '2026-01-01T10:00:00Z' }),
    ]

    const { rerender } = renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Message actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Info' }))

    const dialog = await screen.findByRole('dialog', { name: 'Message info' })
    expect(within(dialog).getByRole('region', { name: 'Not seen yet' }).textContent).toContain('Bo')

    hooks.messageReads.data = [
      { id: 'u2', display_name: 'Bo', avatar_url: null, read_at: '2026-01-01T11:00:00Z' },
    ]
    rerender(makeUi())

    expect(within(dialog).getByRole('region', { name: 'Seen by' }).textContent).toContain('Bo')
    expect(within(dialog).getByRole('region', { name: 'Not seen yet' }).textContent).not.toContain('Bo')
  })
})

function liveCall(): Call {
  return {
    id: 'call-1',
    cluster_id: 'c1',
    initiated_by: 'u2',
    status: 'ringing',
    created_at: '2026-01-01T12:00:00Z',
    ended_at: null,
    expires_at: '2026-01-01T12:30:00Z',
  }
}

describe('RoomView calls', () => {
  it('opens a pre-join dialog before starting a call', async () => {
    renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Start a call' }))

    // Audio-first defaults: mic on, camera off. Nothing starts yet.
    const dialog = screen.getByRole('dialog', { name: 'Join the call' })
    expect(within(dialog).getByRole('button', { name: 'Turn microphone off' })).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Turn camera on' })).toBeInTheDocument()
    expect(hooks.startCall.mutateAsync).not.toHaveBeenCalled()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Join call' }))
    expect(hooks.startCall.mutateAsync).toHaveBeenCalledTimes(1)
  })

  it('cancels the pre-join dialog without starting a call', async () => {
    renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Start a call' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(hooks.startCall.mutateAsync).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog', { name: 'Join the call' })).not.toBeInTheDocument()
  })

  it('shows the ringing banner with Join and hides Start a call while live', async () => {
    hooks.activeCall.data = liveCall()
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    expect(screen.queryByRole('menuitem', { name: 'Start a call' })).not.toBeInTheDocument()
    const banner = screen.getByRole('region', { name: 'Cluster call' })
    expect(within(banner).getByText('Bo started a call')).toBeInTheDocument()

    await userEvent.click(within(banner).getByRole('button', { name: 'Join' }))
    const dialog = screen.getByRole('dialog', { name: 'Join the call' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Join call' }))
    expect(hooks.joinCall.mutateAsync).toHaveBeenCalledWith('call-1')
  })

  it('offers Return to call when the user already joined', () => {
    hooks.activeCall.data = liveCall()
    hooks.callParticipants.data = [
      { call_id: 'call-1', user_id: 'u1', joined_at: '2026-01-01T12:00:00Z', left_at: null },
    ]
    renderRoom()

    const banner = screen.getByRole('region', { name: 'Cluster call' })
    expect(within(banner).getByText('You are in this call')).toBeInTheDocument()
    expect(within(banner).getByRole('button', { name: 'Return to call' })).toBeInTheDocument()
  })

  it('keeps the overlay open after Start while the call query refetch lands', async () => {
    const { rerender } = renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Start a call' }))
    await userEvent.click(screen.getByRole('button', { name: 'Join call' }))

    // The mutation invalidates ['active-call'] but the cached row is still null
    // until the refetch resolves; simulate the row arriving on the next render.
    hooks.activeCall.data = liveCall()
    rerender(makeUi())

    const overlay = screen.getByTestId('call-overlay-stub')
    expect(overlay).toHaveTextContent('call-1')
    expect(overlay).toHaveAttribute('data-mic', 'true')
    expect(overlay).toHaveAttribute('data-video', 'false')
  })

  it('passes toggled pre-join choices into the overlay', async () => {
    const { rerender } = renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Start a call' }))

    await userEvent.click(screen.getByRole('button', { name: 'Turn camera on' }))
    await userEvent.click(screen.getByRole('button', { name: 'Turn microphone off' }))
    await userEvent.click(screen.getByRole('button', { name: 'Join call' }))

    hooks.activeCall.data = liveCall()
    rerender(makeUi())

    const overlay = screen.getByTestId('call-overlay-stub')
    expect(overlay).toHaveAttribute('data-mic', 'false')
    expect(overlay).toHaveAttribute('data-video', 'true')
  })

  it('joins the current live call if it turned over while pre-joining', async () => {
    hooks.activeCall.data = liveCall()
    const { rerender } = renderRoom()
    const banner = screen.getByRole('region', { name: 'Cluster call' })
    await userEvent.click(within(banner).getByRole('button', { name: 'Join' }))

    hooks.activeCall.data = { ...liveCall(), id: 'call-2' }
    rerender(makeUi())

    const dialog = screen.getByRole('dialog', { name: 'Join the call' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Join call' }))
    expect(hooks.joinCall.mutateAsync).toHaveBeenCalledWith('call-2')
  })

  it('ignores Escape while the start mutation is in flight', async () => {
    let resolveStart!: (value: string) => void
    hooks.startCall = {
      mutateAsync: vi.fn().mockImplementation(
        () =>
          new Promise<string>((resolve) => {
            resolveStart = resolve
          }),
      ),
      isPending: false,
    }
    const { rerender } = renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Start a call' }))
    await userEvent.click(screen.getByRole('button', { name: 'Join call' }))

    // Mutation in flight: Escape must not orphan the join.
    hooks.startCall.isPending = true
    rerender(makeUi())
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('dialog', { name: 'Join the call' })).toBeInTheDocument()

    resolveStart('call-1')
    hooks.startCall.isPending = false
    hooks.activeCall.data = liveCall()
    rerender(makeUi())
    expect(await screen.findByTestId('call-overlay-stub')).toHaveTextContent('call-1')
  })

  it('closes the overlay before the leave request settles, and leaves once', async () => {
    hooks.activeCall.data = liveCall()
    hooks.callParticipants.data = [
      { call_id: 'call-1', user_id: 'u1', cluster_id: 'c1', joined_at: '2026-01-01T12:00:00Z', left_at: null },
    ]
    hooks.leaveCall = { mutateAsync: vi.fn(() => new Promise<undefined>(() => {})), isPending: false }
    renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Return to call' }))
    const hangUp = await screen.findByRole('button', { name: 'stub hang up' })

    await userEvent.click(hangUp)
    expect(screen.queryByTestId('call-overlay-stub')).not.toBeInTheDocument()
    expect(hooks.leaveCall.mutateAsync).toHaveBeenCalledTimes(1)
    expect(hooks.leaveCall.mutateAsync).toHaveBeenCalledWith('call-1')

    // LiveKit's own disconnect for the same call arrives after the overlay closed.
    hangUp.click()
    expect(hooks.leaveCall.mutateAsync).toHaveBeenCalledTimes(1)
  })

  it('keeps the seat when the same account joins from another device', async () => {
    hooks.activeCall.data = liveCall()
    hooks.callParticipants.data = [
      { call_id: 'call-1', user_id: 'u1', cluster_id: 'c1', joined_at: '2026-01-01T12:00:00Z', left_at: null },
    ]
    renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Return to call' }))
    await userEvent.click(await screen.findByRole('button', { name: 'stub replaced' }))

    expect(screen.queryByTestId('call-overlay-stub')).not.toBeInTheDocument()
    expect(hooks.leaveCall.mutateAsync).not.toHaveBeenCalled()
    expect(screen.getByText('You joined this call on another device.')).toBeInTheDocument()
  })

  it('takes the seat again before returning to the call', async () => {
    hooks.activeCall.data = liveCall()
    hooks.callParticipants.data = [
      { call_id: 'call-1', user_id: 'u1', cluster_id: 'c1', joined_at: '2026-01-01T12:00:00Z', left_at: null },
    ]
    renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Return to call' }))

    expect(hooks.joinCall.mutateAsync).toHaveBeenCalledWith('call-1')
    expect(await screen.findByTestId('call-overlay-stub')).toHaveTextContent('call-1')
  })

  it('stays out of the call when the seat cannot be taken again', async () => {
    hooks.activeCall.data = liveCall()
    hooks.callParticipants.data = [
      { call_id: 'call-1', user_id: 'u1', cluster_id: 'c1', joined_at: '2026-01-01T12:00:00Z', left_at: null },
    ]
    hooks.joinCall = { mutateAsync: vi.fn().mockRejectedValue(new Error('call_full')), isPending: false }
    renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Return to call' }))

    expect(await screen.findByText('call_full')).toBeInTheDocument()
    expect(screen.queryByTestId('call-overlay-stub')).not.toBeInTheDocument()
  })

  it('retakes the seat after LiveKit reconnects', async () => {
    hooks.activeCall.data = liveCall()
    hooks.callParticipants.data = [
      { call_id: 'call-1', user_id: 'u1', cluster_id: 'c1', joined_at: '2026-01-01T12:00:00Z', left_at: null },
    ]
    renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Return to call' }))
    await userEvent.click(await screen.findByRole('button', { name: 'stub reconnected' }))

    expect(hooks.retakeSeat.mutateAsync).toHaveBeenCalledWith({ callId: 'call-1', sessionSid: 'PA_test' })
    expect(screen.getByTestId('call-overlay-stub')).toBeInTheDocument()
    expect(hooks.leaveCall.mutateAsync).not.toHaveBeenCalled()
  })

  it('gives the seat back when the user hung up while it was being retaken', async () => {
    hooks.activeCall.data = liveCall()
    hooks.callParticipants.data = [
      { call_id: 'call-1', user_id: 'u1', cluster_id: 'c1', joined_at: '2026-01-01T12:00:00Z', left_at: null },
    ]
    let resolveRetake!: (value: string) => void
    hooks.retakeSeat.mutateAsync.mockImplementationOnce(
      () =>
        new Promise<string>((resolve) => {
          resolveRetake = resolve
        }),
    )
    renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Return to call' }))
    await userEvent.click(await screen.findByRole('button', { name: 'stub reconnected' }))
    await userEvent.click(screen.getByRole('button', { name: 'stub hang up' }))
    expect(hooks.leaveCall.mutateAsync).toHaveBeenCalledTimes(1)

    resolveRetake('call-1')
    await waitFor(() => expect(hooks.leaveCall.mutateAsync).toHaveBeenCalledTimes(2))
    expect(hooks.leaveCall.mutateAsync).toHaveBeenLastCalledWith('call-1')
  })

  it('hangs up when the seat is lost after a reconnect', async () => {
    hooks.activeCall.data = liveCall()
    hooks.callParticipants.data = [
      { call_id: 'call-1', user_id: 'u1', cluster_id: 'c1', joined_at: '2026-01-01T12:00:00Z', left_at: null },
    ]
    renderRoom()
    await userEvent.click(screen.getByRole('button', { name: 'Return to call' }))
    const reconnected = await screen.findByRole('button', { name: 'stub reconnected' })
    hooks.retakeSeat.mutateAsync.mockRejectedValueOnce(new Error('call_full'))
    await userEvent.click(reconnected)

    await waitFor(() => expect(screen.queryByTestId('call-overlay-stub')).not.toBeInTheDocument())
    expect(hooks.leaveCall.mutateAsync).toHaveBeenCalledWith('call-1')
  })

  it('never shows the overlay for a newer call that replaced the joined one', async () => {
    hooks.activeCall.data = liveCall()
    const { rerender } = renderRoom()
    await userEvent.click(within(screen.getByRole('region', { name: 'Cluster call' })).getByRole('button', { name: 'Join' }))
    await userEvent.click(screen.getByRole('button', { name: 'Join call' }))
    expect(screen.getByTestId('call-overlay-stub')).toHaveTextContent('call-1')

    hooks.activeCall.data = { ...liveCall(), id: 'call-2' }
    rerender(makeUi())
    expect(screen.queryByTestId('call-overlay-stub')).not.toBeInTheDocument()

    // Even if the old call id comes back into view, the overlay stays closed.
    hooks.activeCall.data = liveCall()
    rerender(makeUi())
    expect(screen.queryByTestId('call-overlay-stub')).not.toBeInTheDocument()
  })

  it('closes the pre-join dialog when switching clusters', async () => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const router = createMemoryRouter([{ path: '/cluster/:clusterId', element: <RoomView /> }], {
      initialEntries: ['/cluster/c1'],
    })
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Start a call' }))
    expect(screen.getByRole('dialog', { name: 'Join the call' })).toBeInTheDocument()

    await router.navigate('/cluster/c2')
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Join the call' })).not.toBeInTheDocument(),
    )
  })
})

describe('RoomView read marker', () => {
  it('marks the room read on open and adds no extra write on leave', () => {
    hooks.messages.data = [msg({ id: 'm1', content: 'one' })]
    const { unmount } = renderRoom()

    expect(hooks.markRead.mutate).toHaveBeenCalledTimes(1)
    expect(hooks.markRead.mutate).toHaveBeenCalledWith('c1')

    unmount()
    expect(hooks.markRead.mutate).toHaveBeenCalledTimes(1)
  })

  it('flushes a pending trailing mark when leaving the room', () => {
    hooks.messages.data = [msg({ id: 'm1', content: 'one' })]
    const { unmount, rerender } = renderRoom()
    expect(hooks.markRead.mutate).toHaveBeenCalledTimes(1)

    // A message streams in inside the throttle window: the trailing mark is
    // scheduled but has not fired.
    hooks.messages.data = [...hooks.messages.data, msg({ id: 'm2', content: 'two' })]
    rerender(makeUi())
    expect(hooks.markRead.mutate).toHaveBeenCalledTimes(1)

    // Leaving before the window elapses fires the pending mark instead of
    // dropping it, so the home card shows no stale unread.
    unmount()
    expect(hooks.markRead.mutate).toHaveBeenCalledTimes(2)
    expect(hooks.markRead.mutate).toHaveBeenLastCalledWith('c1')
  })
})

describe('RoomView editing', () => {
  function ownMessage() {
    hooks.messages.data = [msg({ id: 'm1', author_id: 'u1', content: 'original' })]
  }

  async function openEdit() {
    await userEvent.click(screen.getByRole('button', { name: 'Message actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))
    return screen.getByRole('textbox', { name: 'Edit message' })
  }

  it('saves a trimmed edit and closes the editor', async () => {
    ownMessage()
    const edit = vi.fn().mockResolvedValue(undefined)
    hooks.editMessage = { mutateAsync: edit, isPending: false }
    renderRoom()

    const field = await openEdit()
    fireEvent.change(field, { target: { value: '  revised text  ' } })
    await userEvent.click(screen.getByRole('button', { name: 'Save edit' }))

    await waitFor(() =>
      expect(edit).toHaveBeenCalledWith({ messageId: 'm1', content: 'revised text' }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Edit message' })).not.toBeInTheDocument(),
    )
  })

  it('does not save a blank edit and cancels back to the message', async () => {
    ownMessage()
    const edit = vi.fn().mockResolvedValue(undefined)
    hooks.editMessage = { mutateAsync: edit, isPending: false }
    renderRoom()

    const field = await openEdit()
    fireEvent.change(field, { target: { value: '   ' } })
    const save = screen.getByRole('button', { name: 'Save edit' })
    expect(save).toBeDisabled()
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true })
    expect(edit).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Cancel edit' }))
    expect(screen.queryByRole('textbox', { name: 'Edit message' })).not.toBeInTheDocument()
    expect(screen.getByText('original')).toBeInTheDocument()
  })

  it('disables Save edit while the mutation is pending', async () => {
    ownMessage()
    hooks.editMessage = { mutateAsync: vi.fn(), isPending: true }
    renderRoom()

    await openEdit()
    expect(screen.getByRole('button', { name: 'Save edit' })).toBeDisabled()
  })

  it('keeps the editor open with an error when the edit fails', async () => {
    ownMessage()
    hooks.editMessage = {
      mutateAsync: vi.fn().mockRejectedValue(new Error('edit boom')),
      isPending: false,
    }
    renderRoom()

    const field = await openEdit()
    fireEvent.change(field, { target: { value: 'revised' } })
    await userEvent.click(screen.getByRole('button', { name: 'Save edit' }))

    expect(await screen.findByText('edit boom')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Edit message' })).toBeInTheDocument()
  })
})

describe('RoomView failures and signal actions', () => {
  it('restores the draft and surfaces a failed send', async () => {
    hooks.send = {
      mutateAsync: vi.fn().mockRejectedValue(new Error('send boom')),
      isPending: false,
    }
    renderRoom()

    const input = screen.getByRole('combobox', { name: 'Message' })
    await userEvent.type(input, 'oops')
    await userEvent.keyboard('{Enter}')

    expect(await screen.findByText('send boom')).toBeInTheDocument()
    expect(input).toHaveValue('oops')
  })

  it('keeps the delete dialog open with an error when delete fails', async () => {
    hooks.messages.data = [msg({ id: 'm1', author_id: 'u1', content: 'my message' })]
    hooks.deleteMessage = {
      mutateAsync: vi.fn().mockRejectedValue(new Error('delete boom')),
      isPending: false,
    }
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Message actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete message?' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))

    expect(await within(dialog).findByText('delete boom')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Delete message?' })).toBeInTheDocument()
  })

  it('surfaces a failed Load earlier request', async () => {
    hooks.messages.data = [
      msg({ id: 'm1', created_at: '2026-01-01T10:00:00Z' }),
      msg({ id: 'm2', created_at: '2026-01-01T11:00:00Z' }),
      msg({ id: 'm3', created_at: '2026-01-01T12:00:00Z' }),
    ]
    hooks.loadEarlier = {
      mutateAsync: vi.fn().mockRejectedValue(new Error('history boom')),
      isPending: false,
    }
    renderRoom()

    await userEvent.click(await screen.findByRole('button', { name: 'Load earlier messages' }))
    expect(await screen.findByText('history boom')).toBeInTheDocument()
  })

  it('raises a signal from the room actions menu', async () => {
    const raise = vi.fn().mockResolvedValue(undefined)
    hooks.raise = { mutateAsync: raise, isPending: false }
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Raise a signal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Raise a signal' })
    const submit = within(dialog).getByRole('button', { name: 'Raise signal' })
    expect(submit).toBeDisabled()

    fireEvent.change(within(dialog).getByLabelText('What do you need help with?'), {
      target: { value: 'Need a hand moving' },
    })
    await userEvent.click(submit)

    await waitFor(() => expect(raise).toHaveBeenCalledWith('Need a hand moving'))
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Raise a signal' })).not.toBeInTheDocument(),
    )
  })

  it('keeps the signal dialog open with an error when raising fails', async () => {
    hooks.raise = {
      mutateAsync: vi.fn().mockRejectedValue(new Error('raise boom')),
      isPending: false,
    }
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Raise a signal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Raise a signal' })
    fireEvent.change(within(dialog).getByLabelText('What do you need help with?'), {
      target: { value: 'Need a hand' },
    })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Raise signal' }))

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('raise boom')
    expect(screen.getByRole('dialog', { name: 'Raise a signal' })).toBeInTheDocument()
  })
})

describe('RoomView reactions and live updates', () => {
  it('toggles a reaction with the message id and emoji', async () => {
    hooks.messages.data = [msg({ id: 'm1' })]
    renderRoom()

    await userEvent.click(screen.getByRole('button', { name: 'Add reaction' }))
    await userEvent.click(screen.getByRole('button', { name: 'Add 👍' }))

    expect(hooks.toggleReaction.mutateAsync).toHaveBeenCalledWith({
      messageId: 'm1',
      emoji: '👍',
    })
  })

  it('groups reaction counts and marks the viewer reaction as pressed', () => {
    hooks.messages.data = [msg({ id: 'm1' })]
    hooks.reactions.data = [
      { id: 'r1', message_id: 'm1', user_id: 'u2', emoji: '👍' },
      { id: 'r2', message_id: 'm1', user_id: 'u3', emoji: '👍' },
      { id: 'r3', message_id: 'm1', user_id: 'u1', emoji: '❤️' },
    ]
    renderRoom()

    const thumbs = screen.getByRole('button', { name: 'React 👍' })
    expect(thumbs).toHaveTextContent('2')
    expect(thumbs).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'React ❤️' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('renders a live arrival and its reaction without remounting', async () => {
    hooks.messages.data = [msg({ id: 'm1', content: 'first' })]
    const { rerender } = renderRoom()

    hooks.messages.data = [
      ...hooks.messages.data,
      msg({ id: 'm2', content: 'live arrival', created_at: '2026-01-01T10:05:00Z' }),
    ]
    hooks.reactions.data = [{ id: 'r1', message_id: 'm2', user_id: 'u2', emoji: '👍' }]
    rerender(makeUi())

    expect(screen.getByText('live arrival')).toBeInTheDocument()
    const reaction = await screen.findByRole('button', { name: 'React 👍' })
    expect(within(reaction).getByText('1')).toBeInTheDocument()
  })

  it('refetches reactions when an earlier page changes the oldest loaded message', async () => {
    hooks.messages.data = [
      msg({ id: 'm1', created_at: '2026-01-01T10:00:00Z' }),
      msg({ id: 'm2', created_at: '2026-01-01T11:00:00Z' }),
      msg({ id: 'm3', created_at: '2026-01-01T12:00:00Z' }),
    ]
    const { rerender } = renderRoom()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')

    hooks.messages.data = [
      msg({ id: 'm0', created_at: '2026-01-01T09:00:00Z' }),
      ...hooks.messages.data,
    ]
    rerender(makeUi())

    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cluster-reactions', 'c1'] }),
    )
  })

  it('shows the live reply count on a signal row', () => {
    hooks.signals.data = [signal({ id: 's1', prompt: 'Need a hand' })]
    hooks.signalReplyCounts.data = [{ signal_id: 's1', reply_count: 2 }]
    renderRoom()

    expect(screen.getByText('Need a hand')).toBeInTheDocument()
    expect(screen.getByText('2 replies')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Need a hand/ })).toHaveAttribute(
      'href',
      '/cluster/c1/signals/s1',
    )
  })
})
