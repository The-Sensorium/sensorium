// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Message } from '../../features/cluster'
import type { RoomScroll } from './use-room-scroll'

const platform = vi.hoisted(() => ({ OS: 'ios' }))
vi.mock('react-native', () => ({ Platform: platform }))

const KEYBOARD_INSET = 300
const scrollToOffset = vi.fn()
const FIRST = [{ id: 'm1', author_id: 'other' }] as Message[]
const SECOND = [...FIRST, { id: 'm2', author_id: 'other' }] as Message[]

let root: Root
let scroll: RoomScroll

async function mountRoom(os: 'ios' | 'android') {
  platform.OS = os
  vi.resetModules()
  const { useFollowArrivals, useRoomScroll } = await import('./use-room-scroll')
  function Room({ messages }: { messages: Message[] }) {
    scroll = useRoomScroll('c1')
    scroll.listRef.current = { scrollToOffset } as unknown as typeof scroll.listRef.current
    useFollowArrivals(scroll, messages, 'me')
    return null
  }
  return (messages: Message[]) => act(async () => root.render(<Room messages={messages} />))
}

const scrollEvent = (y: number, insetTop: number) =>
  act(async () =>
    scroll.onScroll({
      nativeEvent: { contentOffset: { x: 0, y }, contentInset: { top: insetTop, bottom: 0, left: 0, right: 0 } },
    } as Parameters<RoomScroll['onScroll']>[0]),
  )

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  scrollToOffset.mockClear()
  root = createRoot(document.createElement('div'))
})
afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

describe('useRoomScroll', () => {
  it('scrolls past the keyboard inset on iOS so the native clamp lands on the newest message', async () => {
    const render = await mountRoom('ios')
    await render(FIRST)
    scroll.scrollToNewest()
    expect(scrollToOffset.mock.calls[0][0].offset).toBeLessThan(-2000)
  })

  it('scrolls to 0 on Android, where the end does not move with the keyboard', async () => {
    const render = await mountRoom('android')
    await render(FIRST)
    scroll.scrollToNewest()
    expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: true })
  })

  it('follows arrivals while resting at the end with the keyboard open', async () => {
    const render = await mountRoom('ios')
    await render(FIRST)
    await scrollEvent(-KEYBOARD_INSET, KEYBOARD_INSET)
    await render(SECOND)
    expect(scroll.pinned).toBe(true)
    expect(scrollToOffset).toHaveBeenCalledTimes(1)
  })

  it('counts arrivals instead of scrolling when reading history with the keyboard open', async () => {
    const render = await mountRoom('ios')
    await render(FIRST)
    await scrollEvent(0, KEYBOARD_INSET)
    await render(SECOND)
    expect(scroll.pinned).toBe(false)
    expect(scroll.newCount).toBe(1)
    expect(scrollToOffset).not.toHaveBeenCalled()
  })
})
