import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router'
import { ArrowDown, Loader2 } from 'lucide-react'
import { useDocumentTitle } from '../../lib/use-document-title'
import { useAuth } from '../../app/auth-context'
import { useClusterMembers } from '../../features/matching'
import type { MentionMember } from '../../features/mentions'
import {
  useClusterMessages,
  useClusterReactions,
  useDeleteMessage,
  useEditMessage,
  useMessageReads,
  useReplyTargets,
  useSendMessage,
  useToggleReaction,
  uploadChatImage,
  deleteChatImage,
  type Message,
  type Reaction,
} from '../../features/cluster'
import { useClusterSignals, useSignalReplyCounts, useRaiseSignal } from '../../features/signals'
import { useClusterVotes } from '../../features/votes'
import { isMutedAuthor, mutedIds, toggleRevealedId, useMyMutes } from '../../features/moderation'
import { MutedHideBar, MutedPlaceholder } from '../../components/MutedPlaceholder'
import { rateLimitMessage, toErrorMessage } from '../../lib/error'
import { Composer } from './room/Composer'
import { type Gif } from '../../features/gifs'
import { replyPreviewForMessage, useSendVoiceNote, type VoiceDraft } from '../../features/voice-notes'
import { MessageItem } from './room/MessageItem'
import { MessageInfoModal } from './room/MessageInfoModal'
import { notSeenByMembers, readReceiptsExpired, seenByMembers } from './room/seen-by'
import { RaiseSignalModal } from './room/RaiseSignalModal'
import { CallBanner } from './room/CallBanner'
const CallOverlay = lazy(() => import('./room/CallOverlay').then((m) => ({ default: m.CallOverlay })))
import { PreJoinDialog } from './room/PreJoinDialog'
import { IntroChecklistBanner } from '../../components/IntroChecklistBanner'
import { QueryErrorState } from '../../components/QueryErrorState'
import { MeetupCard } from './meetups/MeetupCard'
import { SignalRow } from './room/SignalRow'
import { VoteRow } from './room/VoteRow'
import { ReportModal } from '../../components/ReportModal'
import { MemberStrip } from './room/MemberStrip'
import { DeleteMessageModal } from './room/DeleteMessageModal'
import { buildTimeline, dayKey } from '../../lib/room-timeline'
import { useRoomViewportLock } from './room/useRoomViewportLock'
import { useRoomScroll } from './room/useRoomScroll'
import { useRoomMarkRead } from './room/useRoomMarkRead'
import { useRoomHistory } from './room/useRoomHistory'
import { useRoomCall } from './room/useRoomCall'

export function RoomView() {
  useDocumentTitle('Cluster Chat')
  const { clusterId = '' } = useParams()
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  const messages = useClusterMessages(clusterId)
  const reactions = useClusterReactions(clusterId)
  const signals = useClusterSignals(clusterId)
  const signalReplyCounts = useSignalReplyCounts(clusterId)
  const votes = useClusterVotes(clusterId)
  const members = useClusterMembers(clusterId)
  const send = useSendMessage()
  const sendVoice = useSendVoiceNote()
  const toggleReaction = useToggleReaction(clusterId)
  const editMessage = useEditMessage(clusterId)
  const deleteMessage = useDeleteMessage(clusterId)
  const raise = useRaiseSignal(clusterId)
  const myMutes = useMyMutes(clusterId !== '')
  const mutedSet = useMemo(() => mutedIds(myMutes.data), [myMutes.data])
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  function toggleReveal(id: string) {
    setRevealed((prev) => toggleRevealedId(prev, id))
  }

  const [error, setError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [pickerFor, setPickerFor] = useState<string | null>(null)
  const [infoFor, setInfoFor] = useState<string | null>(null)
  const [reportFor, setReportFor] = useState<Message | null>(null)
  const [deleteFor, setDeleteFor] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [signalOpen, setSignalOpen] = useState(false)
  const [signalPrompt, setSignalPrompt] = useState('')

  useEffect(() => {
    setReplyTo(null)
  }, [clusterId])

  useRoomViewportLock()
  const scroll = useRoomScroll(clusterId, messages.data, userId)
  const { scrollToEnd } = scroll
  useRoomMarkRead(clusterId, scroll.pinned, scroll.pinnedRef, messages.data)
  const call = useRoomCall(clusterId, userId, setError)

  const memberMap = useMemo(() => {
    const map = new Map<string, { id: string; display_name: string; avatar_url: string | null; avatar_thumb_url: string | null }>()
    for (const m of members.data ?? []) {
      map.set(m.id, { id: m.id, display_name: m.display_name, avatar_url: m.avatar_url, avatar_thumb_url: m.avatar_thumb_url ?? null })
    }
    return map
  }, [members.data])

  const loadedById = useMemo(() => {
    const map = new Map<string, Message>()
    for (const m of messages.data ?? []) map.set(m.id, m)
    return map
  }, [messages.data])

  // A reply can point at a message that scrolled out of the loaded window; fetch
  // any parents we don't already have and merge them into the lookup.
  const missingParentIds = useMemo(
    () =>
      (messages.data ?? [])
        .map((m) => m.reply_to_id)
        .filter((id): id is string => Boolean(id))
        .filter((id) => !loadedById.has(id)),
    [messages.data, loadedById],
  )
  const replyTargets = useReplyTargets(clusterId, missingParentIds)
  const replyById = useMemo(() => {
    const map = new Map<string, Message>(loadedById)
    for (const [id, m] of replyTargets.data ?? []) map.set(id, m)
    return map
  }, [loadedById, replyTargets.data])

  const timeline = useMemo(
    () => buildTimeline(messages.data ?? [], signals.data ?? [], votes.data ?? []),
    [messages.data, signals.data, votes.data],
  )

  const history = useRoomHistory({ clusterId, messages, timeline, replyById, scroll, setError })

  function replyPreview(
    target:
      | {
          author_id: string
          content: string | null
          image_url: string | null
          audio_url?: string | null
          audio_duration_sec?: number | null
          deleted_at: string | null
        }
      | null
      | undefined,
  ): { authorName: string; preview: string } | undefined {
    // A deleted parent is hidden from the timeline, so its quote shouldn't
    // surface either - treat it like a missing target (fallback rendering).
    if (!target || target.deleted_at) return undefined
    // Blank values bypass the ?? fallbacks below and would render a textless
    // quote box, which reads as a stuck empty area. The schema allows blank
    // display names and whitespace-only content, so normalize them here.
    const rawName = memberMap.get(target.author_id)?.display_name
    const authorName = rawName && rawName.trim() ? rawName : 'Member'
    const rawPreview = replyPreviewForMessage({
      content: target.content,
      image_url: target.image_url,
      audio_url: target.audio_url ?? null,
      audio_duration_sec: target.audio_duration_sec ?? null,
    })
    const preview = rawPreview.trim() ? rawPreview : 'message'
    return { authorName, preview }
  }

  function startReply(m: Message) {
    setMenuFor(null)
    setPickerFor(null)
    setReplyTo(m)
  }

  const replyParentInfo = (() => {
    if (!replyTo) return null
    const info = replyPreview(replyTo)
    return info ? { id: replyTo.id, ...info } : null
  })()
  const cancelReply = () => setReplyTo(null)

  // All members, used to render mention chips in the timeline (others can mention you).
  const parseMembers = useMemo<MentionMember[]>(() => {
    return (members.data ?? []).map((m) => ({
      id: m.id,
      display_name: m.display_name,
      avatar_url: m.avatar_url,
      avatar_thumb_url: m.avatar_thumb_url ?? null,
    }))
  }, [members.data])

  const reactionsByMessage = useMemo(() => {
    const map = new Map<string, Reaction[]>()
    for (const r of reactions.data ?? []) {
      const list = map.get(r.message_id) ?? []
      list.push(r)
      map.set(r.message_id, list)
    }
    return map
  }, [reactions.data])

  const myReactionKeys = useMemo(() => {
    const set = new Set<string>()
    for (const r of reactions.data ?? []) {
      if (r.user_id === userId) set.add(`${r.message_id}:${r.emoji}`)
    }
    return set
  }, [reactions.data, userId])

  const replyCount = useMemo(() => {
    const map = new Map<string, number>()
    for (const r of signalReplyCounts.data ?? []) {
      map.set(r.signal_id, r.reply_count)
    }
    return map
  }, [signalReplyCounts.data])

  // Read receipts for the message whose Info action was tapped. read_at comes
  // from message_reads (0049), a per-message timestamp frozen on first read, so
  // an open dialog updates as members read without their times marching to the
  // current clock. Realtime refresh rides the cluster_members UPDATE handler.
  const infoMessage = useMemo(
    () => (infoFor ? (messages.data ?? []).find((m) => m.id === infoFor) ?? null : null),
    [infoFor, messages.data],
  )
  const messageReads = useMessageReads(clusterId, infoMessage?.id ?? null)
  const readIds = useMemo(
    () => new Set((messageReads.data ?? []).map((r) => r.id)),
    [messageReads.data],
  )
  const infoSeen = useMemo(
    () => (infoMessage ? seenByMembers(messageReads.data ?? [], infoMessage.author_id) : []),
    [infoMessage, messageReads.data],
  )
  const infoNotSeen = useMemo(
    () => (infoMessage ? notSeenByMembers(infoMessage, members.data ?? [], readIds) : []),
    [infoMessage, members.data, readIds],
  )

  // Close the message action menu and reaction picker on outside click / Escape.
  useEffect(() => {
    function dismiss() {
      setMenuFor(null)
      setPickerFor(null)
    }
    function onKey(e: globalThis.KeyboardEvent) {
      if (e.key === 'Escape') dismiss()
    }
    document.addEventListener('click', dismiss)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('click', dismiss)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  async function persistSend(content: string) {
    if (!clusterId) return
    await send.mutateAsync({ clusterId, content, replyToId: replyTo?.id ?? undefined })
    setReplyTo(null)
    scrollToEnd()
  }

  async function persistSendImage(file: File) {
    if (!clusterId) return
    const path = await uploadChatImage(clusterId, file)
    try {
      await send.mutateAsync({ clusterId, content: null, imageUrl: path, replyToId: replyTo?.id ?? undefined })
      setReplyTo(null)
      scrollToEnd()
    } catch (e) {
      // The upload succeeded but the message never landed: reclaim the object so
      // a straggling image isn't left behind (member-scoped delete, migration 0050).
      await deleteChatImage(path).catch(() => {})
      throw e
    }
  }

  async function persistSendGif(gif: Gif) {
    if (!clusterId) return
    await send.mutateAsync({ clusterId, content: `gif:${gif.url}`, replyToId: replyTo?.id ?? undefined })
    setReplyTo(null)
    scrollToEnd()
  }

  async function persistSendVoice(draft: VoiceDraft) {
    if (!clusterId) return
    await sendVoice.mutateAsync({ clusterId, draft, replyToId: replyTo?.id ?? undefined })
    setReplyTo(null)
    scrollToEnd()
  }

  async function handleToggleReaction(messageId: string, emoji: string) {
    setError(null)
    try {
      await toggleReaction.mutateAsync({ messageId, emoji })
    } catch (e) {
      setError(rateLimitMessage(e, 'Could not react to that message.'))
    }
  }

  function startEdit(m: { id: string; content: string | null; audio_url?: string | null }) {
    if (m.audio_url) return
    setMenuFor(null)
    setEditingId(m.id)
    setEditDraft(m.content ?? '')
  }

  function showInfo(m: Message) {
    setMenuFor(null)
    setPickerFor(null)
    setInfoFor(m.id)
  }

  function startReport(m: Message) {
    setMenuFor(null)
    setPickerFor(null)
    setReportFor(m)
  }

  async function saveEdit() {
    const content = editDraft.trim()
    if (!content || !editingId) return
    setError(null)
    try {
      await editMessage.mutateAsync({ messageId: editingId, content })
      setEditingId(null)
    } catch (e) {
      setError(toErrorMessage(e, 'Could not edit your message.'))
    }
  }

  async function remove(messageId: string) {
    setMenuFor(null)
    setDeleteError(null)
    try {
      await deleteMessage.mutateAsync(messageId)
      setDeleteFor(null)
    } catch (e) {
      setDeleteError(toErrorMessage(e, 'Could not delete your message.'))
    }
  }

  async function handleRaise() {
    const prompt = signalPrompt.trim()
    if (!prompt) return
    setError(null)
    try {
      await raise.mutateAsync(prompt)
      setSignalOpen(false)
      setSignalPrompt('')
    } catch (e) {
      setError(toErrorMessage(e, 'Could not raise your signal. Try again.'))
    }
  }

  return (
    <section aria-label="The room" className="flex min-h-0 flex-1 flex-col gap-2 lg:h-full lg:gap-4">
      <MemberStrip members={members.data ?? []} userId={userId} clusterId={clusterId} />
      {call.call && !call.inCall && (
        <CallBanner
          call={call.call}
          initiatorName={memberMap.get(call.call.initiated_by)?.display_name ?? 'A member'}
          participantCount={call.participantCount}
          joined={call.joined}
          pending={call.pending}
          onJoin={() => call.requestJoin(call.call!.id)}
          onOpen={() => void call.returnToCall()}
        />
      )}
      <IntroChecklistBanner key={clusterId} clusterId={clusterId} />
      <MeetupCard key={`meetup-${clusterId}`} clusterId={clusterId} callLive={Boolean(call.call)} />
      {/* Scroll surface: the room is a fixed-height band (mobile and desktop) so
      the timeline scrolls inside the container and the page never moves. */}
      <div ref={scroll.scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-2xl bg-background px-3 py-2">
        {messages.isLoading || myMutes.isLoading ? (
          <div role="status" aria-label="Loading the room" className="space-y-2">
            <div className="flex items-center gap-2 text-sm text-on-surface-variant">
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden /> Loading the room…
            </div>
            <div aria-hidden className="space-y-2">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-16 animate-pulse rounded-2xl bg-surface-container/60 motion-reduce:animate-none"
                />
              ))}
            </div>
          </div>
        ) : messages.isError && !messages.data ? (
          <QueryErrorState
            message="Couldn’t load the room. Check your connection and try again."
            onRetry={() => void messages.refetch()}
            className="m-2"
          />
        ) : timeline.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container/40 p-8 text-center text-sm text-on-surface-variant">
            Nothing here yet. Say hello to your cluster.
          </div>
        ) : (
          <>
            {history.hasMore && (
              <div className="flex justify-center py-2">
                <button
                  type="button"
                  onClick={history.loadEarlier}
                  disabled={history.loadingEarlier}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-outline-variant/60 bg-surface px-5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60"
                >
                  {history.loadingEarlier ? 'Loading earlier messages…' : 'Load earlier messages'}
                </button>
              </div>
            )}
            <ul className="space-y-1" aria-label="Room timeline">
              {timeline.map((item, i) => {
                const prev = timeline[i - 1]
                const showDay =
                  !prev || dayKey(prev.data.created_at) !== dayKey(item.data.created_at)

                if (item.kind === 'message') {
                  const m = item.data
                  const muted = isMutedAuthor(mutedSet, m.author_id)
                  if (muted && !revealed.has(m.id)) {
                    return (
                      <li key={m.id}>
                        <MutedPlaceholder
                          id={`message-${m.id}`}
                          highlighted={history.jumpHighlightId === m.id}
                          name={memberMap.get(m.author_id)?.display_name ?? 'Member'}
                          onToggle={() => toggleReveal(m.id)}
                        />
                      </li>
                    )
                  }
                  return (
                    <MessageItem
                      key={m.id}
                      message={m}
                      mine={m.author_id === userId}
                      author={memberMap.get(m.author_id)}
                      reactions={reactionsByMessage.get(m.id) ?? []}
                      myReactionKeys={myReactionKeys}
                      members={parseMembers}
                      clusterId={clusterId}
                      showDay={showDay}
                      isEditing={editingId === m.id}
                      editDraft={editDraft}
                      editPending={editMessage.isPending}
                      menuOpen={menuFor === m.id}
                      pickerOpen={pickerFor === m.id}
                      highlighted={history.jumpHighlightId === m.id}
                      replyParent={(() => {
                        const parent = replyById.get(m.reply_to_id ?? '')
                        if (parent && isMutedAuthor(mutedSet, parent.author_id)) return undefined
                        return replyPreview(parent)
                      })()}
                      onJumpToReply={history.jumpToReply}
                      mutedBanner={
                        muted ? (
                          <MutedHideBar
                            name={memberMap.get(m.author_id)?.display_name ?? 'Member'}
                            onToggle={() => toggleReveal(m.id)}
                          />
                        ) : undefined
                      }
                      onEditDraftChange={setEditDraft}
                      onSaveEdit={() => void saveEdit()}
                      onCancelEdit={() => setEditingId(null)}
                      onToggleMenu={() => setMenuFor(menuFor === m.id ? null : m.id)}
                      onTogglePicker={() => setPickerFor(pickerFor === m.id ? null : m.id)}
                      onShowInfo={showInfo}
                      onEdit={startEdit}
                      onDelete={(messageId) => {
                        setMenuFor(null)
                        setDeleteError(null)
                        setDeleteFor(messageId)
                      }}
                      onReply={startReply}
                      onReport={startReport}
                      onToggleReaction={(messageId, emoji) =>
                        void handleToggleReaction(messageId, emoji)
                      }
                    />
                  )
                }

                if (item.kind === 'signal') {
                  const s = item.data
                  const signalMuted = isMutedAuthor(mutedSet, s.author_id)
                  if (signalMuted && !revealed.has(`signal-${s.id}`)) {
                    return (
                      <li key={`signal-${s.id}`}>
                        <MutedPlaceholder
                          name={memberMap.get(s.author_id)?.display_name ?? 'Member'}
                          onToggle={() => toggleReveal(`signal-${s.id}`)}
                          kind="signal"
                        />
                      </li>
                    )
                  }
                  return (
                    <SignalRow
                      key={`signal-${s.id}`}
                      signal={s}
                      author={memberMap.get(s.author_id)}
                      isMine={s.author_id === userId}
                      replyCount={replyCount.get(s.id) ?? 0}
                      clusterId={clusterId}
                      showDay={showDay}
                      mutedBanner={
                        signalMuted ? (
                          <MutedHideBar
                            name={memberMap.get(s.author_id)?.display_name ?? 'Member'}
                            onToggle={() => toggleReveal(`signal-${s.id}`)}
                            kind="signal"
                          />
                        ) : undefined
                      }
                    />
                  )
                }

                const v = item.data
                return (
                  <VoteRow
                    key={`vote-${v.id}`}
                    vote={v}
                    initiator={memberMap.get(v.initiated_by)}
                    target={v.target_member_id ? memberMap.get(v.target_member_id) : undefined}
                    isMine={v.initiated_by === userId}
                    clusterId={clusterId}
                    showDay={showDay}
                  />
                )
              })}
            </ul>
          </>
        )}
        <div ref={scroll.endRef} aria-hidden />
      </div>

      {!scroll.pinned && scroll.newCount > 0 && (
        <button
          type="button"
          aria-label={`Jump to ${scroll.newCount} new message${scroll.newCount === 1 ? '' : 's'}`}
          onClick={scroll.jumpToLatest}
          className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] left-1/2 z-20 inline-flex min-h-[48px] -translate-x-1/2 items-center gap-1.5 rounded-pill border border-outline-variant/60 bg-primary px-5 py-3 text-sm font-semibold text-on-primary shadow-soft transition-colors hover:bg-primary-container"
        >
          <ArrowDown className="h-4 w-4" strokeWidth={2} aria-hidden />
          {scroll.newCount} new message{scroll.newCount === 1 ? '' : 's'}
        </button>
      )}

      <Composer
        members={parseMembers}
        selfId={userId}
        pending={send.isPending}
        raisePending={raise.isPending}
        error={error}
        replyTo={replyParentInfo ?? null}
        onError={setError}
        onSend={persistSend}
        onSendImage={persistSendImage}
        onSendGif={persistSendGif}
        onSendVoice={persistSendVoice}
        onOpenSignal={() => setSignalOpen(true)}
        onStartCall={call.requestStart}
        callActive={Boolean(call.call)}
        onCancelReply={cancelReply}
      />

      <RaiseSignalModal
        open={signalOpen}
        error={error}
        prompt={signalPrompt}
        pending={raise.isPending}
        onPromptChange={setSignalPrompt}
        onClose={() => setSignalOpen(false)}
        onRaise={() => void handleRaise()}
      />

      <PreJoinDialog
        open={call.preJoinOpen}
        mic={call.micOnJoin}
        camera={call.cameraOnJoin}
        pending={call.pending}
        onMicChange={call.setMicOnJoin}
        onCameraChange={call.setCameraOnJoin}
        onJoin={() => void call.confirmPreJoin()}
        onClose={call.closePreJoin}
      />

      <MessageInfoModal
        open={infoFor !== null}
        onClose={() => setInfoFor(null)}
        clusterId={clusterId}
        seen={infoSeen}
        notSeen={infoNotSeen}
        receiptsExpired={infoMessage ? readReceiptsExpired(infoMessage.created_at) : false}
      />

      {reportFor && (
        <ReportModal
          open
          onClose={() => setReportFor(null)}
          clusterId={clusterId}
          target={{
            id: reportFor.author_id,
            name: memberMap.get(reportFor.author_id)?.display_name ?? 'Member',
          }}
          messageId={reportFor.id}
        />
      )}

      <DeleteMessageModal
        open={deleteFor !== null}
        pending={deleteMessage.isPending}
        error={deleteError}
        onClose={() => {
          setDeleteFor(null)
          setDeleteError(null)
        }}
        onConfirm={() => deleteFor && void remove(deleteFor)}
      />

      {call.inCall && call.call && (
        <Suspense fallback={null}>
          <CallOverlay
            callId={call.call.id}
            micOnJoin={call.micOnJoin}
            videoOnJoin={call.cameraOnJoin}
            startedAt={call.call.created_at}
            expiresAt={call.call.expires_at}
            onHangUp={() => void call.hangUp(call.call!.id)}
            onReplaced={call.replacedElsewhere}
            onReconnected={(sessionSid) => void call.reclaimSeat(call.call!.id, sessionSid)}
          />
        </Suspense>
      )}
    </section>
  )
}
