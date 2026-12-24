import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useAuth } from '../app/auth-context'
import type { Database } from '../lib/database.types'
import { requireSupabase, type MatchingMode } from '../lib/supabase'
import { profileKey, type Profile } from '../lib/use-profile'

type Cluster = Database['public']['Tables']['clusters']['Row']
export type MatchingStatus = Database['public']['Functions']['get_my_matching_status']['Returns'][number]

export function useMyQueueStatus(enabled = true) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  return useQuery({
    queryKey: ['matching-status', userId ?? 'signed-out'],
    enabled: enabled && userId !== null,
    // Single fetch per mount window: join/leave mutations invalidate
    // explicitly, so a short stale time avoids refetch storms on remount.
    staleTime: 30_000,
    queryFn: async () => {
      if (!userId) throw new Error('Not signed in')
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_my_matching_status')
      if (error) throw error
      return data ?? []
    },
  })
}

export interface MyQueueEntry {
  mode: MatchingMode
  queue_key: string
  waiting: number
}

export function useMyQueueKeys(enabled = true) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  return useQuery({
    queryKey: ['my-queues', userId ?? 'signed-out'],
    enabled: enabled && userId !== null,
    queryFn: async () => {
      if (!userId) throw new Error('Not signed in')
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_my_queue_keys')
      if (error) throw error
      return (data ?? []) as MyQueueEntry[]
    },
  })
}

export interface MyCluster {
  cluster: Cluster
  joinedAt: string
  memberCount: number
}

export function useMyClusters(enabled = true) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  return useQuery({
    queryKey: ['my-clusters', userId ?? 'signed-out'],
    enabled: enabled && userId !== null,
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
    queryFn: async () => {
      if (!userId) throw new Error('Not signed in')
      const supabase = requireSupabase()

      // DB-side count via security-definer RPC (avoids a full-table scan of
      // cluster_members that the previous client-side aggregate performed).
      const { data, error } = await supabase.rpc('get_my_clusters')
      if (error) throw error

      return (data ?? []).map((row) => ({
        cluster: {
          id: row.id,
          name: row.name,
          matching_mode: row.matching_mode,
          mode_label: row.mode_label,
          queue_key: row.queue_key,
          status: row.status,
          origin: row.origin,
          created_by: row.created_by,
          introductions_deadline: row.introductions_deadline,
          introductions_completed_at: row.introductions_completed_at,
          created_at: row.created_at,
          updated_at: row.updated_at,
        } as Cluster,
        joinedAt: row.joined_at,
        memberCount: row.member_count,
      }))
    },
  })
}

export function useClusterMembers(clusterId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['cluster-members', clusterId ?? 'none'],
    enabled: enabled && clusterId !== null,
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
    queryFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_member_profiles', { p_cluster_id: clusterId })
      if (error) throw error
      // get_member_profiles has no ORDER BY, so Postgres may return rows in a
      // different order on every refetch (read receipts invalidate this query
      // constantly). Sort client-side so the presence strip never reshuffles.
      return [...(data ?? [])].sort(
        (a, b) =>
          (a.display_name ?? '').localeCompare(b.display_name ?? '', undefined, {
            sensitivity: 'base',
          }) || String(a.id).localeCompare(String(b.id)),
      )
    },
  })
}

/** Waiting count for a queue, polled at a low frequency. There is no live
 * broadcast sender for queue counts (maybe_form_cluster uses Postgres
 * pg_notify, which never reaches Supabase Realtime Broadcast), so the poll is
 * the live path: 60s interval, paused in background tabs, with focus/reconnect
 * refetch. Same-key mounts share one query via TanStack dedup. */
export function useQueueCount(mode: MatchingMode, queueKey: string | null) {
  const query = useQuery({
    queryKey: ['queue-count', mode, queueKey ?? 'none'],
    enabled: queueKey !== null,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    staleTime: 30_000,
    queryFn: async () => {
      if (!queueKey) return 0
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_queue_count', {
        p_mode: mode,
        p_queue_key: queueKey,
      })
      if (error) throw error
      return data ?? 0
    },
  })

  return {
    count: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

export function useJoinQueue() {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      mode,
      radiusKm,
    }: {
      mode: MatchingMode
      radiusKm?: number
    }) => {
      const supabase = requireSupabase()
      const args = { p_mode: mode } as { p_mode: MatchingMode; p_radius_km?: number }
      if (radiusKm !== undefined) args.p_radius_km = radiusKm
      const { data, error } = await supabase.rpc('join_queue', args)
      if (error) throw error
      return data
    },
    onSuccess: (_data, { mode, radiusKm }) => {
      if (!userId) return
      if (mode === 'local' && radiusKm !== undefined) {
        return refreshLocalQueue(queryClient, userId, { local_radius_km: radiusKm })
      }
      void queryClient.invalidateQueries({ queryKey: ['my-queues', userId] })
      void queryClient.invalidateQueries({ queryKey: ['matching-status', userId] })
    },
  })
}

async function refreshLocalQueue(queryClient: QueryClient, userId: string, patch: Partial<Profile>) {
  queryClient.setQueryData(profileKey(userId), (old: Profile | null | undefined) =>
    old ? { ...old, ...patch } : old,
  )
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: profileKey(userId) }),
    queryClient.invalidateQueries({ queryKey: ['my-queues', userId] }),
    queryClient.invalidateQueries({ queryKey: ['matching-status', userId] }),
    queryClient.invalidateQueries({ queryKey: ['queue-count'] }),
  ])
}

/** Saves a new Local Radius area and drops the old local queue spot in one transaction. */
export function useSetLocalArea() {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ area, countryCode }: { area: string; countryCode: string | null }) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('set_local_area', {
        p_area: area,
        p_country_code: countryCode ?? undefined,
      })
      if (error) throw error
    },
    onSuccess: (_data, { area, countryCode }) => {
      if (!userId) return
      return refreshLocalQueue(queryClient, userId, {
        local_area: area,
        local_country_code: countryCode,
      })
    },
  })
}

/** Leaves the Local Radius queue and clears the saved radius in one transaction. */
export function useLeaveLocalQueue() {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async () => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('leave_local_queue')
      if (error) throw error
    },
    onSuccess: () => {
      if (!userId) return
      return refreshLocalQueue(queryClient, userId, { local_radius_km: null })
    },
  })
}

export function useLeaveQueue() {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (mode: MatchingMode) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('leave_queue', { p_mode: mode })
      if (error) throw error
    },
    onSuccess: () => {
      if (userId) {
        void queryClient.invalidateQueries({ queryKey: ['my-queues', userId] })
        void queryClient.invalidateQueries({ queryKey: ['matching-status', userId] })
      }
    },
  })
}

export interface ClusterFormedNotification {
  id: string
  cluster_id: string | null
  payload: Record<string, unknown> | null
}

/** Latest unread `cluster_formed` notification, for the Home banner + /cluster-created. */
export function useLatestClusterFormed(enabled = true) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  return useQuery({
    queryKey: ['cluster-formed', userId ?? 'signed-out'],
    enabled: enabled && userId !== null,
    queryFn: async () => {
      if (!userId) throw new Error('Not signed in')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('notifications')
        .select('id, cluster_id, payload')
        .eq('user_id', userId)
        .eq('type', 'cluster_formed')
        .is('read_at', null)
        .order('created_at', { ascending: false })
        .limit(1)
      if (error) throw error
      return (data?.[0] as ClusterFormedNotification | undefined) ?? null
    },
  })
}

export const AGE_MIN = 18
export const AGE_MAX = 99
export const LOCAL_AGE_MIN = AGE_MIN
export const LOCAL_AGE_MAX = AGE_MAX
export const OPEN_MIX_AGE_MIN = AGE_MIN
export const OPEN_MIX_AGE_MAX = AGE_MAX

export type AgePrefMode = 'local' | 'open_mix'

export function formatAgePrefs(min: number | null, max: number | null): string {
  if (min == null || max == null) return 'Any age'
  if (min === AGE_MIN && max === AGE_MAX) return 'Any age'
  return `${min} to ${max} years`
}

function compatibleCountRpc(
  mode: AgePrefMode,
): 'get_local_compatible_count' | 'get_open_mix_compatible_count' {
  return mode === 'local' ? 'get_local_compatible_count' : 'get_open_mix_compatible_count'
}

function compatibleCountKey(mode: AgePrefMode): string {
  return mode === 'local' ? 'local-compatible-count' : 'open-mix-compatible-count'
}

/** Saving a range while queued can form a cluster on the server. */
function refreshAfterMatchingRetry(queryClient: QueryClient, userId: string) {
  void queryClient.invalidateQueries({ queryKey: ['my-clusters', userId] })
  void queryClient.invalidateQueries({ queryKey: ['queue-count'] })
}

export function useSetLocalAgePrefs() {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ min, max }: { min: number | null; max: number | null }) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('set_local_age_prefs', {
        p_min: min ?? undefined,
        p_max: max ?? undefined,
      })
      if (error) throw error
    },
    onSuccess: () => {
      if (userId) {
        void queryClient.invalidateQueries({ queryKey: profileKey(userId) })
        void queryClient.invalidateQueries({ queryKey: ['my-queues', userId] })
        void queryClient.invalidateQueries({ queryKey: ['matching-status', userId] })
        void queryClient.invalidateQueries({ queryKey: ['local-compatible-count'] })
        refreshAfterMatchingRetry(queryClient, userId)
      }
    },
  })
}

export function useSetOpenMixAgePrefs() {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ min, max }: { min: number | null; max: number | null }) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('set_open_mix_age_prefs', {
        p_min: min ?? undefined,
        p_max: max ?? undefined,
      })
      if (error) throw error
    },
    onSuccess: () => {
      if (userId) {
        void queryClient.invalidateQueries({ queryKey: profileKey(userId) })
        void queryClient.invalidateQueries({ queryKey: ['my-queues', userId] })
        void queryClient.invalidateQueries({ queryKey: ['matching-status', userId] })
        void queryClient.invalidateQueries({ queryKey: ['open-mix-compatible-count'] })
        refreshAfterMatchingRetry(queryClient, userId)
      }
    },
  })
}

export function useCompatibleCount(
  mode: AgePrefMode,
  queueKey: string | null,
  min: number | null,
  max: number | null,
) {
  const query = useQuery({
    queryKey: [compatibleCountKey(mode), queueKey ?? 'none', min ?? 'any', max ?? 'any'],
    enabled: queueKey !== null,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    staleTime: 30_000,
    // Keep the previous count on screen while a new range fetches, so the
    // line never flashes back to a loading state mid-drag.
    placeholderData: keepPreviousData,
    queryFn: async () => {
      if (!queueKey) return 0
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc(compatibleCountRpc(mode), {
        p_queue_key: queueKey,
        p_min: min ?? undefined,
        p_max: max ?? undefined,
      })
      if (error) throw error
      return data ?? 0
    },
  })

  return {
    count: query.data ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
  }
}

export function useLocalCompatibleCount(
  queueKey: string | null,
  min: number | null,
  max: number | null,
) {
  return useCompatibleCount('local', queueKey, min, max)
}

export function useOpenMixCompatibleCount(
  queueKey: string | null,
  min: number | null,
  max: number | null,
) {
  return useCompatibleCount('open_mix', queueKey, min, max)
}

/** Match-count line for a local or open_mix queue card's preferences row.
 * Reports how many *other* waiters match saved narrowed prefs (same RPC the
 * preferences sheet uses). Returns null for other modes, Any-age prefs
 * (null/null or full-span 18/99), and until the first count loads. Across
 * range changes the previous count is kept (keepPreviousData) instead of
 * flashing to nothing. */
export function useLocalMatchLine(
  mode: MatchingMode,
  queueKey: string | null,
  min: number | null,
  max: number | null,
): string | null {
  const filterable = mode === 'local' || mode === 'open_mix'
  const narrowed =
    filterable && min != null && max != null && !(min === AGE_MIN && max === AGE_MAX)
  const compat = useCompatibleCount(
    mode === 'open_mix' ? 'open_mix' : 'local',
    narrowed ? queueKey : null,
    min,
    max,
  )
  if (!narrowed || compat.count == null) return null
  return compat.count === 1 ? '1 other match' : `${compat.count} other matches`
}
