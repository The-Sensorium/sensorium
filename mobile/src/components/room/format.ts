export const dateTimeFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

const postDatePart = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const postTimePart = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

/** Post card header timestamp as `29 Sept · 10:46 PM` (locale hour cycle). */
export function formatPostTimestamp(value: Date | string | number): string {
  const d = new Date(value)
  return `${postDatePart.format(d)} · ${postTimePart.format(d)}`
}

const postDateWithYear = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

/** Short feed age: `now`, `5m`, `3h`, `2d` within a week, then the date
 * (`3 Dec`, with the year once it is not the current one). Detail views keep
 * `formatPostTimestamp` so the exact time stays available. */
export function formatPostAge(value: Date | string | number, now: Date = new Date()): string {
  const d = new Date(value)
  const seconds = Math.floor((now.getTime() - d.getTime()) / 1000)
  if (seconds < 60) return 'now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d`
  return d.getFullYear() === now.getFullYear() ? postDatePart.format(d) : postDateWithYear.format(d)
}

/** Call time as `m:ss`, or `h:mm:ss` past an hour. Non-positive/invalid -> `0:00`. */
export function formatCallDuration(totalSeconds: number): string {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  const ss = String(seconds).padStart(2, '0')
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${ss}`
    : `${minutes}:${ss}`
}
