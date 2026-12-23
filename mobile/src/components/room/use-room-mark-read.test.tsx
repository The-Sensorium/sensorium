// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRoomMarkRead } from './use-room-mark-read'

const markSpy = vi.hoisted(() => vi.fn(async (_clusterId: string) => {}))

// A real mutation on purpose: its result object changes on every status update,
// which is what used to re-trigger the mark.
vi.mock('../../features/notifications', async () => {
  const { useMutation } = await import('@tanstack/react-query')
  return { useMarkClusterRead: () => useMutation({ mutationFn: markSpy }) }
})
vi.mock('react-native', () => ({
  AppState: { addEventListener: () => ({ remove: () => {} }) },
}))
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react')
  return { useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]) }
})

const FIRST = [{ id: 'm1' }]
const SECOND = [{ id: 'm1' }, { id: 'm2' }]
const pinnedRef = { current: true }
const onBackground = () => {}

function Room({ messages }: { messages: unknown }) {
  useRoomMarkRead({ clusterId: 'c1', signedIn: true, pinned: true, pinnedRef, messages, onBackground })
  return null
}

let root: Root
let queryClient: QueryClient

const render = (messages: unknown) =>
  act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <Room messages={messages} />
      </QueryClientProvider>,
    ),
  )

const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })

describe('useRoomMarkRead', () => {
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.useFakeTimers()
    markSpy.mockClear()
    queryClient = new QueryClient()
    root = createRoot(document.createElement('div'))
  })

  afterEach(async () => {
    await act(async () => root.unmount())
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('marks an idle room read once', async () => {
    await render(FIRST)
    await advance(60_000)
    expect(markSpy).toHaveBeenCalledTimes(1)
  })

  it('marks once more when messages arrive inside the throttle window', async () => {
    await render(FIRST)
    await advance(1_000)
    await render(SECOND)
    await advance(1_000)
    expect(markSpy).toHaveBeenCalledTimes(1)
    await advance(60_000)
    expect(markSpy).toHaveBeenCalledTimes(2)
  })

  it('marks right away when messages arrive after the throttle window', async () => {
    await render(FIRST)
    await advance(10_000)
    await render(SECOND)
    await advance(0)
    expect(markSpy).toHaveBeenCalledTimes(2)
  })
})
