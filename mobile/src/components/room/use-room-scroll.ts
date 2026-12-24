import { useCallback, useEffect, useRef, useState } from 'react'
import { Platform, type FlatList, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import type { Message } from '../../features/cluster'
import type { RoomRow } from './room-rows'

// Offset of the newest message in the inverted list. On iOS the keyboard space
// is a top contentInset, so the end sits at -contentInset.top and offset 0 is
// behind the keyboard. React Native clamps programmatic scrolls to that inset
// (scrollToOverflowEnabled is off), so any offset past it lands exactly on the
// end, whatever the keyboard height. Android emulates the inset by translating
// the content, which keeps the end at 0.
const NEWEST_OFFSET = Platform.OS === 'ios' ? -100_000 : 0

// Owns the inverted room list's position: whether the reader is pinned to
// the newest message, the "new messages" count while they read history, and
// the length baseline that tells live arrivals apart from prepended pages.
export function useRoomScroll(clusterId: string) {
  const [pinned, setPinned] = useState(true)
  const [newCount, setNewCount] = useState(0)
  const pinnedRef = useRef(true)
  const lastLenRef = useRef<number | null>(null)
  const listRef = useRef<FlatList<RoomRow> | null>(null)

  useEffect(() => {
    lastLenRef.current = null
    pinnedRef.current = true
    setPinned(true)
    setNewCount(0)
  }, [clusterId])

  const scrollToNewest = useCallback(() => {
    listRef.current?.scrollToOffset({ offset: NEWEST_OFFSET, animated: true })
  }, [])

  function scrollToLatest() {
    scrollToNewest()
    pinnedRef.current = true
    setPinned(true)
    setNewCount(0)
  }

  // A jump leaves the bottom: the new-message pill and the read marker
  // follow the user's actual position from here via onScroll.
  const unpin = useCallback(() => {
    pinnedRef.current = false
    setPinned(false)
  }, [])

  function onScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentInset } = e.nativeEvent
    // Distance from the end: the inset is the keyboard space on iOS and always
    // 0 on Android.
    const nearBottom = contentOffset.y + contentInset.top < 96
    pinnedRef.current = nearBottom
    setPinned(nearBottom)
    if (nearBottom) setNewCount(0)
  }

  return { pinned, pinnedRef, newCount, setNewCount, lastLenRef, listRef, scrollToNewest, scrollToLatest, unpin, onScroll }
}

export type RoomScroll = ReturnType<typeof useRoomScroll>

// Follow live arrivals while pinned; count other members' arrivals while the
// reader is scrolled up. Called after the history hook so a deep-link jump in
// the same commit still reads the previous length baseline.
export function useFollowArrivals(scroll: RoomScroll, messages: readonly Message[] | undefined, userId: string | null) {
  const { lastLenRef, pinnedRef, scrollToNewest, setNewCount } = scroll
  useEffect(() => {
    const list = messages
    if (!list || list.length === 0) return
    const len = list.length
    const prev = lastLenRef.current
    lastLenRef.current = len
    if (prev === null) return
    if (len > prev) {
      if (pinnedRef.current) {
        scrollToNewest()
      } else {
        // Own sends are not arrivals. A batch can mix both, so count only the
        // messages written by other members.
        const incoming = list.slice(prev).filter((m) => m.author_id !== userId).length
        if (incoming > 0) setNewCount((c) => c + incoming)
      }
    }
  }, [messages, userId, lastLenRef, pinnedRef, scrollToNewest, setNewCount])
}
