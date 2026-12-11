import { isNetworkError, isRateLimited, rateLimitMessage, toErrorMessage } from './error'
import { UserFacingError } from './user-facing-error'

export interface PublishPostImage {
  uri: string
  mime: string
  width: number
  height: number
  name: string
}

export interface PublishPostInput {
  /** Stays the same across retries and edits of one unsent post. */
  draftId: string
  clusterId: string
  clusterName?: string
  title: string | null
  content: string | null
  image: PublishPostImage | null
  gifUrl: string | null
}

export type PublicationState = 'sending' | 'offline' | 'sent' | 'failed'

export function publicationState(status: 'idle' | 'pending' | 'success' | 'error', isPaused: boolean): PublicationState {
  if (status === 'success') return 'sent'
  if (status === 'error') return 'failed'
  return isPaused ? 'offline' : 'sending'
}

export function publicationHeadline(state: PublicationState, clusterName?: string): string {
  const target = clusterName ? ` to ${clusterName}` : ''
  if (state === 'sent') return `Posted${target}`
  if (state === 'failed') return `Couldn’t post${target}`
  if (state === 'offline') return 'Waiting for connection'
  return `Posting${target}…`
}

/** What went wrong and what to do, never a raw server or system message. */
export function publicationErrorMessage(error: unknown): string {
  if (isNetworkError(error)) return 'Check your connection and try again.'
  if (isRateLimited(error)) return rateLimitMessage(error, '')
  if (toErrorMessage(error, '') === 'posts_locked') return 'Posting isn’t open to you in this cluster right now.'
  if (error instanceof UserFacingError) return error.message
  return 'Something went wrong. Edit your post and try again.'
}

export function publicationSnippet({ title, content, image }: PublishPostInput): string {
  return title ?? content ?? (image ? 'Photo' : 'GIF')
}
