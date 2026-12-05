import type { Message } from '../features/cluster'
import type { Signal } from '../features/signals'
import type { Vote } from '../features/votes'

export type TimelineItem =
  | { kind: 'message'; data: Message }
  | { kind: 'signal'; data: Signal }
  | { kind: 'vote'; data: Vote }

export function dayKey(iso: string) {
  return iso.slice(0, 10)
}

// Everything alive in the room on one timeline: messages, open signals, open votes.
export function buildTimeline(
  messages: readonly Message[],
  signals: readonly Signal[],
  votes: readonly Vote[],
): TimelineItem[] {
  const items: TimelineItem[] = [
    ...messages.filter((m) => !m.deleted_at).map((m) => ({ kind: 'message' as const, data: m })),
    ...signals.filter((s) => s.status !== 'resolved').map((s) => ({ kind: 'signal' as const, data: s })),
    ...votes
      .filter((v) => v.status === 'open' && v.type !== 'select_candidate')
      .map((v) => ({ kind: 'vote' as const, data: v })),
  ]
  return items.sort((a, b) => a.data.created_at.localeCompare(b.data.created_at))
}

export function timelineHasMessage(timeline: readonly TimelineItem[], messageId: string) {
  return timeline.some((it) => it.kind === 'message' && it.data.id === messageId)
}
