import { isNetworkError, toErrorMessage } from './error'

const MESSAGES: Record<string, string> = {
  rate_limited: 'You’ve voted or started votes too many times. Please wait a bit and try again.',
  vote_not_available: 'This vote has already closed. Pull down to refresh.',
  invalid_name: 'Use a name between 1 and 50 characters.',
  target_not_member: 'They’re no longer in this cluster.',
  not_a_member: 'You’re no longer in this cluster.',
  account_inactive: 'Your account is restricted right now, so you can’t vote.',
}

/** Why casting or starting a vote failed, never a server code. */
export function voteErrorMessage(error: unknown, action: 'cast your vote' | 'start the vote'): string {
  if (isNetworkError(error)) return 'Check your connection and try again.'
  return MESSAGES[toErrorMessage(error, '')] ?? `Could not ${action}. Please try again.`
}
