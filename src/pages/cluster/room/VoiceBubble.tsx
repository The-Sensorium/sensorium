import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Pause, Play, RotateCw } from 'lucide-react'
import { cn } from '../../../lib/utils'
import { formatVoiceDuration } from '../../../lib/audio-format'
import { useVoiceNoteUrl } from '../../../features/cluster'
import { claimVoicePlayback, releaseVoicePlayback } from '../../../features/voice-notes'

export function VoiceBubble({
  path,
  durationSec,
  mine,
}: {
  path: string
  durationSec: number | null
  mine: boolean
}) {
  return <VoicePlayer path={path} total={durationSec ?? 0} mine={mine} />
}

function VoicePlayer({ path, total, mine }: { path: string; total: number; mine: boolean }) {
  const elRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [elemDuration, setElemDuration] = useState(0)
  // Set when play is pressed before the signed URL has resolved.
  const [playPending, setPlayPending] = useState(false)
  // The URL whose audio could not be loaded. Keyed by URL so that a retry,
  // which signs a new one, clears the failure by itself.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const { data: src, isError, refetch } = useVoiceNoteUrl(path, { refetch: !playing })
  // A fetch paused by a lost connection is still pending and resumes by itself,
  // so only a real error counts as unavailable.
  const unavailable = src ? failedSrc === src : isError
  const duration = total > 0 ? total : elemDuration

  const pauseSelf = useCallback(() => {
    setPlayPending(false)
    elRef.current?.pause()
  }, [])

  const start = useCallback(async () => {
    const el = elRef.current
    if (!el) return
    claimVoicePlayback(pauseSelf)
    try {
      await el.play()
    } catch {
      releaseVoicePlayback(pauseSelf)
    }
  }, [pauseSelf])

  // The element outlives the signed URL: browsers grant playback per element,
  // so the one unlocked by a click must be the one that later plays.
  useEffect(() => {
    const el = new Audio()
    el.preload = 'metadata'
    elRef.current = el
    const onTime = () => setElapsed(el.currentTime)
    const onPlay = () => {
      setPlaying(true)
      setElapsed(el.currentTime)
    }
    const onPause = () => {
      setPlaying(false)
      setElapsed(el.currentTime)
    }
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) setElemDuration(Math.round(el.duration))
    }
    el.addEventListener('timeupdate', onTime)
    el.addEventListener('play', onPlay)
    el.addEventListener('pause', onPause)
    el.addEventListener('ended', onPause)
    el.addEventListener('loadedmetadata', onMeta)
    el.addEventListener('durationchange', onMeta)
    return () => {
      releaseVoicePlayback(pauseSelf)
      el.pause()
      el.removeEventListener('timeupdate', onTime)
      el.removeEventListener('play', onPlay)
      el.removeEventListener('pause', onPause)
      el.removeEventListener('ended', onPause)
      el.removeEventListener('loadedmetadata', onMeta)
      el.removeEventListener('durationchange', onMeta)
      el.removeAttribute('src')
      if (elRef.current === el) elRef.current = null
    }
  }, [pauseSelf])

  useEffect(() => {
    const el = elRef.current
    if (!src || !el) return
    // A media error fires no pause event, so playback state is reset here too.
    const onError = () => {
      setFailedSrc(src)
      setPlaying(false)
      releaseVoicePlayback(pauseSelf)
    }
    el.addEventListener('error', onError)
    el.src = src
    return () => el.removeEventListener('error', onError)
  }, [src, pauseSelf])

  // Declared after the effect that sets the source, so the element is ready by
  // the time a pending play runs.
  useEffect(() => {
    if (!playPending) return
    if (src) {
      setPlayPending(false)
      void start()
    } else if (unavailable) {
      setPlayPending(false)
      releaseVoicePlayback(pauseSelf)
    }
  }, [playPending, src, unavailable, start, pauseSelf])

  // A finished note is rewound first so every click plays from the start. The
  // element decides when it has ended: the stored duration is rounded, so it
  // would also restart notes paused close to the end.
  function toggle() {
    if (unavailable) {
      void refetch()
      return
    }
    if (!src) {
      if (playPending) {
        setPlayPending(false)
        releaseVoicePlayback(pauseSelf)
      } else {
        claimVoicePlayback(pauseSelf)
        // Loading inside the click unlocks the element, so the play that runs
        // after the URL resolves is not blocked as autoplay.
        elRef.current?.load()
        setPlayPending(true)
      }
      return
    }
    const el = elRef.current
    if (!el) return
    if (playing) {
      el.pause()
      releaseVoicePlayback(pauseSelf)
      return
    }
    if (el.ended) el.currentTime = 0
    void start()
  }

  const label = unavailable
    ? 'Retry loading voice note'
    : playPending
      ? 'Loading voice note'
      : playing
        ? 'Pause voice note'
        : 'Play voice note'

  return (
    <span className="inline-flex items-center gap-3" data-e2e="voice-bubble">
      <button
        type="button"
        aria-label={label}
        aria-busy={playPending}
        onClick={toggle}
        className={cn(
          'grid h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 place-items-center rounded-full transition-colors',
          mine ? 'bg-on-primary/20 text-on-primary hover:bg-on-primary/30' : 'bg-primary text-on-primary hover:bg-primary-container',
        )}
      >
        {unavailable ? (
          <RotateCw className="h-5 w-5" strokeWidth={1.5} aria-hidden />
        ) : playPending ? (
          <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.5} aria-hidden />
        ) : playing ? (
          <Pause className="h-5 w-5" strokeWidth={1.5} aria-hidden />
        ) : (
          <Play className="h-5 w-5" strokeWidth={1.5} aria-hidden />
        )}
      </button>
      <span className={cn('text-sm font-semibold', mine ? 'text-on-primary/90' : 'text-on-surface')}>
        {unavailable
          ? duration > 0
            ? `Voice note unavailable (${formatVoiceDuration(duration)})`
            : 'Voice note unavailable'
          : `${formatVoiceDuration(elapsed)} / ${formatVoiceDuration(duration)}`}
      </span>
    </span>
  )
}
