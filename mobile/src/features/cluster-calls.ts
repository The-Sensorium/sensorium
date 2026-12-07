import { useEffect } from 'react'
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isNetworkError } from '../lib/error'
import { requireSupabase } from '../lib/supabase'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../lib/database.types'

export type Call = Database['public']['Tables']['calls']['Row']
export type CallParticipant = Database['public']['Tables']['call_participants']['Row']

export const MAX_CALL_PARTICIPANTS = 8
export const CALL_TOKEN_FUNCTION = 'create-call-token'
export const CALL_TOKEN_STALE_MS = 8 * 60 * 1000
/** Show the "time left" warning inside the last five minutes of a call. */
export const CALL_WARNING_SECONDS = 5 * 60

/**
 * The LiveKit room for a cluster call: unique per call so a lingering connection
 * from a previous call in the same cluster can't appear in a new one. Mirrored
 * by the create-call-token Edge Function and the web app.
 */
export function buildCallRoomName(clusterId: string, callId: string): string {
  return `cluster:${clusterId}:${callId}`
}

/** The cluster's live call (ringing or active), if any. Ended calls stay hidden. */
export function useActiveCall(clusterId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['active-call', clusterId ?? 'none'],
    enabled: enabled && clusterId !== null,
    queryFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('calls')
        .select('*')
        .eq('cluster_id', clusterId)
        .in('status', ['ringing', 'active'])
        .order('created_at', { ascending: false })
        .limit(1)
      if (error) throw error
      return ((data ?? []) as Call[])[0] ?? null
    },
  })
}

/** Newest ringing call the user did not start, or null. */
export function pickIncomingCall(calls: Call[], userId: string | null): Call | null {
  if (!userId) return null
  return calls.find((c) => c.status === 'ringing' && c.initiated_by !== userId) ?? null
}

/** Realtime takes at most 100 values in an `in` filter. */
export const CALL_FILTER_MAX_CLUSTERS = 100

/**
 * Realtime filter for `calls` changes in the given clusters, or null when there
 * is nothing to follow. Sorted so the same set always yields the same channel.
 */
export function incomingCallsFilter(clusterIds: readonly string[]): string | null {
  const ids = [...new Set(clusterIds)].sort().slice(0, CALL_FILTER_MAX_CLUSTERS)
  if (ids.length === 0) return null
  return `cluster_id=in.(${ids.join(',')})`
}

/**
 * Channel name for the incoming-call listener. It must change with the cluster
 * set, because the Realtime client hands back a channel that shares a name
 * while a removed one is still closing, but a filter of up to 100 ids is too
 * long for a topic, so the name carries a short hash of it.
 */
export function incomingCallsChannelName(userId: string, filter: string): string {
  let hash = 5381
  for (let i = 0; i < filter.length; i++) hash = (Math.imul(hash, 33) ^ filter.charCodeAt(i)) >>> 0
  return `incoming-calls:${userId}:${hash.toString(36)}`
}

/**
 * The call that should ring this user wherever they are. Reads at mount and on
 * foreground, then follows `calls` changes in the user's clusters so a new
 * ring, a first join, or an end updates without leaving the screen. Filtering
 * the subscription by cluster keeps Realtime from checking every call in the
 * app against every connected member.
 */
export function useRingingCall(userId: string | null, clusterIds: readonly string[]) {
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['incoming-call', userId ?? 'none'],
    enabled: userId !== null,
    staleTime: 0,
    queryFn: async () => {
      if (!userId) throw new Error('Not signed in')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('calls')
        .select('*')
        .eq('status', 'ringing')
        .neq('initiated_by', userId)
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false })
        .limit(5)
      if (error) throw error
      return pickIncomingCall((data ?? []) as Call[], userId)
    },
  })

  const filter = incomingCallsFilter(clusterIds)
  useEffect(() => {
    if (!userId || !filter) return
    return followIncomingCalls(requireSupabase(), userId, filter, () => {
      void queryClient.invalidateQueries({ queryKey: ['incoming-call', userId] })
    })
  }, [userId, filter, queryClient])

  return query
}

/**
 * Subscribes to new and changed calls that match `filter` and returns the
 * cleanup. Both bindings carry the filter, so Realtime only checks calls in
 * the user's clusters.
 */
export function followIncomingCalls(
  supabase: Pick<SupabaseClient, 'channel' | 'removeChannel'>,
  userId: string,
  filter: string,
  onChange: () => void,
): () => void {
  const channel = supabase
    .channel(incomingCallsChannelName(userId, filter))
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'calls', filter }, onChange)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'calls', filter }, onChange)
    .subscribe()
  return () => {
    void supabase.removeChannel(channel)
  }
}

/**
 * A single call by id (for the call screen's timer / ended state). Kept fresh
 * by the cluster channel's `calls` updates and by the call mutations.
 */
export function useCall(callId: string | null) {
  return useQuery({
    queryKey: ['call', callId ?? 'none'],
    enabled: callId !== null,
    queryFn: async () => {
      if (!callId) throw new Error('No call')
      const supabase = requireSupabase()
      const { data, error } = await supabase.from('calls').select('*').eq('id', callId).maybeSingle()
      if (error) throw error
      return (data as Call | null) ?? null
    },
  })
}

/** Who has joined a call and not left. */
export function useCallParticipants(callId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['call-participants', callId ?? 'none'],
    enabled: enabled && callId !== null,
    queryFn: async () => {
      if (!callId) throw new Error('No call')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('call_participants')
        .select('*')
        .eq('call_id', callId)
        .is('left_at', null)
      if (error) throw error
      return (data ?? []) as CallParticipant[]
    },
  })
}

function invalidateCall(queryClient: ReturnType<typeof useQueryClient>, clusterId: string, callId?: string) {
  void queryClient.invalidateQueries({ queryKey: ['active-call', clusterId] })
  if (callId) {
    void queryClient.invalidateQueries({ queryKey: ['call-participants', callId] })
    void queryClient.invalidateQueries({ queryKey: ['call', callId] })
  }
}

/** Start a call, or return the live one if the cluster already has it. */
export function useStartCall(clusterId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('start_call', { p_cluster_id: clusterId })
      if (error) throw error
      return data as string
    },
    onSuccess: (callId) => {
      if (clusterId) invalidateCall(queryClient, clusterId, callId)
    },
  })
}

/** Join a live call as the current user. */
export function useJoinCall(clusterId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (callId: string) => {
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('join_call', { p_call_id: callId })
      if (error) throw error
      return data as string
    },
    onSuccess: (callId) => {
      if (clusterId) invalidateCall(queryClient, clusterId, callId)
    },
  })
}

/** The call was over before the user could take a seat. */
export function isCallGoneError(error: unknown): boolean {
  const message = errorText(error)
  return message.includes('call_ended') || message.includes('call_not_found')
}

/** Copy for a failed start or join on the call screen. */
export function callJoinErrorMessage(error: unknown, starting: boolean): string {
  const message = errorText(error)
  if (message.includes('call_full')) return `This call is full (${MAX_CALL_PARTICIPANTS} people).`
  if (message.includes('rate_limited')) return 'You’re starting calls too often. Wait a bit and try again.'
  if (message.includes('cluster_archived')) return 'This cluster is archived, so calls are off.'
  return starting ? 'Could not start the call. Try again.' : 'Could not join the call. Try again.'
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message.toLowerCase()
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message.toLowerCase()
  }
  return typeof error === 'string' ? error.toLowerCase() : ''
}

function leaveCallKey(clusterId: string | null) {
  return ['leave-call', clusterId ?? 'none']
}

/**
 * Whether any screen is still leaving a call in this cluster. Each useMutation
 * tracks only its own calls, so this reads the shared mutation cache instead:
 * a hang-up on the call screen must keep the room's Start and Join locked
 * until the old call is released, or start_call would hand back the dying call.
 */
export function useLeavingCall(clusterId: string | null): boolean {
  return useIsMutating({ mutationKey: leaveCallKey(clusterId) }) > 0
}

/**
 * Takes the seat again after LiveKit reconnects and binds it to the current
 * LiveKit session (an empty id leaves it unbound). A network error is
 * retried with the query client's backoff, and the mutation pauses while
 * offline; any other error means the seat cannot be had.
 */
export function useRetakeCallSeat(clusterId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ callId, sessionSid }: { callId: string; sessionSid: string }) => {
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('retake_call_seat', { p_call_id: callId, p_livekit_sid: sessionSid })
      if (error) throw error
      return data as string
    },
    retry: (failureCount, error) => failureCount < 3 && isNetworkError(error),
    onSuccess: (callId) => {
      if (clusterId) invalidateCall(queryClient, clusterId, callId)
    },
  })
}

/** Leave a call. Only the caller leaves; the call ends when the last person does. */
export function useLeaveCall(clusterId: string | null) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: leaveCallKey(clusterId),
    mutationFn: async (callId: string) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('leave_call', { p_call_id: callId })
      if (error) throw error
    },
    onSuccess: (_, callId) => {
      if (clusterId) invalidateCall(queryClient, clusterId, callId)
    },
  })
}

export interface CallToken {
  token: string
  url: string
}

/** Thrown when the call-token mint hits its rate limit. */
export const CALL_TOKEN_RATE_LIMITED = 'rate_limited'

/**
 * Maps an edge-function invoke failure to a thrown error, isolating the
 * rate-limit case (HTTP 429) so callers can tell the user to wait instead of
 * showing a generic join failure. The Supabase client surfaces HTTP failures
 * as FunctionsHttpError, which carries the status on `context` (the
 * Response), not on itself; plain-object shapes are accepted too.
 */
export function toCallTokenError(error: unknown): Error {
  if (statusOf(error) === 429) return new Error(CALL_TOKEN_RATE_LIMITED)
  if (error instanceof Error) return error
  return new Error('No token')
}

function statusOf(error: unknown): number | null {
  if (typeof error !== 'object' || error === null) return null
  if ('status' in error && typeof error.status === 'number') return error.status
  if ('context' in error) {
    const context = error.context
    if (typeof context === 'object' && context !== null && 'status' in context) {
      return typeof context.status === 'number' ? context.status : null
    }
  }
  return null
}

/**
 * A short-lived LiveKit token for a call, minted by the create-call-token Edge
 * Function after it re-checks membership. Fetched only when the user opts into
 * a call, never speculatively.
 */
export function useCallToken(callId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['call-token', callId ?? 'none'],
    enabled: enabled && callId !== null,
    staleTime: CALL_TOKEN_STALE_MS,
    queryFn: async () => {
      if (!callId) throw new Error('No call')
      const supabase = requireSupabase()
      const { data, error } = await supabase.functions.invoke<CallToken>(CALL_TOKEN_FUNCTION, {
        body: { call_id: callId },
      })
      if (error) throw toCallTokenError(error)
      if (!data?.token || !data?.url) throw new Error('No token')
      return data
    },
  })
}
