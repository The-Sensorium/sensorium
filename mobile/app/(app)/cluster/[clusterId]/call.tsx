import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router'
import {
  CALL_TOKEN_RATE_LIMITED,
  CALL_WARNING_SECONDS,
  callJoinErrorMessage,
  isCallGoneError,
  useCall,
  useCallParticipants,
  useCallToken,
  useJoinCall,
  useLeaveCall,
  useRetakeCallSeat,
  useStartCall,
} from '../../../../src/features/cluster-calls'
import { useAuth } from '../../../../src/auth-context'
import { PreJoin, type PreJoinChoices } from '../../../../src/components/room/call/PreJoin'
import { isLiveKitAvailable } from '../../../../src/lib/livekit'
import { radii } from '../../../../src/lib/theme-tokens'
import { useTheme } from '../../../../src/lib/use-theme'
import { ClusterThemeProvider } from '../../../../src/lib/cluster-theme'

const CallSession = lazy(() =>
  import('../../../../src/components/room/call/CallSession').then((mod) => ({
    default: mod.CallSession,
  })),
)

function TitleBar() {
  const t = useTheme()
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
      }}
    >
      <Text style={{ fontSize: 17, lineHeight: 22, fontWeight: '600', color: t.onSurface }} accessibilityRole="header">Cluster call</Text>
    </View>
  )
}

function CloseMessage({ message, onClose }: { message: string; onClose: () => void }) {
  const t = useTheme()
  return (
    <>
      <TitleBar />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
        <Text style={{ fontSize: 14, color: t.onSurfaceVariant, textAlign: 'center' }}>{message}</Text>
        <Pressable
          accessibilityLabel="Close"
          accessibilityRole="button"
          onPress={onClose}
          hitSlop={4}
          style={{
            borderWidth: 1,
            borderColor: t.outlineVariant,
            borderRadius: radii.pill,
            paddingHorizontal: 20,
            paddingVertical: 12,
            minHeight: 48,
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }}>Close</Text>
        </Pressable>
      </View>
    </>
  )
}

function Joining() {
  const t = useTheme()
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      <ActivityIndicator color={t.primary} />
      <Text style={{ fontSize: 14, color: t.onSurfaceVariant }}>Joining the call…</Text>
    </View>
  )
}

/**
 * The call route. `callId` joins that call; without it the screen starts (or
 * joins) the cluster's call. Keyed by its params so a reused route always
 * begins at the device choices.
 */
export default function CallScreen() {
  const { clusterId = '', callId = '' } = useLocalSearchParams<{ clusterId: string; callId?: string }>()
  return (
    <ClusterThemeProvider clusterId={clusterId || null}>
      <CallScreenContent key={`${clusterId}:${callId}`} clusterId={clusterId} requestedCallId={callId || null} />
    </ClusterThemeProvider>
  )
}

type Phase = 'choosing' | 'seated' | 'left'

function CallScreenContent({ clusterId, requestedCallId }: { clusterId: string; requestedCallId: string | null }) {
  const t = useTheme()
  const navigation = useNavigation()
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const liveKitReady = isLiveKitAvailable()
  const startCall = useStartCall(clusterId || null)
  const joinCall = useJoinCall(clusterId || null)
  const { mutateAsync: leave } = useLeaveCall(clusterId || null)
  const { mutateAsync: retakeSeat } = useRetakeCallSeat(clusterId || null)

  // Device choices come first; the seat is taken (and, for a new call, the
  // cluster rung) only when the user commits on PreJoin.
  const [phase, setPhase] = useState<Phase>('choosing')
  const [seatCallId, setSeatCallId] = useState<string | null>(null)
  const [choices, setChoices] = useState<PreJoinChoices>({ mic: true, camera: false })
  const [joinError, setJoinError] = useState<string | null>(null)
  // While LiveKit reconnects, and until the seat is taken again after it,
  // a missing seat is expected: the old session's webhook may release it.
  const [relinking, setRelinking] = useState(false)
  const callId = seatCallId ?? requestedCallId
  const call = useCall(callId)
  const participants = useCallParticipants(seatCallId)
  const tokenQuery = useCallToken(seatCallId, liveKitReady)
  const rateLimited =
    tokenQuery.error instanceof Error && tokenQuery.error.message === CALL_TOKEN_RATE_LIMITED

  // The seat this screen holds, and whether it was already let go (left, or
  // taken over by the same account on another device). Refs, because the
  // removal listener and in-flight joins read them outside render.
  const seatRef = useRef<string | null>(null)
  const releasedRef = useRef(false)
  const removedRef = useRef(false)
  const handedOffRef = useRef(false)

  const releaseSeat = useCallback(() => {
    const id = seatRef.current
    if (!id || releasedRef.current) return
    releasedRef.current = true
    void leave(id).catch(() => {})
  }, [leave])

  // Exits are one-shot so repeated triggers never pop an extra screen.
  const exitedRef = useRef(false)
  const exit = useCallback(() => {
    if (exitedRef.current) return
    exitedRef.current = true
    router.back()
  }, [])
  // A call that was over before we joined lands on the room, wherever this
  // screen was opened from (a push, the app-wide ring).
  const exitToRoom = useCallback(() => {
    if (exitedRef.current) return
    exitedRef.current = true
    router.dismissTo({ pathname: '/cluster/[clusterId]/room', params: { clusterId } })
  }, [clusterId])

  // Removing the screen (back, edge swipe, a stack reset) releases the seat.
  // Blur does not: an overlay or a backgrounded app keeps the call. `removed`
  // fires after unmount, so the handler touches refs only and, as React
  // Navigation documents, unsubscribing waits for the next microtask.
  useEffect(() => {
    const unsubscribe = navigation.addListener('removed', () => {
      removedRef.current = true
      releaseSeat()
    })
    return () => queueMicrotask(unsubscribe)
  }, [navigation, releaseSeat])

  // Ends this screen's part in the call: hang-up, LiveKit disconnect, or a
  // failed token. Leaving only removes us; the call ends when the last person
  // leaves. Navigation only happens while focused, so a disconnect in the
  // background releases the seat without moving the user; the focus effect
  // below exits once they come back.
  const finishCall = useCallback(() => {
    setPhase('left')
    releaseSeat()
    if (navigation.isFocused()) exit()
  }, [releaseSeat, navigation, exit])

  // LiveKit dropped this session because the same account joined on another
  // device. The seat belongs to that session now, so keep it.
  const handOff = useCallback(() => {
    releasedRef.current = true
    handedOffRef.current = true
    setPhase('left')
    if (navigation.isFocused()) exit()
  }, [navigation, exit])

  // A full reconnect is a new LiveKit session, and the old one's
  // participant_left may have released the seat in the meantime. Take it
  // again, bound to the new session, and wait for the roster to show it
  // before the seat check resumes. Network errors are retried by the
  // mutation; a seat that cannot be had ends the call for this screen. A
  // hang-up while the retake was in flight gives the seat straight back,
  // unless another device took it over.
  const { refetch: refetchParticipants } = participants
  const handleReconnected = useCallback(
    async (sessionSid: string) => {
      const id = seatRef.current
      if (!id || releasedRef.current) return
      try {
        await retakeSeat({ callId: id, sessionSid })
      } catch {
        setRelinking(false)
        finishCall()
        return
      }
      if (releasedRef.current) {
        if (!handedOffRef.current) void leave(id).catch(() => {})
        return
      }
      await refetchParticipants()
      setRelinking(false)
    },
    [retakeSeat, leave, refetchParticipants, finishCall],
  )

  async function handleJoin(next: PreJoinChoices) {
    setChoices(next)
    setJoinError(null)
    try {
      const id = requestedCallId ? await joinCall.mutateAsync(requestedCallId) : await startCall.mutateAsync()
      seatRef.current = id
      releasedRef.current = false
      // The screen went away while the request was in flight: give the seat back.
      if (removedRef.current) {
        releaseSeat()
        return
      }
      setSeatCallId(id)
      setPhase('seated')
    } catch (e) {
      if (requestedCallId && isCallGoneError(e)) {
        exitToRoom()
        return
      }
      setJoinError(callJoinErrorMessage(e, requestedCallId === null))
    }
  }

  // Call clock: elapsed for the display, remaining against the server-side limit.
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const started = call.data ? Date.parse(call.data.created_at) : Number.NaN
  const expires = call.data ? Date.parse(call.data.expires_at) : Number.NaN
  const elapsed = Number.isFinite(started) ? Math.max(0, Math.floor((now - started) / 1000)) : 0
  const remaining = Number.isFinite(expires) ? Math.max(0, Math.floor((expires - now) / 1000)) : 0
  const warning = Number.isFinite(expires) && remaining <= CALL_WARNING_SECONDS

  // The server side can end our part too: the call ended for everyone (last
  // one out, end_call), its time ran out, or our seat was released under a
  // live session (left from the room banner, removed from the cluster, a ban,
  // LiveKit reporting us gone). Only settled roster data counts; a refetch in
  // flight may predate our seat.
  const seated = phase === 'seated'
  const callGone = call.isSuccess && (call.data === null || call.data.status === 'ended')
  const expired = seated && Number.isFinite(expires) && remaining <= 0
  const rosterSettled = participants.isSuccess && !participants.isFetching && userId !== null
  const amParticipant = (participants.data ?? []).some((p) => p.user_id === userId)
  const seatLost = seated && !relinking && rosterSettled && !amParticipant
  const endedByServer = seated && (callGone || expired || seatLost)
  const over = phase === 'left' || endedByServer

  // The render gate below drops local media at once; this gives back the
  // seat (a no-op when the server already released it) and leaves the screen.
  useEffect(() => {
    if (!endedByServer) return
    releaseSeat()
    if (navigation.isFocused()) exit()
  }, [endedByServer, releaseSeat, navigation, exit])

  // The call we were asked to join was over before we took a seat.
  const goneBeforeJoin = phase === 'choosing' && requestedCallId !== null && callGone
  useEffect(() => {
    if (goneBeforeJoin) exitToRoom()
  }, [goneBeforeJoin, exitToRoom])

  useFocusEffect(
    useCallback(() => {
      if (over) exit()
    }, [over, exit]),
  )

  // Navigate out of a malformed route in an effect rather than during render.
  const missingParams = !clusterId
  useEffect(() => {
    if (missingParams) exit()
  }, [missingParams, exit])

  if (missingParams || over) return null

  if (!liveKitReady) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.background }}>
        <CloseMessage
          message="Calls need the Sensorium development build. Expo Go can’t load the native WebRTC module."
          onClose={exit}
        />
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.background }}>
      {phase === 'choosing' ? (
        <>
          <TitleBar />
          <PreJoin
            initialMicOn={choices.mic}
            initialCameraOn={choices.camera}
            onJoin={(next) => void handleJoin(next)}
            onCancel={exit}
            pending={startCall.isPending || joinCall.isPending}
            error={joinError}
          />
        </>
      ) : tokenQuery.isPending ? (
        <>
          <TitleBar />
          <Joining />
        </>
      ) : tokenQuery.isError || !tokenQuery.data ? (
        <CloseMessage
          message={
            rateLimited
              ? 'Joining too often. Wait a minute and try again.'
              : 'Could not join the call. It may have ended. Try starting a new one.'
          }
          onClose={finishCall}
        />
      ) : (
        <Suspense fallback={<Joining />}>
          <CallSession
            serverUrl={tokenQuery.data.url}
            token={tokenQuery.data.token}
            micOn={choices.mic}
            cameraOn={choices.camera}
            elapsed={elapsed}
            remaining={remaining}
            warning={warning}
            onDisconnected={finishCall}
            onReplaced={handOff}
            onReconnecting={() => setRelinking(true)}
            onReconnected={(sessionSid) => {
              setRelinking(true)
              void handleReconnected(sessionSid)
            }}
            onHangUp={finishCall}
          />
        </Suspense>
      )}
    </SafeAreaView>
  )
}
