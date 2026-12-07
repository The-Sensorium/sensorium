import { useEffect, useRef, useState } from 'react'
import {
  useActiveCall,
  useCallParticipants,
  useJoinCall,
  useLeaveCall,
  useRetakeCallSeat,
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
  const retakeSeat = useRetakeCallSeat(roomClusterId)
  // The call this tab is connected to. The overlay only shows while it is the
  // cluster's live call, so a call that turns over is never auto-joined.
  const [inCallId, setInCallId] = useState<string | null>(null)
  // Audio-first join choices shared with the call overlay. The pre-join
  // dialog edits them; returning to a live call reuses the last choices.
  const [micOnJoin, setMicOnJoin] = useState(true)
  const [cameraOnJoin, setCameraOnJoin] = useState(false)
  const [preJoin, setPreJoin] = useState<PreJoin | null>(null)
  // One leave per call: hanging up closes the overlay, and LiveKit then
  // reports its own disconnect for the same call.
  const leftCallIdRef = useRef<string | null>(null)
  const participants = callParticipants.data ?? []
  const joined = participants.some((p) => p.user_id === userId)
  const pending = startCall.isPending || joinCall.isPending
  const call = activeCall.data ?? null
  const liveCallId = call?.id ?? null

  useEffect(() => {
    setInCallId(null)
    setPreJoin(null)
  }, [clusterId])

  // Close the overlay once the live call moves off the one we are in (ended,
  // or replaced by a newer call). Right after Start or Join the cached live
  // call can still be the old value until the refetch lands, so only a change
  // after our call has been seen as live counts.
  const seenLiveRef = useRef(false)
  useEffect(() => {
    if (inCallId === null) {
      seenLiveRef.current = false
      return
    }
    if (liveCallId === inCallId) {
      seenLiveRef.current = true
    } else if (seenLiveRef.current) {
      seenLiveRef.current = false
      setInCallId(null)
    }
  }, [inCallId, liveCallId])

  function enterCall(callId: string) {
    leftCallIdRef.current = null
    setInCallId(callId)
  }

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
      let callId: string
      if (request.kind === 'start') {
        callId = await startCall.mutateAsync()
      } else {
        // The live call may have turned over while the dialog was open; join
        // whatever is live now, falling back to the dialog's call so its RPC
        // reports a clean ended error instead of joining nothing.
        callId = await joinCall.mutateAsync(liveCallId ?? request.callId)
      }
      setPreJoin(null)
      enterCall(callId)
    } catch (e) {
      setError(toErrorMessage(e, request.kind === 'start' ? 'Could not start the call. Try again.' : 'Could not join the call. Try again.'))
    }
  }

  // Closing the overlay first drops the media connection at once, so others
  // never see a frozen tile while the leave request is in flight.
  async function hangUp(callId: string) {
    if (leftCallIdRef.current === callId) return
    leftCallIdRef.current = callId
    setInCallId(null)
    setError(null)
    try {
      await leaveCall.mutateAsync(callId)
    } catch (e) {
      setError(toErrorMessage(e, 'Could not leave the call. Try again.'))
    }
  }

  // Returning to a live call takes the seat again first: it may have been
  // released while the overlay was closed (a cleanup, or another device
  // leaving), and media without a seat is removed by the server.
  async function returnToCall() {
    if (!call) return
    const callId = call.id
    setError(null)
    try {
      await joinCall.mutateAsync(callId)
      enterCall(callId)
    } catch (e) {
      setError(toErrorMessage(e, 'Could not join the call. Try again.'))
    }
  }

  // After a reconnect the old LiveKit session may have released the seat, so
  // take it again, bound to the new session. Network errors are retried by
  // the mutation; a seat that cannot be had hangs up so the media never
  // outlives it. A hang-up while the retake was in flight gives the seat
  // straight back.
  async function reclaimSeat(callId: string, sessionSid: string) {
    if (leftCallIdRef.current === callId) return
    try {
      await retakeSeat.mutateAsync({ callId, sessionSid })
    } catch (e) {
      if (leftCallIdRef.current === callId) return
      await hangUp(callId)
      setError(toErrorMessage(e, 'You lost your place in the call. Join again.'))
      return
    }
    if (leftCallIdRef.current === callId) {
      try {
        await leaveCall.mutateAsync(callId)
      } catch (e) {
        setError(toErrorMessage(e, 'Could not leave the call. Try again.'))
      }
    }
  }

  // LiveKit dropped this tab because the same account joined from another tab
  // or device. The seat now belongs to that session, so keep it.
  function replacedElsewhere() {
    setInCallId(null)
    setError('You joined this call on another device.')
  }

  return {
    call,
    participantCount: participants.length,
    joined,
    pending,
    inCall: call !== null && inCallId === call.id,
    returnToCall,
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
    replacedElsewhere,
    reclaimSeat,
  }
}
