import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { LiveKitRoom, useRoomContext } from '@livekit/react-native'
import { DisconnectReason, RoomEvent } from 'livekit-client'
import { useStableCallback } from '../../../lib/use-stable-callback'
import { setupCallAudioSession, teardownCallAudioSession } from '../../../lib/call-audio'
import { CallControls } from './CallControls'
import { CallGrid } from './CallGrid'
import { CallHeader } from './CallHeader'

interface ConnectionHandlers {
  onDisconnected: () => void
  onReplaced: () => void
  onReconnecting: () => void
  onReconnected: (sessionSid: string) => void
}

/**
 * Routes the room's connection events. The React Native LiveKitRoom's own
 * onDisconnected drops the reason, so this listens on the room itself: a
 * session replaced by the same account on another device must keep its seat.
 */
function ConnectionWatcher({ onDisconnected, onReplaced, onReconnecting, onReconnected }: ConnectionHandlers) {
  const room = useRoomContext()
  const handleDisconnected = useStableCallback((reason?: DisconnectReason) => {
    if (reason === DisconnectReason.DUPLICATE_IDENTITY) onReplaced()
    else onDisconnected()
  })
  const handleReconnecting = useStableCallback(onReconnecting)
  const handleReconnected = useStableCallback(() => onReconnected(room.localParticipant.sid))
  useEffect(() => {
    room.on(RoomEvent.Disconnected, handleDisconnected)
    room.on(RoomEvent.Reconnecting, handleReconnecting)
    room.on(RoomEvent.Reconnected, handleReconnected)
    return () => {
      room.off(RoomEvent.Disconnected, handleDisconnected)
      room.off(RoomEvent.Reconnecting, handleReconnecting)
      room.off(RoomEvent.Reconnected, handleReconnected)
    }
  }, [room, handleDisconnected, handleReconnecting, handleReconnected])
  return null
}

interface CallSessionProps {
  serverUrl: string
  token: string
  micOn: boolean
  cameraOn: boolean
  elapsed: number
  remaining: number
  warning: boolean
  onDisconnected: () => void
  /** LiveKit replaced this session with the same account on another device. */
  onReplaced: () => void
  /** LiveKit lost the connection and is trying to get it back. */
  onReconnecting: () => void
  /** LiveKit got the connection back, possibly as a new session (its id). */
  onReconnected: (sessionSid: string) => void
  onHangUp: () => void
}

/**
 * The connected call surface. Kept in its own module and lazy-loaded from the
 * call route so the native LiveKit/WebRTC import is never evaluated unless a
 * call is actually joined — Expo Go, where the native module is absent, never
 * reaches this module.
 */
export function CallSession({
  serverUrl,
  token,
  micOn,
  cameraOn,
  elapsed,
  remaining,
  warning,
  onDisconnected,
  onReplaced,
  onReconnecting,
  onReconnected,
  onHangUp,
}: CallSessionProps) {
  const [audioReady, setAudioReady] = useState(false)

  // Route call audio to the loudspeaker (headsets keep precedence, including
  // devices connected mid-call) before the room connects: AudioSession
  // configuration only applies when set prior to connecting, and the room
  // gates on it below. Best-effort: the setup never rejects, so joining is
  // delayed by milliseconds, never blocked.
  useEffect(() => {
    void setupCallAudioSession().finally(() => setAudioReady(true))
    return () => {
      void teardownCallAudioSession()
    }
  }, [])

  return (
    <LiveKitRoom
      serverUrl={serverUrl}
      token={token}
      connect={audioReady}
      audio={micOn}
      video={cameraOn}
    >
      <ConnectionWatcher
        onDisconnected={onDisconnected}
        onReplaced={onReplaced}
        onReconnecting={onReconnecting}
        onReconnected={onReconnected}
      />
      <View style={{ flex: 1 }}>
        <CallHeader elapsed={elapsed} remaining={remaining} warning={warning} />
        <CallGrid />
        <CallControls onHangUp={onHangUp} initialMicOn={micOn} initialCameraOn={cameraOn} />
      </View>
    </LiveKitRoom>
  )
}
