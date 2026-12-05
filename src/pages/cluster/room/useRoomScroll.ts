import { useCallback, useEffect, useRef, useState } from 'react'
import type { Message } from '../../../features/cluster'

// Owns the timeline scroll surface: whether the reader is pinned to the
// newest message, the "new messages" count while they read history, and the
// length baseline that tells live arrivals apart from prepended pages.
export function useRoomScroll(clusterId: string, messages: readonly Message[] | undefined, userId: string | null) {
  const [pinned, setPinned] = useState(true)
  const [newCount, setNewCount] = useState(0)
  const endRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const pinnedRef = useRef(true)
  const lastLenRef = useRef<number | null>(null)

  function scrollToEnd() {
    endRef.current?.scrollIntoView({ block: 'end' })
  }

  function jumpToLatest() {
    scrollToEnd()
    pinnedRef.current = true
    setPinned(true)
    setNewCount(0)
  }

  // A jump leaves the bottom: the new-message pill and the read marker follow
  // the user's actual position from here via the scroll handlers.
  const unpin = useCallback(() => {
    pinnedRef.current = false
    setPinned(false)
  }, [])

  // Reset scroll/count state when switching clusters without unmounting.
  useEffect(() => {
    lastLenRef.current = null
    pinnedRef.current = true
    setPinned(true)
    setNewCount(0)
  }, [clusterId])

  // Auto-follow the newest message while the user is near the bottom. Once they
  // scroll up to read, stop following and count what arrives instead. The room
  // is a fixed-height band on every screen size, so the timeline always scrolls
  // inside its container. Read whichever surface is actually scrollable.
  useEffect(() => {
    const container = scrollRef.current
    function onScroll() {
      const el = container
      const containerScrollable = el ? el.scrollHeight - el.clientHeight > 1 : false
      const distanceFromBottom =
        containerScrollable && el
          ? el.scrollHeight - el.scrollTop - el.clientHeight
          : document.documentElement.scrollHeight - window.scrollY - window.innerHeight
      const nearBottom = distanceFromBottom < 96
      pinnedRef.current = nearBottom
      setPinned(nearBottom)
      if (nearBottom) setNewCount(0)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    container?.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => {
      window.removeEventListener('scroll', onScroll)
      container?.removeEventListener('scroll', onScroll)
    }
  }, [])

  useEffect(() => {
    const list = messages
    if (!list || list.length === 0) return
    const len = list.length
    const prev = lastLenRef.current
    lastLenRef.current = len
    if (prev === null) {
      scrollToEnd()
      return
    }
    if (len > prev) {
      if (pinnedRef.current) {
        scrollToEnd()
      } else {
        // Own sends are not arrivals. A batch can mix both, so count only the
        // messages written by other members.
        const incoming = list.slice(prev).filter((m) => m.author_id !== userId).length
        if (incoming > 0) setNewCount((count) => count + incoming)
      }
    }
  }, [messages, userId])

  return { pinned, pinnedRef, newCount, endRef, scrollRef, lastLenRef, scrollToEnd, jumpToLatest, unpin }
}

export type RoomScroll = ReturnType<typeof useRoomScroll>
