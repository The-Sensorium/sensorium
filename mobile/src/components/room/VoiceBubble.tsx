import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { ArrowClockwiseIcon, PauseIcon, PlayIcon } from 'phosphor-react-native'
import { formatVoiceDuration } from '../../lib/audio-format'
import { useVoiceNoteUrl } from '../../features/cluster'
import { claimVoicePlayback, releaseVoicePlayback, waveformForMessage } from '../../features/voice-notes'
import { useClusterOnAccent } from '../../lib/cluster-theme'
import { lightHaptic } from '../../lib/haptics'
import { radii, withAlpha } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'
import { cycleVoiceRate, isPlaybackFinished, useVoiceRate } from '../../lib/voice-playback'
import { VoiceWaveform } from './VoiceWaveform'

const CONTROL_SIZE = 48
const TRACK_WIDTH = 128
const STATUS_MS = 100
const SKIP_SEC = 5

export function VoiceBubble({
  path,
  durationSec,
  waveform,
  mine,
}: {
  path: string
  durationSec: number | null
  waveform: unknown
  mine: boolean
}) {
  const levels = useMemo(() => waveformForMessage(waveform), [waveform])
  const { data: src, isError, refetch } = useVoiceNoteUrl(path, { refetch: false })
  const total = durationSec ?? 0
  // A fetch paused by a lost connection is still pending and resumes by itself,
  // so only a real error counts as unavailable. Audio failures are keyed by URL
  // so that a retry, which signs a new one, clears them by itself.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const unavailable = src ? failedSrc === src : isError
  // Set from the moment play is pressed until the audio has loaded, which can
  // cover both the signed URL and the first buffering.
  const [playPending, setPlayPending] = useState(false)

  const player = useAudioPlayer(src ? { uri: src } : null, { updateInterval: STATUS_MS })
  const status = useAudioPlayerStatus(player)
  // Same query key as above: suspends rotation of the signed URL while this
  // note plays, so a refresh cannot rebuild the player mid-playback.
  useVoiceNoteUrl(path, { refetch: !status.playing })

  // Read from the event, not `status`: the error is reported once and the next
  // status update, which can land in the same render, no longer carries it.
  useEffect(() => {
    if (!src) return
    const sub = player.addListener('playbackStatusUpdate', (update) => {
      if (update.error) setFailedSrc(src)
    })
    return () => sub.remove()
  }, [player, src])

  const rate = useVoiceRate()
  useEffect(() => {
    player.setPlaybackRate(rate)
  }, [player, rate])

  const duration = total > 0 ? total : Math.round(status.duration ?? 0)
  // The stored duration is rounded, so positions follow the audio's own.
  const length = status.duration > 0 ? status.duration : duration
  // Where a finger is dragging to, until the player has arrived there.
  const [target, setTarget] = useState<number | null>(null)
  const finished = !status.playing && isPlaybackFinished(status, total)
  const position = target ?? (finished ? 0 : (status.currentTime ?? 0))

  async function seekTo(seconds: number) {
    const to = Math.min(length, Math.max(0, seconds))
    setTarget(to)
    // On Android a player that ran to its end still means to play, and would
    // start again by itself as soon as it is moved. Judged by that state alone:
    // `playing` is also false while a playing note waits for audio on iOS.
    if (player.currentStatus.playbackState === 'ended') player.pause()
    try {
      await player.seekTo(to, 0, 0)
    } catch {
      // The status keeps reporting where the player really is.
    }
    setTarget((current) => (current === to ? null : current))
  }

  const pauseSelf = useCallback(() => {
    setPlayPending(false)
    player.pause()
  }, [player])
  useEffect(() => {
    return () => releaseVoicePlayback(pauseSelf)
  }, [pauseSelf])

  // Claims again because resolving the URL replaces the player, and with it
  // the callback that holds the single-playback focus.
  useEffect(() => {
    if (!playPending || !src) return
    claimVoicePlayback(pauseSelf)
    player.play()
  }, [playPending, src, player, pauseSelf])

  // Declared after the effect above, so an already loaded note still plays.
  // Loaded without playing means the system refused playback (such as during a
  // phone call), which must not leave the spinner running.
  const settled = unavailable || Boolean(src && (status.playing || status.isLoaded))
  useEffect(() => {
    if (playPending && settled) setPlayPending(false)
  }, [playPending, settled])

  async function onPress() {
    if (unavailable) {
      void refetch()
      return
    }
    if (status.playing || playPending) {
      pauseSelf()
      releaseVoicePlayback(pauseSelf)
      return
    }
    // A finished note sits at the end position, where play() would resume
    // zero milliseconds. Rewind first so every tap plays from the start.
    if (isPlaybackFinished(player.currentStatus, total)) {
      try {
        await player.seekTo(0)
      } catch {
        // fall through and try playing anyway
      }
    }
    claimVoicePlayback(pauseSelf)
    setPlayPending(true)
  }

  return (
    <VoiceControls
      state={
        unavailable
          ? 'unavailable'
          : status.playing
            ? 'playing'
            : playPending && !settled
              ? 'loading'
              : 'paused'
      }
      position={position}
      length={length}
      duration={duration}
      levels={levels}
      rate={rate}
      mine={mine}
      // Not `isLoaded`, which Android drops while it buffers after every seek.
      seekable={status.duration > 0}
      onPress={() => void onPress()}
      onDrag={setTarget}
      onSeek={(seconds) => void seekTo(seconds)}
    />
  )
}

type VoiceControlState = 'paused' | 'playing' | 'loading' | 'unavailable'

const CONTROL_LABELS: Record<VoiceControlState, string> = {
  paused: 'Play voice note',
  playing: 'Pause voice note',
  loading: 'Loading voice note',
  unavailable: 'Retry loading voice note',
}

function VoiceControls({
  state,
  position,
  length,
  duration,
  levels,
  rate,
  mine,
  seekable,
  onPress,
  onDrag,
  onSeek,
}: {
  state: VoiceControlState
  position: number
  length: number
  duration: number
  levels: number[] | null
  rate: number
  mine: boolean
  seekable: boolean
  onPress: () => void
  onDrag: (seconds: number | null) => void
  onSeek: (seconds: number) => void
}) {
  const t = useTheme()
  const onAccent = useClusterOnAccent() ?? t.onPrimary
  const content = mine ? t.onPrimary : t.onSurface
  const played = mine ? t.onPrimary : t.primary
  // A tint of the accent all but disappears on the dark incoming bubble.
  const rest = mine ? withAlpha(t.onPrimary, 0.5) : withAlpha(t.onSurfaceVariant, 0.6)
  // Inverted on the viewer's own bubble, where a tint of it would not stand out.
  const buttonColor = mine ? t.onPrimary : t.primary
  const buttonIcon = mine ? t.chatOutgoing : onAccent
  const playing = state === 'playing'
  const time = formatVoiceDuration(playing || position > 0 ? Math.floor(position) : duration)

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={CONTROL_LABELS[state]}
        accessibilityState={{ busy: state === 'loading' }}
        onPress={onPress}
        style={{
          width: CONTROL_SIZE,
          height: CONTROL_SIZE,
          borderRadius: CONTROL_SIZE / 2,
          backgroundColor: buttonColor,
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {state === 'unavailable' ? (
          <ArrowClockwiseIcon size={22} color={buttonIcon} />
        ) : state === 'loading' ? (
          <ActivityIndicator size="small" color={buttonIcon} />
        ) : playing ? (
          <PauseIcon size={22} color={buttonIcon} weight="fill" />
        ) : (
          <PlayIcon size={22} color={buttonIcon} weight="fill" />
        )}
      </Pressable>
      {state === 'unavailable' ? (
        <Text style={{ fontSize: 14, fontWeight: '600', color: content, flexShrink: 1 }}>
          {duration > 0 ? `Voice note unavailable (${formatVoiceDuration(duration)})` : 'Voice note unavailable'}
        </Text>
      ) : (
        <>
          <SeekTrack position={position} length={length} seekable={seekable} onDrag={onDrag} onSeek={onSeek}>
            {levels ? (
              <VoiceWaveform levels={levels} progress={length > 0 ? position / length : 0} color={played} restColor={rest} />
            ) : (
              <View style={{ flex: 1, height: 4, borderRadius: radii.pill, backgroundColor: rest, overflow: 'hidden' }}>
                <View style={{ height: 4, width: `${length > 0 ? (position / length) * 100 : 0}%`, backgroundColor: played }} />
              </View>
            )}
          </SeekTrack>
          {/* The whole slot is the speed button, so it stays easy to hit and
              the waveform keeps its width when playback starts. */}
          <Pressable
            accessibilityRole={playing ? 'button' : undefined}
            accessibilityLabel={playing ? `Playback speed, ${rate}x` : `Voice note, ${time}`}
            disabled={!playing}
            onPress={() => {
              cycleVoiceRate()
              lightHaptic()
            }}
            style={{ width: CONTROL_SIZE, height: CONTROL_SIZE, alignItems: 'center', justifyContent: 'center', gap: 2, flexShrink: 0 }}
          >
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.4}
              style={{ fontSize: 14, lineHeight: 18, fontWeight: '600', fontVariant: ['tabular-nums'], color: content }}
            >
              {time}
            </Text>
            {playing ? (
              <View style={{ borderRadius: radii.pill, borderWidth: 1, borderColor: played, paddingHorizontal: 7 }}>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ fontSize: 12, lineHeight: 18, fontWeight: '600', color: content }}>
                  {`${rate}x`}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </>
      )}
    </View>
  )
}

/** Tap or drag to move through the note; screen readers step through it. */
function SeekTrack({
  position,
  length,
  seekable,
  onDrag,
  onSeek,
  children,
}: {
  position: number
  length: number
  seekable: boolean
  onDrag: (seconds: number | null) => void
  onSeek: (seconds: number) => void
  children: ReactNode
}) {
  const widthRef = useRef(0)
  const latest = useRef({ length, onDrag, onSeek })
  useEffect(() => {
    latest.current = { length, onDrag, onSeek }
  })

  // Memoized over a ref, like the row's swipe to reply: a new position arrives
  // ten times a second and must not tear down a drag. It activates well before
  // that swipe does, which leaves dragging here to the note.
  const gesture = useMemo(() => {
    const secondsAt = (x: number) =>
      widthRef.current > 0 ? Math.min(1, Math.max(0, x / widthRef.current)) * latest.current.length : 0
    const drag = Gesture.Pan()
      .enabled(seekable)
      .runOnJS(true)
      .activeOffsetX([-8, 8])
      .failOffsetY([-10, 10])
      .onUpdate((e) => latest.current.onDrag(secondsAt(e.x)))
      .onEnd((e, success) => {
        if (success) latest.current.onSeek(secondsAt(e.x))
        else latest.current.onDrag(null)
      })
    // Shorter than the long press that opens the message actions.
    const tap = Gesture.Tap()
      .enabled(seekable)
      .runOnJS(true)
      .maxDuration(300)
      .onEnd((e, success) => {
        if (success) latest.current.onSeek(secondsAt(e.x))
      })
    return Gesture.Race(drag, tap)
  }, [seekable])

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Position in voice note"
        accessibilityState={{ disabled: !seekable }}
        accessibilityValue={{ text: `${formatVoiceDuration(Math.floor(position))} of ${formatVoiceDuration(length)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          if (seekable) onSeek(position + (e.nativeEvent.actionName === 'increment' ? SKIP_SEC : -SKIP_SEC))
        }}
        onLayout={(e) => {
          widthRef.current = e.nativeEvent.layout.width
        }}
        style={{ width: TRACK_WIDTH, height: CONTROL_SIZE, flexShrink: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center' }}
      >
        {children}
      </View>
    </GestureDetector>
  )
}
