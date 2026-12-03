import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../app/auth-context'
import { requireSupabase } from '../lib/supabase'
import { getPostsSeenAt, markPostsSeen } from '../lib/posts-seen'

const NEW_POSTS_KEY = ['posts', 'new-count'] as const

/** New posts per cluster since that cluster was last opened in this browser,
 * excluding the caller's own posts. Missing entries mean zero. RLS scopes the
 * counts to active members of unlocked clusters and hides deleted or
 * moderation-hidden posts. */
export function useNewPostsCounts(clusterIds: string[]) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const ids = [...clusterIds].sort()

  return useQuery({
    queryKey: [...NEW_POSTS_KEY, userId ?? 'signed-out', ids.join(',')],
    enabled: userId !== null && ids.length > 0,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    queryFn: async () => {
      const counts = new Map<string, number>()
      if (!userId) return counts
      const supabase = requireSupabase()
      // One HEAD count per cluster keeps each request bounded.
      const rows = await Promise.all(
        ids.map(async (clusterId) => {
          const { count, error } = await supabase
            .from('posts')
            .select('id', { count: 'exact', head: true })
            .eq('cluster_id', clusterId)
            .gt('created_at', getPostsSeenAt(userId, clusterId))
            .neq('author_id', userId)
          if (error) throw error
          return [clusterId, count ?? 0] as const
        }),
      )
      for (const [clusterId, count] of rows) counts.set(clusterId, count)
      return counts
    },
  })
}

/** Total across clusters, for the Posts nav badge. */
export function totalNewPosts(counts: Map<string, number> | undefined): number {
  let sum = 0
  for (const n of counts?.values() ?? []) sum += n
  return sum
}

/** Advance one cluster's Posts watermark and refresh the badges. */
export function useMarkPostsSeen() {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useCallback(
    (clusterId: string) => {
      if (!userId) return
      markPostsSeen(userId, clusterId)
      void queryClient.invalidateQueries({ queryKey: NEW_POSTS_KEY })
    },
    [userId, queryClient],
  )
}
