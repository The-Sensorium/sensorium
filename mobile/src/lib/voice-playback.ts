import { useSyncExternalStore } from 'react'

const RATES = [1, 1.5, 2] as const

// One speed for every note, kept until the app closes, so a run of notes does
// not have to be sped up one by one.
let rate: number = RATES[0]
const rateListeners = new Set<() => void>()

export function cycleVoiceRate(): void {
  rate = RATES[(RATES.findIndex((r) => r === rate) + 1) % RATES.length] ?? RATES[0]
  for (const listener of rateListeners) listener()
}

export function useVoiceRate(): number {
  return useSyncExternalStore(
    (listener) => {
      rateListeners.add(listener)
      return () => rateListeners.delete(listener)
    },
    () => rate,
  )
}

/**
 * Whether a player sits at the end of its audio, where play() is silent until
 * it is rewound. Judged by the audio's own length: the stored duration is
 * rounded to whole seconds, so a 2.6s note is stored as 3s and would never
 * look finished. It is only a fallback for when the real length is unknown.
 */
export function isPlaybackFinished(
  status: { currentTime: number; duration: number; playbackState: string },
  storedDurationSec: number,
): boolean {
  if (status.playbackState === 'ended') return true
  const end = status.duration > 0 ? status.duration : storedDurationSec
  return end > 0 && status.currentTime >= end - 0.25
}
