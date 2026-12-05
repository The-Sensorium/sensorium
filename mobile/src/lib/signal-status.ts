import type { SignalStatus } from '../features/signals'

/** Single source for signal status labels. Shared by the signals list, the
 * signal detail screen, and the room timeline row, which all draw every
 * status in the accent color. */
export const SIGNAL_STATUS_META: Record<SignalStatus, { label: string }> = {
  open: { label: 'Open' },
  in_progress: { label: 'In progress' },
  resolved: { label: 'Resolved' },
}
