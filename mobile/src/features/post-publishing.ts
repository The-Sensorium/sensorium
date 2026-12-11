import { useMutationState, useQueryClient } from '@tanstack/react-query'
import { errorHaptic, successHaptic } from '../lib/haptics'
import { publicationState, type PublicationState, type PublishPostInput } from '../lib/post-publication'
import {
  discardPublication,
  PUBLISH_POST_KEY,
  startPublication,
  type PublishDeps,
} from '../lib/publish-queue'
import { requireSupabase } from '../lib/supabase'
import { uploadPostImage } from './posts'

async function sendPost({ clusterId, title, content, image, gifUrl }: PublishPostInput): Promise<void> {
  const imageUrl = image
    ? await uploadPostImage(clusterId, image.uri, image.mime, image.width, image.height)
    : undefined
  const { error } = await requireSupabase().rpc('create_post', {
    p_cluster_id: clusterId,
    p_content: content ?? undefined,
    p_image_url: imageUrl,
    p_gif_url: gifUrl ?? undefined,
    p_title: title ?? undefined,
  })
  if (error) throw error
}

const deps: PublishDeps = { send: sendPost, onSent: successHaptic, onFailed: errorHaptic }

/** Posts are created by mutations that live in the query client, not in the
 * composer, so they finish after it closes. */
export function usePublishActions() {
  const queryClient = useQueryClient()
  return {
    publish: (input: PublishPostInput) => startPublication(queryClient, deps, input),
    discard: (input: PublishPostInput) => discardPublication(queryClient, input),
    dismissSent: (mutationId: number) => {
      const cache = queryClient.getMutationCache()
      const mutation = cache.getAll().find((m) => m.mutationId === mutationId)
      if (mutation) cache.remove(mutation)
    },
  }
}

export interface PostPublication {
  mutationId: number
  input: PublishPostInput
  state: PublicationState
  error: unknown
}

/** Posts being sent, just sent, or failed. */
export function usePostPublications(): PostPublication[] {
  return useMutationState({
    filters: { mutationKey: PUBLISH_POST_KEY },
    select: (mutation) => ({
      mutationId: mutation.mutationId,
      input: mutation.state.variables as PublishPostInput,
      state: publicationState(mutation.state.status, mutation.state.isPaused),
      error: mutation.state.error,
    }),
  })
}
