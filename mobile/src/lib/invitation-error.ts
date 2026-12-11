import { isNetworkError, toErrorMessage } from './error'

const CLOSED = 'This invitation is no longer open.'

const MESSAGES: Record<string, string> = {
  cluster_full: 'This cluster is already full.',
  already_in_cluster_of_mode: 'You’re already in a cluster for this mode.',
  invitation_expired: 'This invitation has expired.',
  already_responded: CLOSED,
  invitation_not_current: CLOSED,
  invitation_not_found: CLOSED,
  not_yours: CLOSED,
}

/** Why accepting or declining an invitation failed, never a server code. */
export function invitationErrorMessage(error: unknown, action: 'accept' | 'decline'): string {
  if (isNetworkError(error)) return 'Check your connection and try again.'
  return MESSAGES[toErrorMessage(error, '')] ?? `Could not ${action} the invitation. Please try again.`
}
