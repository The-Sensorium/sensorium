import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../app/auth-context'
import type { Database } from '../lib/database.types'
import { requireSupabase } from '../lib/supabase'

type Cluster = Database['public']['Tables']['clusters']['Row']
export type IntroProgressRow = Database['public']['Functions']['get_intro_progress']['Returns'][number]
export type IntroQuestion = Database['public']['Functions']['get_intro_questions']['Returns'][number]

/** "What are you hoping to get from this cluster?" only makes sense per cluster, so it is never carried over. */
const CLUSTER_SPECIFIC_QUESTION_ID = 5

/** Reads a cluster row (RLS: caller must be an active member). */
export function useCluster(clusterId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['cluster', clusterId ?? 'none'],
    enabled: enabled && clusterId !== null,
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
    queryFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('clusters')
        .select('*')
        .eq('id', clusterId)
        .maybeSingle()
      if (error) throw error
      return (data ?? null) as Cluster | null
    },
  })
}

/** The signed-in user's membership row in a cluster (intro_completed_at, joined_at). */
export function useMyMembership(clusterId: string | null, enabled = true) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  return useQuery({
    queryKey: ['cluster-membership', clusterId ?? 'none', userId ?? 'signed-out'],
    enabled: enabled && clusterId !== null && userId !== null,
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async () => {
      if (!clusterId || !userId) throw new Error('No cluster or user')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('cluster_members')
        .select('cluster_id, user_id, joined_at, intro_completed_at')
        .eq('cluster_id', clusterId)
        .eq('user_id', userId)
        .maybeSingle()
      if (error) throw error
      return data ?? null
    },
  })
}

export function useIntroQuestions(enabled = true) {
  return useQuery({
    queryKey: ['intro-questions'],
    enabled,
    queryFn: async () => {
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_intro_questions')
      if (error) throw error
      return (data ?? []) as IntroQuestion[]
    },
  })
}

/**
 * The signed-in user's latest answers from their other clusters, to prefill a
 * first-time intro form (RLS: members can always read their own answers).
 * Never cached past unmount, so a form always starts from the latest edits.
 */
export function usePreviousIntroAnswers(clusterId: string | null, enabled = true) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  return useQuery({
    queryKey: ['previous-intro-answers', clusterId ?? 'none', userId ?? 'signed-out'],
    enabled: enabled && clusterId !== null && userId !== null,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      if (!clusterId || !userId) throw new Error('No cluster or user')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('intro_answers')
        .select('question_id, answer')
        .eq('user_id', userId)
        .neq('cluster_id', clusterId)
        .neq('question_id', CLUSTER_SPECIFIC_QUESTION_ID)
        .order('created_at', { ascending: false })
      if (error) throw error
      const latest = new Map<number, string>()
      for (const row of data ?? []) {
        if (!latest.has(row.question_id)) latest.set(row.question_id, row.answer)
      }
      return [...latest].map(([question_id, answer]) => ({ question_id, answer }))
    },
  })
}

/** Who has/hasn't completed their intro. Polls every 10s (no realtime channel yet in M6). */
export function useIntroProgress(clusterId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['intro-progress', clusterId ?? 'none'],
    enabled: enabled && clusterId !== null,
    staleTime: 10_000,
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_intro_progress', { p_cluster_id: clusterId })
      if (error) throw error
      return (data ?? []) as IntroProgressRow[]
    },
  })
}

export function useSubmitIntroAnswers() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ clusterId, answers }: { clusterId: string; answers: Record<number, string> }) => {
      const supabase = requireSupabase()
      const payload = Object.entries(answers).map(([questionId, answer]) => ({
        question_id: Number(questionId),
        answer,
      }))
      const { error } = await supabase.rpc('submit_intro_answers', {
        p_cluster_id: clusterId,
        p_answers: payload,
      })
      if (error) throw error
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['intro-progress', variables.clusterId] })
      void queryClient.invalidateQueries({ queryKey: ['cluster-membership', variables.clusterId] })
      void queryClient.invalidateQueries({ queryKey: ['cluster', variables.clusterId] })
      void queryClient.invalidateQueries({ queryKey: ['my-clusters'] })
      void queryClient.invalidateQueries({ queryKey: ['member-intro-answers', variables.clusterId] })
    },
  })
}
