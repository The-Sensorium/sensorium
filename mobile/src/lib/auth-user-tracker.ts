/**
 * Returns an observer for the signed-in user id. It calls `onUserLeft` when a
 * previously signed-in user is replaced (sign-out, forced revocation, or a
 * different account), so cached data from one user never reaches the next.
 * Token refreshes for the same user and the first sign-in are ignored.
 */
export function createAuthUserTracker(onUserLeft: () => void) {
  let last: string | null = null
  return (userId: string | null) => {
    if (last !== null && last !== userId) onUserLeft()
    last = userId
  }
}
