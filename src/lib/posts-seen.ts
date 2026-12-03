const PREFIX = 'sensorium:posts-seen:'

export function postsSeenKey(userId: string): string {
  return `${PREFIX}${userId}`
}

export function clusterPostsSeenKey(userId: string, clusterId: string): string {
  return `${PREFIX}${userId}:${clusterId}`
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Storage can be unavailable (private mode, quota); badges then reset per visit.
  }
}

/** A stored watermark is only usable when it parses and is not in the future
 * (clock skew); otherwise a first run would badge the entire history or hide
 * posts until the clock catches up. */
export function resolveSeenAt(stored: string | null, now: Date): string {
  if (stored) {
    const parsed = Date.parse(stored)
    if (!Number.isNaN(parsed) && parsed <= now.getTime()) return stored
  }
  return now.toISOString()
}

/** Device-local Posts watermark for one cluster. A cluster seen for the first
 * time inherits the account-wide watermark (the latest Posts visit anywhere),
 * so joining a cluster does not badge its whole history. */
export function getPostsSeenAt(userId: string, clusterId: string, now = new Date()): string {
  const key = clusterPostsSeenKey(userId, clusterId)
  const stored = read(key) ?? read(postsSeenKey(userId))
  const seenAt = resolveSeenAt(stored, now)
  if (stored !== seenAt || read(key) === null) write(key, seenAt)
  return seenAt
}

export function markPostsSeen(userId: string, clusterId: string, now = new Date()): void {
  const seenAt = now.toISOString()
  write(clusterPostsSeenKey(userId, clusterId), seenAt)
  write(postsSeenKey(userId), seenAt)
}
