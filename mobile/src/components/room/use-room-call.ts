import { router } from 'expo-router'
import {
  useActiveCall,
  useCallParticipants,
  useLeaveCall,
  useLeavingCall,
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
  const leaveCall = useLeaveCall(authedClusterId)
  // True while a leave runs anywhere, including the call screen's hang-up.
  const leaving = useLeavingCall(authedClusterId)
  const participants = callParticipants.data ?? []

  // The call screen shows the device choices first and only then starts or
  // joins, so nobody is rung and no seat is taken until the user commits.
  function openCall(callId: string) {
    router.push({ pathname: '/cluster/[clusterId]/call', params: { clusterId, callId } })
  }

  function start() {
    if (!clusterId || leaving) return
    setError(null)
    router.push({ pathname: '/cluster/[clusterId]/call', params: { clusterId } })
  }

  function join(callId: string) {
    setError(null)
    openCall(callId)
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
    pending: leaving,
    leaving,
    // Start stays hidden while a leave is in flight: starting in that window
    // races the pending leave and start_call hands back the not-yet-ended call.
    active: Boolean(activeCall.data) || leaving,
    // While the live-call query revalidates, its data may describe a call that
    // just ended (e.g. right after hanging up), so the banner buttons lock
    // until it is fresh.
    refreshing: activeCall.isFetching,
    openCall,
    start,
    join,
    leave,
  }
}

export type RoomCall = ReturnType<typeof useRoomCall>
