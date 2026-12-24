import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, Text, View } from 'react-native'
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio'
import { ArrowClockwiseIcon, PauseIcon, PlayIcon } from 'phosphor-react-native'
import { formatVoiceDuration } from '../../lib/audio-format'
import { useVoiceNoteUrl } from '../../features/cluster'
import { claimVoicePlayback, releaseVoicePlayback } from '../../features/voice-notes'
import { useTheme } from '../../lib/use-theme'
import { isPlaybackFinished } from '../../lib/voice-playback'

export function VoiceBubble({
  path,
  durationSec,
  mine,
}: {
  path: string
  durationSec: number | null
  mine: boolean
}) {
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

  const player = useAudioPlayer(src ? { uri: src } : null)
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

  const duration = total > 0 ? total : Math.round(status.duration ?? 0)
  const elapsed = status.currentTime ?? 0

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
      elapsed={elapsed}
      duration={duration}
      mine={mine}
      onPress={() => void onPress()}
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
  elapsed,
  duration,
  mine,
  onPress,
}: {
  state: VoiceControlState
  elapsed: number
  duration: number
  mine: boolean
  onPress: () => void
}) {
  const t = useTheme()

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={CONTROL_LABELS[state]}
        accessibilityState={{ busy: state === 'loading' }}
        onPress={onPress}
        hitSlop={8}
        style={{
          width: 44,
          height: 44,
          borderRadius: 22,
          backgroundColor: mine ? 'rgba(0,0,0,0.15)' : t.primary,
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        {state === 'unavailable' ? (
          <ArrowClockwiseIcon size={20} color={t.onPrimary} />
        ) : state === 'loading' ? (
          <ActivityIndicator size="small" color={t.onPrimary} />
        ) : state === 'playing' ? (
          <PauseIcon size={20} color={t.onPrimary} />
        ) : (
          <PlayIcon size={20} color={t.onPrimary} />
        )}
      </Pressable>
      <Text style={{ fontSize: 14, fontWeight: '600', color: mine ? t.onPrimary : t.onSurface, flexShrink: 0 }}>
        {state === 'unavailable'
          ? duration > 0
            ? `Voice note unavailable (${formatVoiceDuration(duration)})`
            : 'Voice note unavailable'
          : `${formatVoiceDuration(elapsed)} / ${formatVoiceDuration(duration)}`}
      </Text>
    </View>
  )
}
