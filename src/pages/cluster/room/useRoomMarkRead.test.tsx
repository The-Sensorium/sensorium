import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useRoomMarkRead } from './useRoomMarkRead'

const markSpy = vi.hoisted(() => vi.fn(async (_clusterId: string) => {}))

// A real mutation on purpose: its result object changes on every status update,
// which is what used to re-trigger the mark.
vi.mock('../../../features/notifications', async () => {
  const { useMutation } = await import('@tanstack/react-query')
  return { useMarkClusterRead: () => useMutation({ mutationFn: markSpy }) }
})

const FIRST = [{ id: 'm1' }]
const SECOND = [{ id: 'm1' }, { id: 'm2' }]

function renderMarkRead() {
  const queryClient = new QueryClient()
  const pinnedRef = { current: true }
  return renderHook(
    ({ messages }: { messages: unknown }) => useRoomMarkRead('c1', true, pinnedRef, messages),
    {
      initialProps: { messages: FIRST },
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    },
  )
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe('useRoomMarkRead', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    markSpy.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('marks an idle room read once', async () => {
    renderMarkRead()
    await advance(60_000)
    expect(markSpy).toHaveBeenCalledTimes(1)
  })

  it('marks once more when messages arrive inside the throttle window', async () => {
    const { rerender } = renderMarkRead()
    await advance(1_000)
    rerender({ messages: SECOND })
    await advance(1_000)
    expect(markSpy).toHaveBeenCalledTimes(1)
    await advance(60_000)
    expect(markSpy).toHaveBeenCalledTimes(2)
  })

  it('marks right away when messages arrive after the throttle window', async () => {
    const { rerender } = renderMarkRead()
    await advance(10_000)
    rerender({ messages: SECOND })
    await advance(0)
    expect(markSpy).toHaveBeenCalledTimes(2)
  })
})
