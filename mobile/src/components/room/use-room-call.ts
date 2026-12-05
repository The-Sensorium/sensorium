import { router } from 'expo-router'
import {
  useActiveCall,
  useCallParticipants,
  useJoinCall,
  useLeaveCall,
  useStartCall,
} from '../../features/cluster-calls'
import { toErrorMessage } from '../../lib/error'
import { errorHaptic, successHaptic } from '../../lib/haptics'

export function useRoomCall(
  clusterId: string,
  authedClusterId: string | null,
  userId: string | null,
  setError: (error: string | null) => void,
) {
  const activeCall = useActiveCall(authedClusterId)
  const callParticipants = useCallParticipants(activeCall.data?.id ?? null)
  const startCall = useStartCall(authedClusterId)
  const joinCall = useJoinCall(authedClusterId)
  const leaveCall = useLeaveCall(authedClusterId)
  const participants = callParticipants.data ?? []

  function openCall(callId: string) {
    router.push({ pathname: '/cluster/[clusterId]/call', params: { clusterId, callId } })
  }

  async function start() {
    if (!clusterId) return
    if (leaveCall.isPending) return
    setError(null)
    try {
      const callId = await startCall.mutateAsync()
      successHaptic()
      // Starters choose devices on the PreJoin sheet like everyone else.
      openCall(callId)
    } catch (e) {
      errorHaptic()
      setError(toErrorMessage(e, 'Could not start the call. Try again.'))
    }
  }

  async function join(callId: string) {
    setError(null)
    try {
      await joinCall.mutateAsync(callId)
      successHaptic()
      openCall(callId)
    } catch (e) {
      errorHaptic()
      setError(toErrorMessage(e, 'Could not join the call. Try again.'))
    }
  }

  async function leave(callId: string) {
    setError(null)
    try {
      await leaveCall.mutateAsync(callId)
      successHaptic()
    } catch (e) {
      errorHaptic()
      setError(toErrorMessage(e, 'Could not leave the call. Try again.'))
    }
  }

  return {
    call: activeCall.data ?? null,
    participantCount: participants.length,
    joined: participants.some((p) => p.user_id === userId),
    pending: startCall.isPending || joinCall.isPending || leaveCall.isPending,
    leaving: leaveCall.isPending,
    // Start stays hidden while a leave is in flight (shared mutation state from
    // the call screen's hang-up): starting in that window races the pending
    // leave and start_call hands back the not-yet-ended old call.
    active: Boolean(activeCall.data) || leaveCall.isPending,
    // While the live-call query revalidates, its data may describe a call that
    // just ended (e.g. right after hanging up). Acting on it pushes a dead
    // route that bounces straight back, so the banner buttons lock until fresh.
    refreshing: activeCall.isFetching,
    openCall,
    start,
    join,
    leave,
  }
}

export type RoomCall = ReturnType<typeof useRoomCall>
