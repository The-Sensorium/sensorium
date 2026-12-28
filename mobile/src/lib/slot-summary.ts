import { formatPillDate, pluralize, previewSlotMembers, type SlotMember, type SlotMemberPreview } from './meetup'
import { defaultTimeZone, getDayPeriod, getMemberHour, isValidTimeZone, zonedDateInput, zonedTimeInput } from './timezones'

const EARLY_FROM_HOUR = 5

export interface SlotSummary {
  title: string
  /** Who the time is hard for, or null when it suits everyone. */
  note: string | null
}

/** A start time in a member's zone, in the same clock format as the pickers. */
export function formatSlotTime(iso: string, timeZone: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { timeZone, hour: 'numeric', minute: '2-digit' })
}

/** A proposed or confirmed start in the viewer's own time, e.g. "Thu 31 Dec · 19:00". */
export function formatSlotLabel(iso: string): string {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ''
  return `${formatPillDate(at, false)} · ${at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
}

/** The same start as a short button label, e.g. "Thu 19:00". */
export function formatSlotShortLabel(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
}

/** The shared day periods call everything from midnight early; for a call, the
 * middle of the night is late. */
function callPeriod(at: Date, timeZone: string): SlotMemberPreview['period'] {
  const period = getDayPeriod(at, timeZone)
  const hour = period === 'early' ? getMemberHour(at, timeZone) : null
  return hour !== null && hour < EARLY_FROM_HOUR ? 'late' : period
}

/** How a start falls for the viewer, on the same clock as formatSlotLabel. */
export function localSlotPeriod(iso: string): SlotMemberPreview['period'] {
  return callPeriod(new Date(iso), Intl.DateTimeFormat().resolvedOptions().timeZone)
}

/** Names the phone's timezone when its clock differs from the member's profile
 * timezone, which the propose page uses. Compares the clocks and not the names,
 * because one zone can have several names. */
export function phoneZoneNote(
  starts: string[],
  profileZone: string | null | undefined,
  phoneZone: string | null = defaultTimeZone(),
): string | null {
  if (!phoneZone || !profileZone || !isValidTimeZone(profileZone)) return null
  const clock = (iso: string, zone: string) => `${zonedDateInput(iso, zone)} ${zonedTimeInput(iso, zone)}`
  const differs = starts.some((iso) => clock(iso, phoneZone) !== clock(iso, profileZone))
  return differs ? `Times are in your phone’s timezone, ${phoneZone}.` : null
}

/** How close a time is to being set. The meetup is confirmed the moment one
 * time reaches the quorum. */
export function slotVoteStatus({
  votes,
  quorum,
  mine,
  picked,
  checked,
}: {
  votes: number
  quorum: number
  mine: boolean
  picked: string | null
  checked: boolean
}): string {
  if (mine && picked) return 'Your vote now'
  const needed = quorum - votes
  if (needed <= 0) return pluralize(votes, 'vote', 'votes')
  if (checked && !mine && needed === 1) return 'Your vote sets it'
  if (votes === 0) return 'No votes yet'
  return needed === 1 ? '1 more vote sets it' : `${needed} more votes set it`
}

/** Members with their local time, in local time order. */
export function previewSlot<T extends SlotMember>(members: T[], iso: string): Array<T & SlotMemberPreview> {
  const at = new Date(iso)
  return previewSlotMembers(members, iso).map((m) => (m.period && m.timezone ? { ...m, period: callPeriod(at, m.timezone) } : m))
}

function names(members: SlotMemberPreview[], selfId: string | null): string {
  if (members.length > 2) return pluralize(members.length, 'member', 'members')
  return members
    .map((m) => (m.id === selfId ? 'you' : (m.display_name?.trim().split(/\s+/)[0] || 'a member')))
    .join(' and ')
}

/** One line on how a proposed time suits the cluster. Members without a
 * timezone cannot be judged, so they are named rather than counted as fine. */
export function summarizeSlot(previews: SlotMemberPreview[], selfId: string | null): SlotSummary {
  const fine = previews.filter((m) => m.period === 'day').length
  const late = previews.filter((m) => m.period === 'late')
  const early = previews.filter((m) => m.period === 'early')
  const unknown = previews.filter((m) => m.period === null)
  const parts = [
    late.length > 0 ? `late for ${names(late, selfId)}` : null,
    early.length > 0 ? `early for ${names(early, selfId)}` : null,
    unknown.length > 0 ? `no timezone for ${names(unknown, selfId)}` : null,
  ].filter((part) => part !== null)
  const note = parts.join(', ')
  return {
    title: fine === previews.length ? 'Works for everyone' : `Works for ${fine} of ${previews.length}`,
    note: note ? note.charAt(0).toUpperCase() + note.slice(1) : null,
  }
}
