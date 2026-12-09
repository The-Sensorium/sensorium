import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import { requireSupabase } from '../../../lib/supabase'
import {
  asError,
  initialMockResult,
  makeSupabaseClient,
  type MockSupabaseResult,
} from '../../../test/supabase-client'
import { useLoadEarlierMessages, type Message } from '../../../features/cluster'
import type { TimelineItem } from '../../../lib/room-timeline'
import { useRoomHistory } from './useRoomHistory'
import type { RoomScroll } from './useRoomScroll'

const cluster = vi.hoisted(() => ({
  pageSize: 100,
  mutateAsync: vi.fn<() => Promise<{ added: number; hasMore: boolean }>>(),
  isPending: false,
}))

const router = vi.hoisted(() => ({
  searchParams: new URLSearchParams(),
  setSearchParams: vi.fn(),
}))

vi.mock('../../../features/cluster', () => ({
  CHAT_PAGE_SIZE: cluster.pageSize,
  useLoadEarlierMessages: vi.fn(() => ({
    mutateAsync: cluster.mutateAsync,
    isPending: cluster.isPending,
  })),
}))

vi.mock('react-router', () => ({
  useSearchParams: () => [router.searchParams, router.setSearchParams],
}))

vi.mock('../../../lib/supabase', () => ({ requireSupabase: vi.fn() }))

const requireSupabaseMock = vi.mocked(requireSupabase)
let mockResult: { value: MockSupabaseResult }
let queryClient: QueryClient

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
}

function wrapper({ children }: { children?: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

function msg(id: string, createdAt = '2026-01-01T00:00:00Z', overrides: Partial<Message> = {}): Message {
  return {
    id,
    cluster_id: 'c1',
    author_id: 'u2',
    content: `message ${id}`,
    created_at: createdAt,
    deleted_at: null,
    edited_at: null,
    image_url: null,
    audio_url: null,
    audio_duration_sec: null,
    audio_mime: null,
    audio_waveform: null,
    moderation_status: 'approved',
    reply_to_id: null,
    ...overrides,
  }
}

function timelineOf(messages: Message[]): TimelineItem[] {
  return messages.map((data) => ({ kind: 'message' as const, data }))
}

function makeScroll(overrides: Partial<RoomScroll> = {}): RoomScroll {
  return {
    pinned: true,
    pinnedRef: { current: true },
    newCount: 0,
    endRef: { current: null },
    scrollRef: { current: null },
    lastLenRef: { current: null },
    scrollToEnd: vi.fn(),
    jumpToLatest: vi.fn(),
    unpin: vi.fn(),
    ...overrides,
  } as unknown as RoomScroll
}

type HistoryOptions = {
  clusterId: string
  messages: { data: Message[] | undefined; isLoading: boolean; isFetching: boolean }
  timeline: TimelineItem[]
  replyById: Map<string, Message>
  scroll: RoomScroll
  setError: Dispatch<SetStateAction<string | null>>
}

function renderHistory(
  overrides: Partial<HistoryOptions> & { data?: Message[] } = {},
) {
  const { data, ...rest } = overrides
  const setError = rest.setError ?? (vi.fn() as Dispatch<SetStateAction<string | null>>)
  const scroll = rest.scroll ?? makeScroll()
  const initialProps: HistoryOptions = {
    clusterId: 'c1',
    messages: { data: data ?? [], isLoading: false, isFetching: false },
    timeline: timelineOf(data ?? []),
    replyById: new Map<string, Message>(),
    ...rest,
    scroll,
    setError,
  }
  const view = renderHook((props: HistoryOptions) => useRoomHistory(props), {
    wrapper,
    initialProps,
  })
  return { ...view, scroll, setError, initialProps }
}

function scrollIntoViewStub() {
  Element.prototype.scrollIntoView = vi.fn()
}

beforeEach(() => {
  queryClient = makeQueryClient()
  mockResult = initialMockResult()
  requireSupabaseMock.mockReset()
  requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
  cluster.pageSize = 100
  cluster.isPending = false
  cluster.mutateAsync.mockReset()
  cluster.mutateAsync.mockResolvedValue({ added: 0, hasMore: false })
  vi.mocked(useLoadEarlierMessages).mockImplementation(() => ({
    mutateAsync: cluster.mutateAsync,
    isPending: cluster.isPending,
  }) as never)
  router.searchParams = new URLSearchParams()
  router.setSearchParams.mockReset()
  window.scrollTo = vi.fn()
  scrollIntoViewStub()
})

describe('useRoomHistory pagination', () => {
  it('starts with no earlier history and nothing pending', () => {
    const { result } = renderHistory()
    expect(result.current.hasMore).toBe(false)
    expect(result.current.loadingEarlier).toBe(false)
    expect(result.current.jumpHighlightId).toBeNull()
    expect(typeof result.current.loadEarlier).toBe('function')
    expect(typeof result.current.jumpToReply).toBe('function')
  })

  it('offers earlier history once a full page is loaded', async () => {
    const page = Array.from({ length: 100 }, (_, i) => msg(`m${i}`))
    const { result } = renderHistory({ data: page })
    await waitFor(() => expect(result.current.hasMore).toBe(true))
  })

  it('keeps history hidden for a short first page', async () => {
    const { result } = renderHistory({ data: [msg('m1')] })
    await act(async () => {})
    expect(result.current.hasMore).toBe(false)
  })

  it('loads an earlier page, updates the baseline, and keeps hasMore', async () => {
    cluster.mutateAsync.mockResolvedValue({ added: 3, hasMore: true })
    const { result, setError, scroll } = renderHistory({
      data: Array.from({ length: 100 }, (_, i) => msg(`m${i}`)),
    })
    await waitFor(() => expect(result.current.hasMore).toBe(true))

    await act(async () => {
      result.current.loadEarlier()
    })
    await waitFor(() => expect(cluster.mutateAsync).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(result.current.hasMore).toBe(true))
    expect(setError).toHaveBeenCalledWith(null)
    expect(scroll.lastLenRef.current).toBe(103)
  })

  it('hides hasMore once the last page comes back partial', async () => {
    cluster.mutateAsync.mockResolvedValue({ added: 1, hasMore: false })
    const firstPage = Array.from({ length: 100 }, (_, i) => msg(`m${i}`))
    const { result, rerender, initialProps } = renderHistory({ data: firstPage })
    await waitFor(() => expect(result.current.hasMore).toBe(true))

    await act(async () => {
      result.current.loadEarlier()
    })
    await waitFor(() => expect(result.current.hasMore).toBe(false))

    rerender({
      ...initialProps,
      messages: {
        ...initialProps.messages,
        data: Array.from({ length: 150 }, (_, i) => msg(`n${i}`)),
      },
    })
    await act(async () => {})
    expect(result.current.hasMore).toBe(false)
  })

  it('surfaces a paging failure through setError', async () => {
    cluster.mutateAsync.mockRejectedValue(new Error('page failed'))
    const { result, setError, scroll } = renderHistory({ data: [msg('m1')] })

    await act(async () => {
      result.current.loadEarlier()
    })
    await waitFor(() => expect(setError).toHaveBeenCalledWith('page failed'))
    expect(scroll.lastLenRef.current).toBeNull()
  })

  it('dedupes an overlapping earlier page through the shared supabase stub', async () => {
    const actual = await vi.importActual<typeof import('../../../features/cluster')>(
      '../../../features/cluster',
    )
    vi.mocked(useLoadEarlierMessages).mockImplementation(actual.useLoadEarlierMessages)
    const cached = [msg('m2', '2026-01-01T00:00:02Z'), msg('m3', '2026-01-01T00:00:03Z')]
    queryClient.setQueryData(['cluster-messages', 'c1'], cached)
    mockResult.value = {
      data: [msg('m1', '2026-01-01T00:00:01Z'), msg('m2', '2026-01-01T00:00:02Z')],
      error: null,
    }
    const { result, scroll } = renderHistory({ data: cached })

    await act(async () => {
      result.current.loadEarlier()
    })
    await waitFor(() =>
      expect(queryClient.getQueryData<Message[]>(['cluster-messages', 'c1'])).toHaveLength(3),
    )
    const ids = queryClient
      .getQueryData<Message[]>(['cluster-messages', 'c1'])!
      .map((m) => m.id)
    expect(ids).toEqual(['m1', 'm2', 'm3'])
    expect(scroll.lastLenRef.current).toBe(3)
    const client = requireSupabaseMock.mock.results[0].value
    expect(client.from('messages').lte).toHaveBeenCalledWith('created_at', '2026-01-01T00:00:02Z')
  })

  it('reports a supabase read failure without touching the baseline', async () => {
    const actual = await vi.importActual<typeof import('../../../features/cluster')>(
      '../../../features/cluster',
    )
    vi.mocked(useLoadEarlierMessages).mockImplementation(actual.useLoadEarlierMessages)
    const cached = [msg('m1')]
    queryClient.setQueryData(['cluster-messages', 'c1'], cached)
    mockResult.value = asError('read denied')
    const { result, setError, scroll } = renderHistory({ data: cached })

    await act(async () => {
      result.current.loadEarlier()
    })
    await waitFor(() => expect(setError).toHaveBeenCalledWith('read denied'))
    expect(scroll.lastLenRef.current).toBeNull()
  })
})

describe('useRoomHistory reactions', () => {
  it('refetches reactions only when the oldest loaded message changes', async () => {
    const oldest = msg('m1', '2026-01-01T00:00:01Z')
    const newer = msg('m2', '2026-01-01T00:00:02Z')
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result, rerender, initialProps } = renderHistory({ data: [oldest, newer] })

    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-reactions', 'c1'] }),
    )

    spy.mockClear()
    rerender({
      ...initialProps,
      messages: { ...initialProps.messages, data: [oldest, newer, msg('m3')] },
    })
    await act(async () => {})
    expect(spy).not.toHaveBeenCalled()

    rerender({
      ...initialProps,
      messages: { ...initialProps.messages, data: [msg('m0'), oldest, newer] },
    })
    await waitFor(() =>
      expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-reactions', 'c1'] }),
    )
    expect(result.current.hasMore).toBe(false)
  })
})

describe('useRoomHistory jumps', () => {
  it('scrolls to a loaded message and flashes the highlight', () => {
    const target = msg('m1')
    const el = document.createElement('div')
    el.id = 'message-m1'
    document.body.appendChild(el)
    const { result, scroll } = renderHistory({
      data: [target],
      timeline: timelineOf([target]),
    })

    act(() => {
      result.current.jumpToReply('m1')
    })
    expect(scroll.unpin).toHaveBeenCalledTimes(1)
    expect(el.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })
    expect(result.current.jumpHighlightId).toBe('m1')
    el.remove()
  })

  it('reports a parent that is deleted or unknown', () => {
    const { result, setError } = renderHistory()
    act(() => {
      result.current.jumpToReply('gone')
    })
    expect(setError).toHaveBeenCalledWith('That message is no longer available.')
  })

  it('reports a jump that starts while a page is already loading', () => {
    cluster.isPending = true
    const { result, setError } = renderHistory({
      replyById: new Map([['p1', msg('p1')]]),
    })
    act(() => {
      result.current.jumpToReply('p1')
    })
    expect(setError).toHaveBeenCalledWith('That message is still loading. Try again in a moment.')
  })

  it('reports a parent older than the reachable history', async () => {
    cluster.mutateAsync.mockResolvedValue({ added: 0, hasMore: false })
    const { result, setError } = renderHistory({
      replyById: new Map([['p1', msg('p1')]]),
    })

    await act(async () => {
      result.current.jumpToReply('p1')
    })
    await waitFor(() =>
      expect(setError).toHaveBeenCalledWith('Could not find that message. It may be very old.'),
    )
    expect(cluster.mutateAsync).toHaveBeenCalledTimes(1)
  })

  it('scrolls once a paged-in parent reaches the timeline', async () => {
    const parent = msg('p1')
    cluster.mutateAsync.mockImplementation(async () => {
      queryClient.setQueryData(['cluster-messages', 'c1'], [parent])
      return { added: 1, hasMore: false }
    })
    const { result, rerender, initialProps, scroll } = renderHistory({
      replyById: new Map([['p1', parent]]),
    })
    const el = document.createElement('div')
    el.id = 'message-p1'
    document.body.appendChild(el)

    await act(async () => {
      result.current.jumpToReply('p1')
    })
    await waitFor(() => expect(cluster.mutateAsync).toHaveBeenCalled())

    rerender({ ...initialProps, timeline: timelineOf([parent]) })
    await waitFor(() => expect(scroll.unpin).toHaveBeenCalledTimes(1))
    expect(el.scrollIntoView).toHaveBeenCalled()
    expect(result.current.jumpHighlightId).toBe('p1')
    el.remove()
  })
})

describe('useRoomHistory deep links', () => {
  it('consumes the message param and scrolls to the target', () => {
    const target = msg('m5')
    router.searchParams = new URLSearchParams('message=m5')
    const el = document.createElement('div')
    el.id = 'message-m5'
    document.body.appendChild(el)
    const { result, setError } = renderHistory({
      data: [target],
      timeline: timelineOf([target]),
    })

    expect(router.setSearchParams).toHaveBeenCalledTimes(1)
    const next = router.setSearchParams.mock.calls[0][0] as URLSearchParams
    expect(next.get('message')).toBeNull()
    expect(router.setSearchParams.mock.calls[0][1]).toEqual({ replace: true })
    expect(el.scrollIntoView).toHaveBeenCalled()
    expect(result.current.jumpHighlightId).toBe('m5')
    expect(setError).toHaveBeenCalledWith(expect.any(Function))
    el.remove()
  })

  it('does not consume the param while messages are still loading', () => {
    router.searchParams = new URLSearchParams('message=m5')
    renderHistory({
      messages: { data: [], isLoading: true, isFetching: true },
    })
    expect(router.setSearchParams).not.toHaveBeenCalled()
  })

  it('reports a known but deleted deep-link target', () => {
    router.searchParams = new URLSearchParams('message=m5')
    const deleted = msg('m5', '2026-01-01T00:00:00Z', { deleted_at: '2026-01-02T00:00:00Z' })
    const { setError } = renderHistory({
      replyById: new Map([['m5', deleted]]),
    })
    expect(router.setSearchParams).toHaveBeenCalledTimes(1)
    expect(setError).toHaveBeenCalledWith('That message is no longer available.')
  })

  it('reports a deep link that arrives while a page is loading', () => {
    router.searchParams = new URLSearchParams('message=m9')
    cluster.isPending = true
    const { setError } = renderHistory()
    expect(setError).toHaveBeenCalledWith('That message is still loading. Try again in a moment.')
  })

  it('resets paging state when switching clusters', async () => {
    const { result, rerender, initialProps } = renderHistory({
      data: Array.from({ length: 100 }, (_, i) => msg(`m${i}`)),
    })
    await waitFor(() => expect(result.current.hasMore).toBe(true))

    rerender({
      ...initialProps,
      clusterId: 'c2',
      messages: { ...initialProps.messages, data: [msg('n1')] },
      timeline: timelineOf([msg('n1')]),
    })
    await waitFor(() => expect(result.current.hasMore).toBe(false))
    expect(result.current.jumpHighlightId).toBeNull()
  })
})
