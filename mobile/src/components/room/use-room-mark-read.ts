import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { useMarkClusterRead } from '../../features/notifications'

type Options = {
  clusterId: string
  signedIn: boolean
  pinned: boolean
  pinnedRef: RefObject<boolean>
  messages: unknown
  onBackground: () => void
}

// Throttle: advance the room's read marker at most every 5s while the screen
// is focused and the member is pinned to the newest messages. Leaving the
// screen or backgrounding the app flushes, so unread clears even when the
// room is left before the trailing timer fires.
export function useRoomMarkRead({ clusterId, signedIn, pinned, pinnedRef, messages, onBackground }: Options) {
  const markRead = useMarkClusterRead()
  const [focused, setFocused] = useState(false)
  const markReadTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastMarkAt = useRef(0)
  const pendingMarkRef = useRef(false)
  const markRoomRead = markRead.mutate
  const clearMarkTimer = useCallback(() => {
    if (markReadTimer.current) {
      clearTimeout(markReadTimer.current)
      markReadTimer.current = null
    }
  }, [])
  const fireMark = useCallback(
    (id: string) => {
      lastMarkAt.current = Date.now()
      pendingMarkRef.current = false
      markRoomRead(id)
    },
    [markRoomRead],
  )
  useEffect(() => {
    if (!focused || !pinned || !clusterId || !signedIn) return
    if (Date.now() - lastMarkAt.current >= 5_000) {
      clearMarkTimer()
      fireMark(clusterId)
      return
    }
    clearMarkTimer()
    pendingMarkRef.current = true
    markReadTimer.current = setTimeout(() => {
      markReadTimer.current = null
      fireMark(clusterId)
    }, 5_000)
    return () => {
      clearMarkTimer()
    }
  }, [focused, pinned, clusterId, messages, markRead, signedIn, fireMark, clearMarkTimer])

  // Leaving the screen fires a pending trailing mark instead of dropping it:
  // pinned means the new messages were on screen, so they count as read.
  // Scrolled-up readers keep their unread, which the room clears on return.
  const flushPendingMark = useCallback(() => {
    if (!pendingMarkRef.current || !pinnedRef.current || !clusterId || !signedIn) return
    clearMarkTimer()
    fireMark(clusterId)
  }, [clusterId, signedIn, pinnedRef, fireMark, clearMarkTimer])

  // Flush the read marker when backgrounded while pinned (never when
  // scrolled up reading history). The foreground catch-up lives in
  // useClusterChannel, which pulls the missed window for the cluster.
  useEffect(() => {
    if (!focused || !clusterId) return
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        onBackground()
        if (!pinned || !signedIn) return
        clearMarkTimer()
        fireMark(clusterId)
      }
    })
    return () => sub.remove()
  }, [focused, pinned, clusterId, signedIn, fireMark, clearMarkTimer, onBackground])

  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      return () => {
        flushPendingMark()
        setFocused(false)
      }
    }, [flushPendingMark]),
  )
}
