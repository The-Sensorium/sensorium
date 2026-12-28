export const VOICE_MIN_CAPTURE_MS = 800

export const SILENCE_DB = -60
// Speech without a gap must not be taken for background noise.
const LOUDEST_BACKGROUND_DB = -20
const BACKGROUND_SHARE = 0.2
const MIN_LEVEL = 0.05

/**
 * Recorder readings in decibels (0 is full scale) as 0..1 bar levels. Each is
 * measured from the recording's own background, its quietest readings, because
 * microphones differ and steady noise would otherwise fill half of every bar.
 */
export function levelsFromReadings(readings: readonly number[]): number[] {
  if (readings.length === 0) return []
  const sorted = [...readings].sort((a, b) => a - b)
  const quiet = sorted[Math.floor(sorted.length * BACKGROUND_SHARE)] ?? SILENCE_DB
  const background = Math.max(SILENCE_DB, Math.min(LOUDEST_BACKGROUND_DB, quiet))
  return readings.map((db) => Math.min(1, Math.max(MIN_LEVEL, (db - background) / -background)))
}

export interface Stopwatch {
  run(): void
  hold(): void
  elapsedMs(): number
}

/** Counts only the time between run() and hold(), so pauses are left out. */
export function createStopwatch(now: () => number = Date.now): Stopwatch {
  let total = 0
  let since: number | null = null
  const elapsedMs = () => total + (since === null ? 0 : now() - since)
  return {
    run() {
      if (since === null) since = now()
    },
    hold() {
      total = elapsedMs()
      since = null
    },
    elapsedMs,
  }
}
