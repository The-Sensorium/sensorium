import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Keyboard,
  Pressable,
  Text,
  View,
  type LayoutChangeEvent,
  type ScrollViewProps,
} from 'react-native'
import {
  KeyboardChatScrollView,
  KeyboardGestureArea,
  KeyboardStickyView,
} from 'react-native-keyboard-controller'
import { useSharedValue, withTiming } from 'react-native-reanimated'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import * as Clipboard from 'expo-clipboard'
import { ArrowDownIcon } from 'phosphor-react-native'
import { useAuth } from '../../../../src/auth-context'
import { useClusterMembers } from '../../../../src/features/matching'
import type { MentionMember } from '../../../../src/features/mentions'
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
} from '../../../../src/features/cluster'
import { useCluster } from '../../../../src/features/introductions'
import { useClusterSignals, useSignalReplies, useRaiseSignal } from '../../../../src/features/signals'
import { useClusterVotes } from '../../../../src/features/votes'
import { clearClusterPushNotifications } from '../../../../src/lib/push'
import { getSuppressedPushCluster, setSuppressedPushCluster } from '../../../../src/lib/push-suppress'
import { isMutedAuthor, mutedIds, toggleRevealedId, useMyMutes } from '../../../../src/features/moderation'
import { MutedHideBar, MutedPlaceholder } from '../../../../src/components/MutedPlaceholder'
import { toErrorMessage } from '../../../../src/lib/error'
import { errorHaptic, lightHaptic, successHaptic } from '../../../../src/lib/haptics'
import { useClusterChannel } from '../../../../src/features/realtime'
import { Composer, type PickedImage } from '../../../../src/components/room/Composer'
import { replyPreviewForMessage, useSendVoiceNote } from '../../../../src/features/voice-notes'
import { useStableCallback } from '../../../../src/lib/use-stable-callback'
import type { VoiceRecording } from '../../../../src/components/room/VoiceRecorder'
import { IntroChecklistBanner } from '../../../../src/components/IntroChecklistBanner'
import { MeetupEntry } from '../../../../src/components/meetups/MeetupEntry'
import { type Gif } from '../../../../src/features/gifs'
import { MessageItem } from '../../../../src/components/room/MessageItem'
import { MessageActionsSheet } from '../../../../src/components/room/MessageActionsSheet'
import { MessageInfoModal } from '../../../../src/components/room/MessageInfoModal'
import { notSeenByMembers, seenByMembers } from '../../../../src/components/room/seen-by'
import { RaiseSignalModal } from '../../../../src/components/room/RaiseSignalModal'
import { SignalRow, VoteRow } from '../../../../src/components/room/TimelineRows'
import { RoomHeader } from '../../../../src/components/room/RoomHeader'
import { CallBanner } from '../../../../src/components/room/CallBanner'
import { MemberStrip } from '../../../../src/components/room/MemberStrip'
import { buildRoomRows } from '../../../../src/components/room/room-rows'
import { useFollowArrivals, useRoomScroll } from '../../../../src/components/room/use-room-scroll'
import { useRoomHistory } from '../../../../src/components/room/use-room-history'
import { useRoomMarkRead } from '../../../../src/components/room/use-room-mark-read'
import { useRoomCall } from '../../../../src/components/room/use-room-call'
import { buildTimeline } from '../../../../src/lib/room-timeline'
import { openReport } from '../../../../src/lib/report-navigation'
import { ConfirmDialog } from '../../../../src/components/ConfirmDialog'
import { CreatedPendingGate } from '../../../../src/components/created/CreatedPendingGate'
import { ClusterThemeProvider, useProvidedAppearanceId, useClusterComposerSurface, useClusterOnAccent, useClusterAccentText } from '../../../../src/lib/cluster-theme'
import { radii } from '../../../../src/lib/theme-tokens'
import { useTheme } from '../../../../src/lib/use-theme'

// Shared empty list so rows without reactions keep a stable prop.
const NO_REACTIONS: Reaction[] = []

// Chat chrome metrics. CHAT_MARGIN is the visual gap around the sticky composer.
const CHAT_MARGIN = 8
const CHAT_INPUT_NATIVE_ID = 'cluster-chat-input'

export default function RoomScreen() {
  const { clusterId = '' } = useLocalSearchParams<{ clusterId: string }>()
  return (
    <ClusterThemeProvider clusterId={clusterId || null}>
      <RoomScreenContent />
    </ClusterThemeProvider>
  )
}

function RoomScreenContent() {
  const t = useTheme()
  const { bottom } = useSafeAreaInsets()
  // Sticky composer pattern from the keyboard-controller chat guide: the
  // composer rides a native frame-synced translate (no whole-screen resize)
  // while the chat scroll view extends its scroll range via contentInset.
  // Multiline input growth is reported through extraContentPadding so the
  // newest messages never clip under a taller input. Inline panels (GIF
  // picker, actions menu) stay pure flex changes with no freeze: freezing
  // across a panel collapse stranded a gap where the panel had been.
  const extraContentPadding = useSharedValue(0)
  const [gifPickerOpen, setGifPickerOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [composerInputHeight, setComposerInputHeight] = useState(0)
  const composerBaselineRef = useRef<number | null>(null)
  const handlePickerOpenChange = useCallback((open: boolean) => {
    setGifPickerOpen(open)
  }, [])
  // One path closes every composer panel, so thread taps, scrolls, Back,
  // and blur can never leave one lingering without its trigger visible.
  const closeComposerPanels = useCallback(() => {
    setMenuOpen(false)
    setGifPickerOpen(false)
  }, [])
  const panelsOpen = gifPickerOpen || menuOpen
  const handleComposerInputLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const height = e.nativeEvent.layout.height
      // The gesture area's offset is the input's real height, so measure it
      // instead of assuming a base size that text scaling can outgrow.
      setComposerInputHeight(Math.round(height))
      if (composerBaselineRef.current === null) composerBaselineRef.current = height
      const baseline = composerBaselineRef.current ?? height
      extraContentPadding.value = withTiming(Math.max(height - baseline, 0), { duration: 250 })
    },
    [extraContentPadding],
  )
  // Scroll props follow the keyboard-controller chat guide. The sticky
  // offset deliberately stays at the develop value: netting the margin out
  // of it stranded a gap where the GIF picker had collapsed, because this
  // sticky already owns its bottom padding (8 + bottom).
  const renderScrollComponent = useCallback(
    (props: ScrollViewProps) => (
      <KeyboardChatScrollView
        {...props}
        inverted
        keyboardLiftBehavior="whenAtEnd"
        offset={bottom - CHAT_MARGIN}
        keyboardDismissMode="interactive"
        extraContentPadding={extraContentPadding}
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
      />
    ),
    [bottom, extraContentPadding],
  )
  const { clusterId = '', message: deepLinkMessageId } = useLocalSearchParams<{ clusterId: string; message?: string }>()
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const authed = auth.state === 'signedIn'
  // Never fetch or subscribe before the session is restored: a pre-session
  // request fails RLS (permanent error, no retry) and a pre-session channel
  // receives nothing, leaving a push-tapped room stuck without its message.
  const authedClusterId = authed ? clusterId || null : null
  // Single theme source: t already carries the provider override. Only the
  // main background needs a gate, since the provider leaves surfaceLowest
  // (cards, menus) on the global theme.
  const themed = useProvidedAppearanceId() !== 'default'
  const composerSurface = useClusterComposerSurface()
  const onAccent = useClusterOnAccent() ?? t.onPrimary
  const accentText = useClusterAccentText() ?? t.primary
  const roomBg = themed ? t.background : t.surfaceLowest

  useClusterChannel(authedClusterId)
  useFocusEffect(
    useCallback(() => {
      setSuppressedPushCluster(clusterId || null)
      if (clusterId) void clearClusterPushNotifications(clusterId)
      return () => {
        // Never hand the next focus a lingering panel.
        setGifPickerOpen(false)
        setMenuOpen(false)
        if (getSuppressedPushCluster() === (clusterId || null)) setSuppressedPushCluster(null)
      }
    }, [clusterId]),
  )
  // Hardware Back closes open composer panels first, then dismisses the
  // keyboard, then lets the native stack perform the pop. Check actual
  // keyboard visibility rather than input focus: Android's IME can consume
  // the back itself to hide the keyboard without blurring the input, so one
  // extra press would dismiss an already-hidden keyboard. Returning false on
  // the final path keeps the stack's own back handling and predictive-back
  // animation.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (panelsOpen) {
          closeComposerPanels()
          return true
        }
        if (Keyboard.isVisible()) {
          Keyboard.dismiss()
          return true
        }
        if (!router.canGoBack()) {
          router.dismissTo('/home')
          return true
        }
        return false
      })
      return () => sub.remove()
    }, [panelsOpen, closeComposerPanels]),
  )
  const cluster = useCluster(authedClusterId)
  const messages = useClusterMessages(authedClusterId)
  const reactions = useClusterReactions(authedClusterId)
  const signals = useClusterSignals(authedClusterId)
  const signalReplies = useSignalReplies(authedClusterId, null)
  const votes = useClusterVotes(authedClusterId)
  const members = useClusterMembers(authedClusterId)
  const send = useSendMessage()
  const sendVoice = useSendVoiceNote()
  const toggleReaction = useToggleReaction(clusterId || null)
  const editMessage = useEditMessage(clusterId || null)
  const deleteMessage = useDeleteMessage(clusterId || null)
  const raise = useRaiseSignal(clusterId || null)
  const myMutes = useMyMutes(authedClusterId !== null)
  const mutedSet = useMemo(() => mutedIds(myMutes.data), [myMutes.data])
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  function toggleReveal(id: string) {
    setRevealed((prev) => toggleRevealedId(prev, id))
  }

  const memberCount = (members.data ?? []).length

  const [error, setError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [infoFor, setInfoFor] = useState<string | null>(null)
  const [deleteFor, setDeleteFor] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const [signalOpen, setSignalOpen] = useState(false)
  const [signalPrompt, setSignalPrompt] = useState('')

  const scroll = useRoomScroll(clusterId)
  const call = useRoomCall(clusterId, authedClusterId, userId, setError)

  useEffect(() => {
    setReplyTo(null)
    // Same-route param change reuses the instance, so drop transient UI that
    // would otherwise leak from the previous cluster.
    setError(null)
    setEditingId(null)
    setMenuFor(null)
    setInfoFor(null)
    setDeleteFor(null)
    setDeleteError(null)
    setSignalOpen(false)
    setSignalPrompt('')
    setRevealed(new Set())
    setGifPickerOpen(false)
    setMenuOpen(false)
    composerBaselineRef.current = null
    extraContentPadding.value = 0
  }, [clusterId, extraContentPadding])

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

  const missingParentIds = useMemo(
    () =>
      (messages.data ?? [])
        .map((m) => m.reply_to_id)
        .filter((id): id is string => Boolean(id))
        .filter((id) => !loadedById.has(id)),
    [messages.data, loadedById],
  )
  const replyTargets = useReplyTargets(authedClusterId, missingParentIds)
  const replyById = useMemo(() => {
    const map = new Map<string, Message>(loadedById)
    for (const [id, m] of replyTargets.data ?? []) map.set(id, m)
    return map
  }, [loadedById, replyTargets.data])

  const timeline = useMemo(
    () => buildTimeline(messages.data ?? [], signals.data ?? [], votes.data ?? []),
    [messages.data, signals.data, votes.data],
  )
  const rows = useMemo(() => buildRoomRows(timeline, mutedSet), [timeline, mutedSet])

  const history = useRoomHistory({
    clusterId,
    authedClusterId,
    messages,
    rows,
    replyById,
    deepLinkMessageId,
    scroll,
    setError,
  })
  useFollowArrivals(scroll, messages.data, userId)
  useRoomMarkRead({
    clusterId,
    signedIn: authed,
    pinned: scroll.pinned,
    pinnedRef: scroll.pinnedRef,
    messages: messages.data,
    onBackground: closeComposerPanels,
  })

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
    if (!target || target.deleted_at) return undefined
    // Blank values bypass the ?? fallbacks in the quote box and would render
    // a textless white area. The schema allows blank display names and
    // whitespace-only content, so normalize them to the missing-target text.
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
    setEditingId(null)
    setReplyTo(m)
  }

  // Stable handlers for the memoized MessageItem rows: inline closures made
  // every mounted row re-render on each room render, which janked scrolling
  // once several pages of history were loaded.
  const toggleMessageMenu = useStableCallback((messageId: string) => {
    if (menuFor === messageId) {
      setMenuFor(null)
    } else {
      // The sheet shares the window, but a focused composer would sit under
      // it, so dismiss the keyboard first.
      Keyboard.dismiss()
      setMenuFor(messageId)
    }
  })
  const toggleMessageReaction = useStableCallback((messageId: string, emoji: string) => {
    void handleToggleReaction(messageId, emoji)
  })
  const replyToMessage = useStableCallback((m: Message) => startReply(m))
  const jumpToReplyParent = useStableCallback((parentId: string) => history.jumpToReply(parentId))

  async function handleCopyMessage() {
    if (!menuCopyText) return
    const text = menuCopyText
    setMenuFor(null)
    setError(null)
    try {
      await Clipboard.setStringAsync(text)
      successHaptic()
    } catch (e) {
      errorHaptic()
      setError(toErrorMessage(e, 'Could not copy that message.'))
    }
  }

  const replyParentInfo = (() => {
    if (!replyTo) return null
    const info = replyPreview(replyTo)
    return info ? { id: replyTo.id, ...info } : null
  })()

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
    for (const r of signalReplies.data ?? []) {
      map.set(r.signal_id, (map.get(r.signal_id) ?? 0) + 1)
    }
    return map
  }, [signalReplies.data])

  const infoMessage = useMemo(
    () => (infoFor ? (messages.data ?? []).find((m) => m.id === infoFor) ?? null : null),
    [infoFor, messages.data],
  )
  const menuMessage = useMemo(
    () => (menuFor ? (messages.data ?? []).find((m) => m.id === menuFor) ?? null : null),
    [menuFor, messages.data],
  )
  const menuMine = menuMessage?.author_id === userId
  // GIF messages carry the URL in content (`gif:…`), so there is no text to
  // edit. Image captions remain editable. Voice notes are never editable.
  const menuCanEdit = menuMessage
    ? !(menuMessage.content?.startsWith('gif:') ?? false) && !menuMessage.audio_url
    : false
  // Copy mirrors the edit rule but only needs non-blank text: image captions
  // stay copyable, `gif:…` URLs and voice notes never show Copy.
  const menuCopyText = menuMessage?.audio_url || menuMessage?.content?.startsWith('gif:')
    ? null
    : (menuMessage?.content?.trim() ? menuMessage.content : null)
  const editingMessage = useMemo(
    () => (editingId ? (messages.data ?? []).find((m) => m.id === editingId) ?? null : null),
    [editingId, messages.data],
  )
  const editingState = useMemo(
    () => (editingMessage ? { id: editingMessage.id, content: editingMessage.content ?? '' } : null),
    [editingMessage],
  )
  const infoMine = infoMessage?.author_id === userId
  const messageReads = useMessageReads(authedClusterId, infoMine ? (infoMessage?.id ?? null) : null)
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
  // A message can vanish while its sheet is open (deleted or paged out).
  // Clear the stale id so reopening the same message does not take the
  // toggle-close path and need a second tap.
  useEffect(() => {
    if (menuFor && !menuMessage) setMenuFor(null)
    if (infoFor && !infoMessage) setInfoFor(null)
  }, [menuFor, menuMessage, infoFor, infoMessage])

  async function persistSend(content: string) {
    if (!clusterId) return
    await send.mutateAsync({ clusterId, content, replyToId: replyTo?.id ?? undefined })
    setReplyTo(null)
    scroll.scrollToNewest()
  }

  async function persistSendImage(image: PickedImage, caption: string | null) {
    if (!clusterId) return
    const path = await uploadChatImage(clusterId, image.uri, image.mime, image.width, image.height)
    try {
      await send.mutateAsync({ clusterId, content: caption, imageUrl: path, replyToId: replyTo?.id ?? undefined })
      setReplyTo(null)
      scroll.scrollToNewest()
    } catch (e) {
      await deleteChatImage(path).catch(() => {})
      throw e
    }
  }

  async function persistSendGif(gif: Gif) {
    if (!clusterId) return
    await send.mutateAsync({ clusterId, content: `gif:${gif.url}`, replyToId: replyTo?.id ?? undefined })
    setReplyTo(null)
    scroll.scrollToNewest()
  }

  async function persistSendVoice(recording: VoiceRecording) {
    if (!clusterId) return
    await sendVoice.mutateAsync({
      clusterId,
      draft: {
        uri: recording.uri,
        mime: recording.mime,
        durationSec: recording.durationSec,
        waveform: recording.waveform,
      },
      replyToId: replyTo?.id ?? undefined,
    })
    setReplyTo(null)
    scroll.scrollToNewest()
  }

  async function handleToggleReaction(messageId: string, emoji: string) {
    setError(null)
    try {
      await toggleReaction.mutateAsync({ messageId, emoji })
      lightHaptic()
    } catch (e) {
      errorHaptic()
      setError(toErrorMessage(e, 'Could not react to that message.'))
    }
  }

  function startEdit(m: { id: string; audio_url?: string | null }) {
    if (m.audio_url) return
    setMenuFor(null)
    setReplyTo(null)
    setEditingId(m.id)
  }

  function showInfo(m: Message) {
    setMenuFor(null)
    setInfoFor(m.id)
  }

  function startReport(m: Message) {
    setMenuFor(null)
    openReport({
      clusterId,
      targetId: m.author_id,
      targetName: memberMap.get(m.author_id)?.display_name ?? 'Member',
      messageId: m.id,
    })
  }

  async function saveEdit(content: string) {
    const text = content.trim()
    if (!text || !editingId) return
    setError(null)
    try {
      await editMessage.mutateAsync({ messageId: editingId, content: text })
      setEditingId(null)
      successHaptic()
    } catch (e) {
      errorHaptic()
      setError(toErrorMessage(e, 'Could not edit your message.'))
    }
  }

  async function remove(messageId: string) {
    setMenuFor(null)
    setDeleteError(null)
    try {
      await deleteMessage.mutateAsync(messageId)
      successHaptic()
      setDeleteFor(null)
    } catch (e) {
      errorHaptic()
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
      successHaptic()
    } catch (e) {
      errorHaptic()
      setError(toErrorMessage(e, 'Could not raise your signal. Try again.'))
    }
  }

  // Clusters open at formation: every active member enters the room directly.
  // Introductions are an optional in-cluster checklist and never gate access.
  // Only a successful null means "not available" (RLS-filtered): a plain
  // error keeps the spinner instead of discarding room state for home.
  const clusterMissing = cluster.isSuccess && !cluster.data
  useFocusEffect(
    useCallback(() => {
      if (clusterMissing) {
        router.dismissTo('/home')
      }
    }, [clusterMissing]),
  )

  if (!cluster.data) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={t.primary} />
      </SafeAreaView>
    )
  }

  // User-created clusters stay members-tab-only until 3 confirmed members
  // activate them. Unknown membership locks (no unlocked flash on direct
  // nav); a roster error fails open (RLS/RPCs still enforce access).
  if (
    cluster.data?.origin === 'created' &&
    (members.isPending || (members.data ?? []).length < 3) &&
    !members.isError
  ) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: t.background }}>
        <RoomHeader clusterId={clusterId} name={cluster.data.name} subtitle="Created cluster" accentText={accentText} />
        <CreatedPendingGate clusterId={clusterId} confirmedCount={memberCount} loading={members.isPending} />
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: roomBg }}>
      <View style={{ flex: 1 }}>
        <RoomHeader clusterId={clusterId} name={cluster.data.name} subtitle={`${memberCount} members`} accentText={accentText} />

        <View style={{ paddingHorizontal: 16 }}>
          <IntroChecklistBanner key={clusterId} clusterId={clusterId} />
        </View>

        <View style={{ paddingHorizontal: 16 }}>
          <MeetupEntry key={`meetup-${clusterId}`} clusterId={clusterId} callLive={Boolean(call.call)} />
        </View>

        <CallBanner
          call={call}
          initiatorName={(call.call && memberMap.get(call.call.initiated_by)?.display_name) ?? 'A member'}
          onAccent={onAccent}
        />

        <MemberStrip clusterId={clusterId} members={members.data ?? []} userId={userId} />

        <KeyboardGestureArea
          interpolator="ios"
          offset={composerInputHeight}
          style={{ flex: 1 }}
          textInputNativeID={CHAT_INPUT_NATIVE_ID}
        >
        <View style={{ flex: 1 }}>
          {messages.isLoading || myMutes.isLoading ? (
            <View style={{ padding: 16 }}>
              <ActivityIndicator color={t.primary} />
            </View>
          ) : rows.length === 0 ? (
            <View style={{ margin: 16, padding: 32, alignItems: 'center' }}>
              <Text style={{ fontSize: 14, color: t.onSurfaceVariant }}>
                Nothing here yet. Say hello to your cluster.
              </Text>
            </View>
          ) : (
            <FlatList
              ref={scroll.listRef}
              data={rows}
              keyExtractor={(r) => r.key}
              inverted
              // RN default; a smaller window starves the far end of this
              // inverted list and flashes rows on every offset jitter.
              windowSize={21}
              maxToRenderPerBatch={10}
              removeClippedSubviews={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8 }}
              renderScrollComponent={renderScrollComponent}
              onTouchStart={() => {
                if (panelsOpen) closeComposerPanels()
              }}
              onScrollBeginDrag={() => {
                if (panelsOpen) closeComposerPanels()
              }}
              onScrollToIndexFailed={history.onScrollToIndexFailed}
              onScroll={scroll.onScroll}
              scrollEventThrottle={100}
              onEndReached={() => {
                if (history.hasMore && !history.loadingEarlier) history.loadEarlier()
              }}
              onEndReachedThreshold={0.2}
              ListFooterComponent={
                history.hasMore ? (
                  <Pressable
                    onPress={history.loadEarlier}
                    disabled={history.loadingEarlier}
                    style={{
                      alignSelf: 'center',
                      borderWidth: 1,
                      borderColor: t.outlineVariant,
                      backgroundColor: t.surfaceLowest,
                      borderRadius: radii.pill,
                      paddingHorizontal: 20,
                      paddingVertical: 12,
                      minHeight: 48,
                      justifyContent: 'center',
                      marginVertical: 8,
                      opacity: history.loadingEarlier ? 0.6 : 1,
                    }}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }}>
                      {history.loadingEarlier ? 'Loading earlier messages…' : 'Load earlier messages'}
                    </Text>
                  </Pressable>
                ) : undefined
              }
              renderItem={({ item: row }) => {
                const { item, showDay, showAuthor } = row
                if (item.kind === 'signal') {
                  const s = item.data
                  const signalMuted = isMutedAuthor(mutedSet, s.author_id)
                  if (signalMuted && !revealed.has(`signal-${s.id}`)) {
                    return (
                      <MutedPlaceholder
                        name={memberMap.get(s.author_id)?.display_name ?? 'Member'}
                        onToggle={() => toggleReveal(`signal-${s.id}`)}
                        kind="signal"
                      />
                    )
                  }
                  return (
                    <View style={{ gap: 8 }}>
                      {signalMuted ? (
                        <MutedHideBar
                          name={memberMap.get(s.author_id)?.display_name ?? 'Member'}
                          onToggle={() => toggleReveal(`signal-${s.id}`)}
                          kind="signal"
                        />
                      ) : null}
                      <SignalRow
                        signal={s}
                        author={memberMap.get(s.author_id)}
                        isMine={s.author_id === userId}
                        replyCount={replyCount.get(s.id) ?? 0}
                        clusterId={clusterId}
                        showDay={showDay}
                      />
                    </View>
                  )
                }
                if (item.kind === 'vote') {
                  const v = item.data
                  return (
                    <VoteRow
                      vote={v}
                      initiator={memberMap.get(v.initiated_by)}
                      target={v.target_member_id ? memberMap.get(v.target_member_id) : undefined}
                      isMine={v.initiated_by === userId}
                      clusterId={clusterId}
                      showDay={showDay}
                    />
                  )
                }
                const m = item.data
                const messageMuted = isMutedAuthor(mutedSet, m.author_id)
                const parent = replyById.get(m.reply_to_id ?? '')
                const quote =
                  parent && !isMutedAuthor(mutedSet, parent.author_id) ? replyPreview(parent) : undefined
                if (messageMuted && !revealed.has(m.id)) {
                  return (
                    <MutedPlaceholder
                      name={memberMap.get(m.author_id)?.display_name ?? 'Member'}
                      onToggle={() => toggleReveal(m.id)}
                      highlighted={history.jumpHighlightId === m.id}
                    />
                  )
                }
                return (
                  <View style={{ gap: 8 }}>
                    {messageMuted ? (
                      <MutedHideBar
                        name={memberMap.get(m.author_id)?.display_name ?? 'Member'}
                        onToggle={() => toggleReveal(m.id)}
                      />
                    ) : null}
                    <MessageItem
                    message={m}
                    mine={m.author_id === userId}
                    author={memberMap.get(m.author_id)}
                    clusterId={clusterId}
                    reactions={reactionsByMessage.get(m.id) ?? NO_REACTIONS}
                    myReactionKeys={myReactionKeys}
                    members={parseMembers}
                    showDay={showDay}
                    showAuthor={showAuthor}
                    highlighted={history.jumpHighlightId === m.id}
                    replyAuthorName={quote?.authorName}
                    replyPreview={quote?.preview}
                    onPressReplyParent={jumpToReplyParent}
                    onToggleMenu={toggleMessageMenu}
                    onToggleReaction={toggleMessageReaction}
                    onReply={replyToMessage}
                    />
                  </View>
                )
              }}
            />
          )}
          {!scroll.pinned && scroll.newCount > 0 ? (
            <Pressable
              accessibilityLabel={`Jump to ${scroll.newCount} new messages`}
              onPress={scroll.scrollToLatest}
              hitSlop={4}
              style={{
                position: 'absolute',
                bottom: 16,
                alignSelf: 'center',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: t.primary,
                borderRadius: radii.pill,
                paddingHorizontal: 20,
                paddingVertical: 12,
                minHeight: 48,
              }}
            >
              <ArrowDownIcon size={16} color={onAccent} weight="bold" />
              <Text style={{ fontSize: 14, fontWeight: '600', color: onAccent }}>
                {scroll.newCount} new message{scroll.newCount === 1 ? '' : 's'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <KeyboardStickyView
          // Always enabled so the composer follows the native keyboard on
          // every input, including the GIF search field. Focus-gated enablement
          // could desync from the IME and strand the composer in place.
          offset={{ closed: 0, opened: bottom }}
          style={{
            backgroundColor: roomBg,
            paddingHorizontal: 16,
            paddingTop: 8,
            paddingBottom: 8 + bottom,
          }}
        >
          <Composer
            key={clusterId}
            members={parseMembers}
            selfId={userId}
            surfaceColor={composerSurface ?? undefined}
            inputNativeID={CHAT_INPUT_NATIVE_ID}
            gifPickerOpen={gifPickerOpen}
            onPickerOpenChange={handlePickerOpenChange}
            menuOpen={menuOpen}
            onMenuOpenChange={setMenuOpen}
            onInputLayout={handleComposerInputLayout}
            pending={send.isPending}
            raisePending={raise.isPending}
            error={error}
            replyTo={replyParentInfo ?? null}
            editing={editingState}
            editPending={editMessage.isPending}
            onError={setError}
            onSend={persistSend}
            onSaveEdit={(content) => void saveEdit(content)}
            onSendImage={persistSendImage}
            onSendGif={persistSendGif}
            onSendVoice={persistSendVoice}
            onOpenSignal={() => setSignalOpen(true)}
            onStartCall={() => void call.start()}
            callActive={call.active}
            onCancelReply={() => setReplyTo(null)}
            onCancelEdit={() => setEditingId(null)}
          />
        </KeyboardStickyView>
        </KeyboardGestureArea>

        <RaiseSignalModal
          open={signalOpen}
          error={error}
          prompt={signalPrompt}
          pending={raise.isPending}
          onPromptChange={setSignalPrompt}
          onClose={() => setSignalOpen(false)}
          onRaise={() => void handleRaise()}
        />

        <MessageActionsSheet
          open={menuMessage !== null}
          mine={menuMine}
          canEdit={menuCanEdit}
          canCopy={menuCopyText !== null}
          myReactionKeys={myReactionKeys}
          messageId={menuMessage?.id ?? ''}
          onClose={() => setMenuFor(null)}
          onToggleReaction={(messageId, emoji) => void handleToggleReaction(messageId, emoji)}
          onCopy={() => void handleCopyMessage()}
          onReply={() => {
            if (menuMessage) startReply(menuMessage)
          }}
          onInfo={() => {
            if (menuMessage) showInfo(menuMessage)
          }}
          onEdit={() => {
            if (menuMessage) startEdit(menuMessage)
          }}
          onDelete={() => {
            if (menuMessage) {
              setMenuFor(null)
              setDeleteError(null)
              setDeleteFor(menuMessage.id)
            }
          }}
          onReport={() => {
            if (menuMessage) startReport(menuMessage)
          }}
        />

        <MessageInfoModal
          open={infoFor !== null}
          onClose={() => setInfoFor(null)}
          seen={infoMine ? infoSeen : []}
          notSeen={infoMine ? infoNotSeen : []}
          clusterId={clusterId}
          sentAt={infoMessage?.created_at ?? null}
          showReads={infoMine}
        />

        <ConfirmDialog
          open={deleteFor !== null}
          onClose={() => { if (!deleteMessage.isPending) { setDeleteFor(null); setDeleteError(null) } }}
          title="Delete message?"
          body="This removes your message from the cluster chat. This action can't be undone."
          error={deleteError}
          confirmTitle="Delete"
          confirmLoadingTitle="Deleting…"
          loading={deleteMessage.isPending}
          tone="error"
          onConfirm={() => deleteFor && void remove(deleteFor)}
        />
      </View>
    </SafeAreaView>
  )
}
