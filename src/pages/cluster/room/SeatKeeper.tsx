import { useEffect } from 'react'
import { useRoomContext } from '@livekit/components-react'
import { RoomEvent } from 'livekit-client'

/**
 * Retakes the seat after LiveKit reconnects, with the current session id. A
 * full reconnect starts a new LiveKit session, and the old session's
 * participant_left webhook may have released the seat while the network was
 * down.
 */
export function SeatKeeper({ onReconnected }: { onReconnected: (sessionSid: string) => void }) {
  const room = useRoomContext()
  useEffect(() => {
    const handle = () => onReconnected(room.localParticipant.sid)
    room.on(RoomEvent.Reconnected, handle)
    return () => {
      room.off(RoomEvent.Reconnected, handle)
    }
  }, [room, onReconnected])
  return null
}
