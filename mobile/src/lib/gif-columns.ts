type Sized = { width: number; height: number }

const FALLBACK_RATIO = 16 / 9
const MIN_RATIO = 0.5
const MAX_RATIO = 3

/** Width over height, clamped so one extreme panorama or sliver cannot
 * dominate a column; falls back to 16:9 when the provider sent no size. */
export function gifAspectRatio(gif: Sized): number {
  if (!(gif.width > 0) || !(gif.height > 0)) return FALLBACK_RATIO
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, gif.width / gif.height))
}

/** Masonry split: each GIF goes to the currently shortest column, so columns
 * end at similar heights while keeping the provider's ranking top to bottom. */
export function splitIntoColumns<T extends Sized>(items: readonly T[], columns: number): T[][] {
  const out: T[][] = Array.from({ length: columns }, () => [])
  const heights = new Array<number>(columns).fill(0)
  for (const item of items) {
    let shortest = 0
    for (let i = 1; i < columns; i++) if (heights[i] < heights[shortest]) shortest = i
    out[shortest].push(item)
    heights[shortest] += 1 / gifAspectRatio(item)
  }
  return out
}
