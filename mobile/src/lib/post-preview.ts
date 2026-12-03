export const PREVIEW_LINES = 5

export type PostPreview = { head: string; last: string }

/** Split measured text lines (onTextLayout) into a truncated feed preview:
 * the lines before the last shown one, rendered as-is, and the last shown
 * line, which the card renders on one line followed by a "more" cue. The
 * trailing ellipsis survives native tail truncation: if the line still
 * overflows next to the cue, the platform replaces the end with its own.
 * Returns null when the text fits. */
export function splitPostPreview(lines: string[], maxLines = PREVIEW_LINES): PostPreview | null {
  if (lines.length <= maxLines) return null
  // The last line starts its own block, so the newline that ended the head
  // is implied; keep any earlier blank lines.
  const head = lines.slice(0, maxLines - 1).join('').replace(/\r?\n$/, '')
  const last = `${(lines[maxLines - 1] ?? '').trimEnd()}…`
  return { head, last }
}
