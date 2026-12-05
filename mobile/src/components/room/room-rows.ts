import { dayKey, type TimelineItem } from '../../lib/room-timeline'

// Consecutive messages from the same author share one avatar/name header
// only when they are close together in time. Without a window, messages
// hours apart would visually merge into one group. 30 minutes suits slow
// cluster rooms, where a reply 20 minutes later is still the same
// conversational turn.
const GROUP_WINDOW_MS = 30 * 60 * 1000

export type RoomRow = { key: string; item: TimelineItem; showDay: boolean; showAuthor: boolean }

// Rows for the inverted room list: newest first, each carrying whether it
// opens a new day and whether it starts a new author group.
export function buildRoomRows(timeline: readonly TimelineItem[], mutedSet: Set<string>): RoomRow[] {
  return timeline
    .map((item, i) => {
      const prev = i === 0 ? undefined : timeline[i - 1]
      const showDay = i === 0 || !prev || dayKey(prev.data.created_at) !== dayKey(item.data.created_at)
      const showAuthor = (() => {
        if (!prev) return true
        if (showDay) return true
        if (prev.kind !== 'message' || item.kind !== 'message') return true
        if (prev.data.author_id !== item.data.author_id) return true
        // Any muted author renders a placeholder or a hide banner, both
        // of which break visual continuity, so a muted message always
        // starts a fresh group (revealed or not).
        if (mutedSet.has(prev.data.author_id) || mutedSet.has(item.data.author_id)) return true
        const gap = new Date(item.data.created_at).getTime() - new Date(prev.data.created_at).getTime()
        if (gap < 0 || gap > GROUP_WINDOW_MS) return true
        return false
      })()
      return {
        key: item.kind === 'message' ? item.data.id : `${item.kind}-${item.data.id}`,
        item,
        showDay,
        showAuthor,
      }
    })
    .reverse()
}
