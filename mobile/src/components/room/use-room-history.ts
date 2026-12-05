import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { FlatListProps } from 'react-native'
import { router } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { CHAT_PAGE_SIZE, useLoadEarlierMessages, type Message } from '../../features/cluster'
import { toErrorMessage } from '../../lib/error'
import type { RoomRow } from './room-rows'
import type { RoomScroll } from './use-room-scroll'

// Errors set only by the reply/deep-link jump flow. A successful jump clears
// these so a stale jump failure does not stick, but never wipes unrelated
// banner errors (reactions, edits, sends). The constants are shared between
// the setters and the set so a copy edit cannot silently break the clearing.
const JUMP_TOO_OLD = 'Could not find that message. It may be very old.'
const JUMP_UNAVAILABLE = 'That message is no longer available.'
const JUMP_LOADING = 'That message is still loading. Try again in a moment.'
const JUMP_ERRORS = new Set([JUMP_TOO_OLD, JUMP_UNAVAILABLE, JUMP_LOADING])

type Options = {
  clusterId: string
  authedClusterId: string | null
  messages: { data: Message[] | undefined; isLoading: boolean; isFetching: boolean }
  rows: RoomRow[]
  replyById: Map<string, Message>
  deepLinkMessageId: string | undefined
  scroll: RoomScroll
  setError: Dispatch<SetStateAction<string | null>>
}

// Earlier pages and jumps to a message (reply parents and notification deep
// links) that may need paging back before the list can scroll to it.
export function useRoomHistory({
  clusterId,
  authedClusterId,
  messages,
  rows,
  replyById,
  deepLinkMessageId,
  scroll,
  setError,
}: Options) {
  const queryClient = useQueryClient()
  const loadEarlier = useLoadEarlierMessages(authedClusterId)
  const { lastLenRef, listRef, unpin } = scroll

  const [hasMore, setHasMore] = useState(false)
  const exhaustedRef = useRef(false)
  const prevOldestIdRef = useRef<string | null>(null)
  const [jumpHighlightId, setJumpHighlightId] = useState<string | null>(null)
  const [pendingJumpId, setPendingJumpId] = useState<string | null>(null)
  const jumpInFlight = useRef(false)
  const jumpRetryCount = useRef(0)
  const jumpTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const jumpRetryTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Exact text of a jump-flow failure that is not one of the fixed strings
  // above (a network error while paging back). Lets a later successful jump
  // clear exactly that banner without touching unrelated errors, even when
  // the text collides with a manual "Load earlier" failure.
  const jumpFailureRef = useRef<string | null>(null)

  useEffect(() => {
    exhaustedRef.current = false
    setHasMore(false)
    prevOldestIdRef.current = null
    setJumpHighlightId(null)
    setPendingJumpId(null)
    jumpInFlight.current = false
    jumpFailureRef.current = null
    if (jumpTimer.current) {
      clearTimeout(jumpTimer.current)
      jumpTimer.current = null
    }
    if (jumpRetryTimer.current) {
      clearTimeout(jumpRetryTimer.current)
      jumpRetryTimer.current = null
    }
  }, [clusterId])

  // Leaving the room must not fire a highlight or a scroll retry against an
  // unmounted list.
  useEffect(() => {
    const highlight = jumpTimer
    const retry = jumpRetryTimer
    return () => {
      if (highlight.current) clearTimeout(highlight.current)
      if (retry.current) clearTimeout(retry.current)
    }
  }, [])

  const clearJumpError = useCallback(() => {
    const failure = jumpFailureRef.current
    jumpFailureRef.current = null
    setError((prev) =>
      prev !== null && (JUMP_ERRORS.has(prev) || prev === failure) ? null : prev,
    )
  }, [setError])

  const flashJumpHighlight = useCallback((messageId: string) => {
    setJumpHighlightId(messageId)
    if (jumpTimer.current) clearTimeout(jumpTimer.current)
    jumpTimer.current = setTimeout(() => {
      jumpTimer.current = null
      setJumpHighlightId(null)
    }, 1600)
  }, [])

  const scrollToRowIndex = useCallback(
    (index: number, messageId: string) => {
      // A stale scrollToIndexFailed retry must not hijack a newer jump.
      if (jumpRetryTimer.current) {
        clearTimeout(jumpRetryTimer.current)
        jumpRetryTimer.current = null
      }
      unpin()
      jumpRetryCount.current = 0
      listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 })
      flashJumpHighlight(messageId)
    },
    [unpin, listRef, flashJumpHighlight],
  )

  // Variable-height rows without getItemLayout: land near the target so it
  // renders, then retry the exact jump once.
  const onScrollToIndexFailed: NonNullable<FlatListProps<RoomRow>['onScrollToIndexFailed']> = (info) => {
    listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true })
    if (jumpRetryCount.current < 1) {
      jumpRetryCount.current += 1
      if (jumpRetryTimer.current) clearTimeout(jumpRetryTimer.current)
      jumpRetryTimer.current = setTimeout(() => {
        jumpRetryTimer.current = null
        listRef.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.5 })
      }, 350)
    }
  }

  async function pageBackToParent(parentId: string, key: ['cluster-messages', string]) {
    // The parent is older than the loaded window. Page backwards (bounded)
    // until it renders; the pendingJumpId effect below scrolls once it does.
    try {
      for (let i = 0; i < 5; i++) {
        const msgs = queryClient.getQueryData<Message[]>(key) ?? []
        if (msgs.some((m) => m.id === parentId && !m.deleted_at)) return
        // Baseline before the fetch: prefer the tracked ref so a live message
        // arriving mid-fetch still counts as new (added excludes live rows).
        const before =
          lastLenRef.current ?? queryClient.getQueryData<Message[]>(key)?.length ?? 0
        const result = await loadEarlier.mutateAsync()
        lastLenRef.current = before + result.added
        if (!result.hasMore) {
          exhaustedRef.current = true
          setHasMore(false)
          break
        }
        if (result.added === 0) break
      }
      // A realtime arrival may have delivered the target while the last page
      // was in flight (the pending effect already scrolled to it). Re-check
      // before failing so success is never clobbered by a stale error.
      const latest = queryClient.getQueryData<Message[]>(key) ?? []
      if (latest.some((m) => m.id === parentId && !m.deleted_at)) return
      setPendingJumpId((cur) => (cur === parentId ? null : cur))
      setError(JUMP_TOO_OLD)
    } catch (e) {
      setPendingJumpId((cur) => (cur === parentId ? null : cur))
      const message = toErrorMessage(e, 'Could not load earlier messages.')
      jumpFailureRef.current = message
      setError(message)
    } finally {
      jumpInFlight.current = false
    }
  }

  function jumpToReply(parentId: string) {
    if (jumpInFlight.current) return
    const index = rows.findIndex((r) => r.key === parentId)
    if (index !== -1) {
      clearJumpError()
      scrollToRowIndex(index, parentId)
      return
    }
    // Outside the loaded window: only page back for a parent we know exists
    // (a rendered preview). Anything else is deleted or unavailable.
    if (loadEarlier.isPending) {
      setError(JUMP_LOADING)
      return
    }
    const known = replyById.get(parentId)
    if (!known || known.deleted_at || !clusterId) {
      setError(JUMP_UNAVAILABLE)
      return
    }
    jumpInFlight.current = true
    clearJumpError()
    setPendingJumpId(parentId)
    void pageBackToParent(parentId, ['cluster-messages', clusterId])
  }

  // Ref mirror so the notification deep-link effect can page back without
  // listing the per-render function in its deps (the consume-once ref guards
  // re-runs).
  const pageBackRef = useRef(pageBackToParent)
  pageBackRef.current = pageBackToParent

  // A jump whose parent paged in afterwards: scroll once it renders.
  useEffect(() => {
    if (!pendingJumpId) return
    const index = rows.findIndex((r) => r.key === pendingJumpId)
    if (index === -1) return
    setPendingJumpId(null)
    jumpInFlight.current = false
    clearJumpError()
    scrollToRowIndex(index, pendingJumpId)
  }, [rows, pendingJumpId, clearJumpError, scrollToRowIndex])

  // Notification deep link (?message=): same scroll plus highlight as a reply
  // jump, for any message. The param is consumed (cleared) on every run, so
  // each new value fires exactly once even when the screen is reused across
  // taps, and re-tapping the same notification works too.
  // The isFetching wait matters for push taps onto a warm cache: the room
  // remounts with stale rows while the latest page refetches, and a target
  // newer than that window (e.g. the just-sent GIF) would otherwise page
  // backwards and fail with "very old". Holding the param until the refetch
  // settles lets the normal scroll path below land on it.
  useEffect(() => {
    if (typeof deepLinkMessageId !== 'string' || !deepLinkMessageId || !clusterId || messages.isLoading || messages.isFetching) return
    router.setParams({ message: undefined })
    if (jumpInFlight.current) return
    // Known but deleted: no point paging back for it. A muted-hidden target
    // renders its placeholder in the row, so the normal scroll path below
    // lands on it.
    const known = replyById.get(deepLinkMessageId)
    if (known && known.deleted_at) {
      setError(JUMP_UNAVAILABLE)
      return
    }
    const index = rows.findIndex((r) => r.key === deepLinkMessageId)
    if (index !== -1) {
      clearJumpError()
      scrollToRowIndex(index, deepLinkMessageId)
      return
    }
    if (loadEarlier.isPending) {
      setError(JUMP_LOADING)
      return
    }
    jumpInFlight.current = true
    clearJumpError()
    setPendingJumpId(deepLinkMessageId)
    void pageBackRef.current(deepLinkMessageId, ['cluster-messages', clusterId])
  }, [deepLinkMessageId, clusterId, messages.isLoading, messages.isFetching, rows, loadEarlier.isPending, replyById, clearJumpError, scrollToRowIndex, setError])

  useEffect(() => {
    if (exhaustedRef.current) return
    if ((messages.data?.length ?? 0) >= CHAT_PAGE_SIZE) setHasMore(true)
  }, [messages.data])

  const oldestId = messages.data?.[0]?.id ?? null
  useEffect(() => {
    if (!oldestId) return
    if (prevOldestIdRef.current === oldestId) return
    prevOldestIdRef.current = oldestId
    void queryClient.invalidateQueries({ queryKey: ['cluster-reactions', clusterId] })
  }, [oldestId, clusterId, queryClient])

  async function handleLoadEarlier() {
    setError(null)
    // Same baseline rule as pageBackToParent: history pages do not count as
    // new, but a live arrival during the fetch must still bump the pill.
    const before = lastLenRef.current ?? messages.data?.length ?? 0
    try {
      const result = await loadEarlier.mutateAsync()
      lastLenRef.current = before + result.added
      if (!result.hasMore) {
        exhaustedRef.current = true
        setHasMore(false)
      }
    } catch (e) {
      setError(toErrorMessage(e, 'Could not load earlier messages.'))
    }
  }

  return {
    hasMore,
    loadingEarlier: loadEarlier.isPending,
    loadEarlier: () => void handleLoadEarlier(),
    jumpHighlightId,
    jumpToReply,
    onScrollToIndexFailed,
  }
}
