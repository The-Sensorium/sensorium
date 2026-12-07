import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { CHAT_PAGE_SIZE, useLoadEarlierMessages, type Message } from '../../../features/cluster'
import { toErrorMessage } from '../../../lib/error'
import { timelineHasMessage, type TimelineItem } from '../../../lib/room-timeline'
import type { RoomScroll } from './useRoomScroll'

// Errors set only by the reply/deep-link jump flow. A successful jump clears
// these so a stale jump failure does not stick, but never wipes unrelated
// banner errors (reactions, edits, sends). The constants are shared between
// the setters and the set so a copy edit cannot silently break the clearing.
const JUMP_TOO_OLD = 'Could not find that message. It may be very old.'
const JUMP_UNAVAILABLE = 'That message is no longer available.'
const JUMP_LOADING = 'That message is still loading. Try again in a moment.'
// Same copy as the manual "Load earlier" failure; the jump path records it in
// jumpFailureRef so clearing stays scoped to the jump that set it.
const JUMP_PAGE_FAILED = 'Could not load earlier messages.'
const JUMP_ERRORS = new Set([JUMP_TOO_OLD, JUMP_UNAVAILABLE, JUMP_LOADING])

type Options = {
  clusterId: string
  messages: { data: Message[] | undefined; isLoading: boolean; isFetching: boolean }
  timeline: TimelineItem[]
  replyById: Map<string, Message>
  scroll: RoomScroll
  setError: Dispatch<SetStateAction<string | null>>
}

// Earlier pages, scroll anchoring while they prepend, and jumps to a message
// (reply parents and notification deep links) that may need paging back to.
export function useRoomHistory({ clusterId, messages, timeline, replyById, scroll, setError }: Options) {
  const [searchParams, setSearchParams] = useSearchParams()
  const queryClient = useQueryClient()
  const loadEarlier = useLoadEarlierMessages(clusterId)
  const { scrollRef, lastLenRef, unpin } = scroll

  const [hasMore, setHasMore] = useState(false)
  const exhaustedRef = useRef(false)
  const prevOldestIdRef = useRef<string | null>(null)
  const anchorRef = useRef<{
    surface: 'container' | 'page'
    scrollTop: number
    scrollHeight: number
  } | null>(null)
  const [jumpHighlightId, setJumpHighlightId] = useState<string | null>(null)
  const [pendingJumpId, setPendingJumpId] = useState<string | null>(null)
  const jumpInFlight = useRef(false)
  const jumpTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // Exact text of a jump-flow failure that is not one of the fixed strings
  // above (a paging error while jumping). Lets a later successful jump clear
  // exactly that banner without touching unrelated errors, even when the text
  // collides with a manual "Load earlier" failure.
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
  }, [clusterId])

  useEffect(() => {
    const timer = jumpTimer
    return () => {
      if (timer.current) clearTimeout(timer.current)
    }
  }, [])

  // Offer "Load earlier" once the first page came back full (a full page means
  // there may be older rows). The ref keeps it hidden after history is drained.
  useEffect(() => {
    if (exhaustedRef.current) return
    if ((messages.data?.length ?? 0) >= CHAT_PAGE_SIZE) setHasMore(true)
  }, [messages.data])

  // Reactions are fetched for the loaded messages only. Refetch when the oldest
  // loaded message changes (initial load or an earlier page prepended), but not
  // when a new message is appended by the live channel: a fresh message can't
  // have reactions yet, so refetching for every incoming message is wasted work.
  const oldestId = messages.data?.[0]?.id ?? null
  useEffect(() => {
    if (!oldestId) return
    if (prevOldestIdRef.current === oldestId) return
    prevOldestIdRef.current = oldestId
    void queryClient.invalidateQueries({ queryKey: ['cluster-reactions', clusterId] })
  }, [oldestId, clusterId, queryClient])

  // Prepend an earlier page. The length watch treats this as a non-event so the
  // older messages don't count toward the "new messages" badge.
  // Failures surface the banner and return the exact text shown, so the
  // jump flow can record it for scoped clearing (a later successful jump
  // clears exactly its own failure). The jump path passes clearBanner: false
  // so paging never wipes an unrelated banner; it clears stale jump errors
  // itself via clearJumpError before starting.
  async function handleLoadEarlier(
    { clearBanner = true }: { clearBanner?: boolean } = {},
  ): Promise<
    { ok: true; added: number; hasMore: boolean } | { ok: false; error: string }
  > {
    if (clearBanner) setError(null)
    // Record which surface is scrollable and its offset *before* the merge, so
    // we can re-anchor on the message the user is reading after content grows
    // above it (see useLayoutEffect below).
    const container = scrollRef.current
    if (container && container.scrollHeight - container.clientHeight > 1) {
      anchorRef.current = {
        surface: 'container',
        scrollTop: container.scrollTop,
        scrollHeight: container.scrollHeight,
      }
    } else {
      anchorRef.current = {
        surface: 'page',
        scrollTop: window.scrollY,
        scrollHeight: document.documentElement.scrollHeight,
      }
    }
    try {
      // Baseline before the fetch: prefer the tracked ref so consecutive pages
      // in the page-back loop stay accurate and a live arrival mid-fetch still
      // counts as new (added excludes live rows).
      const before = lastLenRef.current ?? messages.data?.length ?? 0
      const result = await loadEarlier.mutateAsync()
      lastLenRef.current = before + result.added
      if (!result.hasMore) {
        exhaustedRef.current = true
        setHasMore(false)
      }
      return { ok: true as const, added: result.added, hasMore: result.hasMore }
    } catch (e) {
      const message = toErrorMessage(e, JUMP_PAGE_FAILED)
      setError(message)
      anchorRef.current = null
      return { ok: false as const, error: message }
    }
  }

  // After earlier messages are prepended, the timeline grows above the anchor
  // point. Bump the scroll offset by the added height so the message the user
  // was reading stays in place instead of jumping down into the new content.
  useLayoutEffect(() => {
    const anchor = anchorRef.current
    if (!anchor) return
    anchorRef.current = null
    const delta =
      anchor.surface === 'container'
        ? (scrollRef.current?.scrollHeight ?? anchor.scrollHeight) - anchor.scrollHeight
        : document.documentElement.scrollHeight - anchor.scrollHeight
    if (anchor.surface === 'container') {
      const el = scrollRef.current
      if (el) el.scrollTop = anchor.scrollTop + delta
    } else if (delta !== 0) {
      window.scrollTo(0, anchor.scrollTop + delta)
    }
  }, [messages.data, scrollRef])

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

  const scrollMessageIntoView = useCallback((messageId: string) => {
    unpin()
    // jsdom (tests) has no matchMedia; default to smooth there.
    const reduceMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document
      .getElementById(`message-${messageId}`)
      ?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' })
    flashJumpHighlight(messageId)
  }, [unpin, flashJumpHighlight])

  async function pageBackToParent(parentId: string, key: ['cluster-messages', string]) {
    // The parent is older than the loaded window. Page backwards (bounded)
    // until it renders; the pendingJumpId effect below scrolls once it does.
    // handleLoadEarlier anchors the scroll position, so the view stays put
    // while history loads above it.
    try {
      for (let i = 0; i < 5; i++) {
        const msgs = queryClient.getQueryData<Message[]>(key) ?? []
        if (msgs.some((m) => m.id === parentId && !m.deleted_at)) return
        const outcome = await handleLoadEarlier({ clearBanner: false })
        if (!outcome.ok) {
          // Load failed; handleLoadEarlier already surfaced the exact text.
          // Record it so a later successful jump clears exactly this banner.
          jumpFailureRef.current = outcome.error
          setPendingJumpId((cur) => (cur === parentId ? null : cur))
          return
        }
        if (!outcome.hasMore || outcome.added === 0) break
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
      const message = toErrorMessage(e, JUMP_PAGE_FAILED)
      jumpFailureRef.current = message
      setError(message)
    }
  }

  function handleJumpToReply(parentId: string) {
    if (jumpInFlight.current) return
    if (timelineHasMessage(timeline, parentId)) {
      clearJumpError()
      scrollMessageIntoView(parentId)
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
    void pageBackToParent(parentId, ['cluster-messages', clusterId]).finally(() => {
      jumpInFlight.current = false
    })
  }

  // Ref mirror so the notification deep-link effect can page back without
  // listing the per-render function in its deps (the consume-once ref guards
  // re-runs).
  const pageBackRef = useRef(pageBackToParent)
  pageBackRef.current = pageBackToParent

  // A jump whose parent paged in afterwards: scroll once it renders.
  useEffect(() => {
    if (!pendingJumpId) return
    if (!timelineHasMessage(timeline, pendingJumpId)) return
    const target = pendingJumpId
    setPendingJumpId(null)
    clearJumpError()
    scrollMessageIntoView(target)
  }, [timeline, pendingJumpId, clearJumpError, scrollMessageIntoView])

  // Notification deep link (?message=): same scroll plus highlight as a reply
  // jump, but the target is any message, not just a reply parent. The param
  // is consumed (cleared) on every run, so each new value fires exactly once
  // even when the room instance is reused across taps.
  // The isFetching wait mirrors mobile: on a warm cache the room remounts
  // with stale rows while the latest page refetches, and a target newer than
  // that window would otherwise page backwards and fail as "very old".
  useEffect(() => {
    const messageId = searchParams.get('message')
    if (!messageId || !clusterId || messages.isLoading || messages.isFetching) return
    const next = new URLSearchParams(searchParams)
    next.delete('message')
    setSearchParams(next, { replace: true })
    if (jumpInFlight.current) return
    // Known but deleted: no point paging back for it. A muted-hidden target
    // renders its placeholder with an anchor, so the normal scroll path
    // below lands on it.
    const known = replyById.get(messageId)
    if (known && known.deleted_at) {
      setError(JUMP_UNAVAILABLE)
      return
    }
    if (timelineHasMessage(timeline, messageId)) {
      clearJumpError()
      scrollMessageIntoView(messageId)
      return
    }
    if (loadEarlier.isPending) {
      setError(JUMP_LOADING)
      return
    }
    jumpInFlight.current = true
    clearJumpError()
    setPendingJumpId(messageId)
    void pageBackRef.current(messageId, ['cluster-messages', clusterId]).finally(() => {
      jumpInFlight.current = false
    })
  }, [searchParams, clusterId, messages.isLoading, messages.isFetching, timeline, loadEarlier.isPending, setSearchParams, replyById, clearJumpError, setError, scrollMessageIntoView])

  return {
    hasMore,
    loadingEarlier: loadEarlier.isPending,
    loadEarlier: () => void handleLoadEarlier(),
    jumpHighlightId,
    jumpToReply: handleJumpToReply,
  }
}
