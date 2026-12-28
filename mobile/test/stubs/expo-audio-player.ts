import { useEffect, useMemo, useState } from 'react'

/**
 * In-memory expo-audio player for component tests. It reports status the way
 * the native Android and iOS players do, including the parts that are easy to
 * get wrong: `playing` stays false during the first buffering, an error is
 * reported once and gone from the next update, and play() at the end is silent.
 * While a loaded note waits for more audio, Android calls it playing but not
 * loaded, and iOS calls it loaded but not playing.
 */
export const fakeAudio = {
  platform: 'android' as 'android' | 'ios',
  realDurationSec: 5,
  refusePlayback: false,
  players: [] as FakePlayer[],
}

type Status = {
  currentTime: number
  duration: number
  playing: boolean
  isLoaded: boolean
  playbackState: string
  error: string | null
}

let nextId = 0

export class FakePlayer {
  id = String(++nextId)
  currentTime = 0
  playCalls = 0
  rate = 1
  private listeners = new Set<(status: Status) => void>()
  private wantsPlay = false
  private waiting = false
  private state: 'idle' | 'buffering' | 'ready' | 'ended'

  constructor(source: unknown) {
    this.state = source ? 'buffering' : 'idle'
    fakeAudio.players.push(this)
  }

  get playing() {
    if (this.waiting && fakeAudio.platform === 'ios') return false
    return this.wantsPlay && this.state === 'ready'
  }

  get currentStatus(): Status {
    const loaded = this.state === 'ready' || this.state === 'ended'
    return {
      currentTime: this.currentTime,
      duration: loaded ? fakeAudio.realDurationSec : 0,
      playing: this.playing,
      isLoaded: loaded && !(this.waiting && fakeAudio.platform === 'android'),
      playbackState: fakeAudio.platform === 'android' ? (this.waiting ? 'buffering' : this.state) : loaded ? 'readyToPlay' : 'unknown',
      error: null,
    }
  }

  addListener(_event: string, listener: (status: Status) => void) {
    this.listeners.add(listener)
    return { remove: () => this.listeners.delete(listener) }
  }

  private emit(extra: Partial<Status> = {}) {
    const status = { ...this.currentStatus, ...extra }
    for (const listener of [...this.listeners]) listener(status)
  }

  play() {
    this.playCalls += 1
    if (fakeAudio.refusePlayback) return
    const atEnd = this.state === 'ended' || this.currentTime >= fakeAudio.realDurationSec
    if (atEnd) return
    this.wantsPlay = true
    if (this.state === 'ready') this.emit()
  }

  pause() {
    this.wantsPlay = false
    this.emit()
  }

  setPlaybackRate(rate: number) {
    this.rate = rate
  }

  async seekTo(seconds: number) {
    this.currentTime = seconds
    if (this.state === 'ended') this.state = 'ready'
    this.emit()
  }

  load() {
    this.state = 'ready'
    this.waiting = false
    this.emit()
  }

  /** Runs out of audio, as after a seek on a slow connection, until load(). */
  wait() {
    this.waiting = true
    this.emit()
  }

  fail() {
    this.state = 'idle'
    this.emit({ error: 'Source error' })
    this.emit()
  }

  advanceTo(seconds: number) {
    this.currentTime = seconds
    this.emit()
  }

  finish() {
    this.currentTime = fakeAudio.realDurationSec
    if (fakeAudio.platform === 'android') this.state = 'ended'
    else this.wantsPlay = false
    this.emit({ playing: false })
  }
}

export function useAudioPlayer(source: unknown = null) {
  const key = JSON.stringify(source)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => new FakePlayer(source), [key])
}

export function useAudioPlayerStatus(player: FakePlayer) {
  const [status, setStatus] = useState(player.currentStatus)
  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', setStatus)
    return () => {
      sub.remove()
    }
  }, [player])
  return status
}
