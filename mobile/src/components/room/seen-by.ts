export interface SeenByMember {
  id: string
  display_name: string
  avatar_url: string | null
  avatar_thumb_url?: string | null
  read_at: string | null
}

export interface ReadMember {
  id: string
  display_name: string
  avatar_url: string | null
  avatar_thumb_url?: string | null
  read_at: string
}

interface PlainMember {
  id: string
  display_name: string
  avatar_url: string | null
  avatar_thumb_url?: string | null
}

interface DatedMessage {
  created_at: string
  author_id: string
}

export function seenByMembers(reads: readonly ReadMember[], excludeAuthorId: string): SeenByMember[] {
  return [...reads]
    .filter((r) => r.id !== excludeAuthorId)
    .map((r) => ({ id: r.id, display_name: r.display_name, avatar_url: r.avatar_url, avatar_thumb_url: r.avatar_thumb_url ?? null, read_at: r.read_at }))
    .sort((a, b) => (b.read_at ?? '').localeCompare(a.read_at ?? ''))
}

export function notSeenByMembers(
  message: DatedMessage,
  members: readonly PlainMember[],
  readUserIds: ReadonlySet<string>,
): SeenByMember[] {
  return members
    .filter((m) => m.id !== message.author_id && !readUserIds.has(m.id))
    .map((m) => ({ id: m.id, display_name: m.display_name, avatar_url: m.avatar_url, avatar_thumb_url: m.avatar_thumb_url ?? null, read_at: null }))
}

/** Read receipts are deleted 90 days after they are recorded (migration 0230). */
export const READ_RECEIPT_RETENTION_DAYS = 90

export const READ_RECEIPTS_EXPIRED_COPY =
  'Read receipts are kept for 90 days, so this message no longer shows who has seen it.'

/**
 * True once a message is old enough that its receipts may have been deleted.
 * Message info then shows a note instead of lists that would put readers under
 * "Not seen yet".
 */
export function readReceiptsExpired(createdAt: string, now: number = Date.now()): boolean {
  return now - new Date(createdAt).getTime() >= READ_RECEIPT_RETENTION_DAYS * 24 * 60 * 60 * 1000
}
