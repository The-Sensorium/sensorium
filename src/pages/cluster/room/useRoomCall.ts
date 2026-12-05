import { useEffect, useRef, useState } from 'react'
import {
  useActiveCall,
  useCallParticipants,
  useJoinCall,
  useLeaveCall,
  useStartCall,
} from '../../../features/cluster-calls'
import { toErrorMessage } from '../../../lib/error'

type PreJoin = { kind: 'start' } | { kind: 'join'; callId: string }

export function useRoomCall(clusterId: string, userId: string | null, setError: (error: string | null) => void) {
  const roomClusterId = clusterId === '' ? null : clusterId
  const activeCall = useActiveCall(roomClusterId)
  const callParticipants = useCallParticipants(activeCall.data?.id ?? null)
  const startCall = useStartCall(roomClusterId)
  const joinCall = useJoinCall(roomClusterId)
  const leaveCall = useLeaveCall(roomClusterId)
  const [inCall, setInCall] = useState(false)
  // Audio-first join choices shared with the call overlay. The pre-join
  // dialog edits them; returning to a live call reuses the last choices.
  const [micOnJoin, setMicOnJoin] = useState(true)
  const [cameraOnJoin, setCameraOnJoin] = useState(false)
  const [preJoin, setPreJoin] = useState<PreJoin | null>(null)
  const participants = callParticipants.data ?? []
  const joined = participants.some((p) => p.user_id === userId)
  const pending = startCall.isPending || joinCall.isPending

  useEffect(() => {
    setInCall(false)
    setPreJoin(null)
  }, [clusterId])

  function requestStart() {
    setPreJoin({ kind: 'start' })
  }

  function requestJoin(callId: string) {
    setPreJoin({ kind: 'join', callId })
  }

  // The in-flight join keeps the dialog (and its Cancel, X, backdrop, and
  // Escape paths, which all route through here) locked until the mutation
  // settles, so dismissing mid-join cannot orphan the result.
  function closePreJoin() {
    if (!pending) setPreJoin(null)
  }

  async function confirmPreJoin() {
    const request = preJoin
    if (!request) return
    setError(null)
    try {
      if (request.kind === 'start') {
        await startCall.mutateAsync()
      } else {
        // The live call may have turned over while the dialog was open; join
        // whatever is live now, falling back to the dialog's call so its RPC
        // reports a clean ended error instead of joining nothing.
        const targetId = activeCall.data?.id ?? request.callId
        await joinCall.mutateAsync(targetId)
      }
      setPreJoin(null)
      setInCall(true)
    } catch (e) {
      setError(toErrorMessage(e, request.kind === 'start' ? 'Could not start the call. Try again.' : 'Could not join the call. Try again.'))
    }
  }

  async function hangUp(callId: string) {
    setError(null)
    try {
      await leaveCall.mutateAsync(callId)
    } catch (e) {
      setError(toErrorMessage(e, 'Could not leave the call. Try again.'))
    } finally {
      setInCall(false)
    }
  }

  // Close the overlay only when a call we were in disappears. Tracking the
  // previous call id (not just data presence) avoids closing immediately after
  // Start: the mutation invalidates the query while its cached data is still
  // null, then the refetch supplies the new call.
  const prevCallIdRef = useRef<string | null>(null)
  useEffect(() => {
    const id = activeCall.data?.id ?? null
    const prev = prevCallIdRef.current
    prevCallIdRef.current = id
    if (inCall && prev !== null && id === null) setInCall(false)
  }, [inCall, activeCall.data])

  return {
    call: activeCall.data ?? null,
    participantCount: participants.length,
    joined,
    pending,
    inCall,
    openOverlay: () => setInCall(true),
    micOnJoin,
    setMicOnJoin,
    cameraOnJoin,
    setCameraOnJoin,
    preJoinOpen: preJoin !== null,
    requestStart,
    requestJoin,
    closePreJoin,
    confirmPreJoin,
    hangUp,
  }
}
