import type { Mutation, QueryClient } from '@tanstack/react-query'
import type { PublishPostInput } from './post-publication'

export const PUBLISH_POST_KEY = ['publish-post']

export interface PublishDeps {
  send: (input: PublishPostInput) => Promise<void>
  onSent: () => void
  onFailed: () => void
}

function attemptsFor(queryClient: QueryClient, draftId: string) {
  return queryClient
    .getMutationCache()
    .findAll({ mutationKey: PUBLISH_POST_KEY })
    .filter((m) => (m.state.variables as PublishPostInput | undefined)?.draftId === draftId) as Mutation[]
}

/** Send a new, retried or edited post. Does nothing while that post is already
 * being sent, so a repeated press cannot publish it twice. */
export function startPublication(queryClient: QueryClient, deps: PublishDeps, input: PublishPostInput): boolean {
  const cache = queryClient.getMutationCache()
  const previous = attemptsFor(queryClient, input.draftId)
  if (previous.some((m) => m.state.status === 'pending')) return false
  previous.forEach((m) => cache.remove(m))
  // A confirmation is old news once another post is on its way.
  cache
    .findAll({ mutationKey: PUBLISH_POST_KEY, status: 'success' })
    .forEach((m) => cache.remove(m))
  const mutation: Mutation<void, Error, PublishPostInput> = cache.build(queryClient, {
    mutationKey: PUBLISH_POST_KEY,
    // A failed post stays until the author retries or discards it.
    gcTime: Infinity,
    mutationFn: deps.send,
    // Returned so the post counts as sent only once the feed has it.
    onSuccess: async (_data: void, { clusterId }: PublishPostInput) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cluster-posts', clusterId] }),
        queryClient.invalidateQueries({ queryKey: ['post-counts', clusterId] }),
        queryClient.invalidateQueries({ queryKey: ['recent-posts'] }),
      ])
      deps.onSent()
      // Finished behind a newer post: drop it, so its confirmation cannot
      // surface later.
      if (cache.findAll({ mutationKey: PUBLISH_POST_KEY }).at(-1) !== (mutation as Mutation)) {
        cache.remove(mutation as Mutation)
      }
    },
    onError: deps.onFailed,
  })
  // The failure is read from the mutation's state.
  void mutation.execute(input).catch(() => undefined)
  return true
}

/** Drop an unsent post, including one queued for a connection. A send already
 * on its way cannot be taken back. */
export function discardPublication(queryClient: QueryClient, { draftId }: PublishPostInput): boolean {
  const cache = queryClient.getMutationCache()
  const attempts = attemptsFor(queryClient, draftId)
  if (attempts.some((m) => m.state.status === 'pending' && !m.state.isPaused)) return false
  attempts.forEach((m) => cache.remove(m))
  return true
}
