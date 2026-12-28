import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AccessibilityInfo, ActivityIndicator, Alert, Linking, Platform, Pressable, Text, View } from 'react-native'
import { useIsFocused, usePreventRemove } from 'expo-router'
import { useKeepAwake } from 'expo-keep-awake'
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  type AudioRecorder,
} from 'expo-audio'
import { MicrophoneIcon, PaperPlaneTiltIcon, PauseIcon, PlayIcon, SquareIcon } from 'phosphor-react-native'
import { claimVoicePlayback, releaseVoicePlayback, stopActiveVoicePlayback } from '../../features/voice-notes'
import { VOICE_MAX_SEC, formatVoiceDuration } from '../../lib/audio-format'
import { normalizePeaks } from '../../lib/audio-waveform'
import { useClusterAccentText, useClusterOnAccent } from '../../lib/cluster-theme'
import { errorHaptic, lightHaptic } from '../../lib/haptics'
import { radii, withAlpha } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'
import { SILENCE_DB, VOICE_MIN_CAPTURE_MS, createStopwatch, levelsFromReadings } from '../../lib/voice-capture'
import { isPlaybackFinished } from '../../lib/voice-playback'
import { ConfirmDialog } from '../ConfirmDialog'
import { TrashIcon } from '../TrashIcon'
import { VoiceWaveform } from './VoiceWaveform'

export interface VoiceRecording {
  uri: string
  mime: string
  durationSec: number
  waveform: number[]
}

// The presets leave metering off, and without it every level reads as silence.
const RECORDING_OPTIONS = { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true }
const SAMPLE_MS = 100
const LIMIT_WARNING_SEC = 10
// From this length on, throwing a recording away asks first.
const CONFIRM_DISCARD_SEC = 5
// Android's minimum touch target; iOS asks for 44.
const TOUCH_TARGET = 48

function mimeForUri(uri: string): string {
  const lower = uri.split('?')[0]?.toLowerCase() ?? ''
  if (lower.endsWith('.mp4')) return 'audio/mp4'
  if (lower.endsWith('.aac')) return 'audio/aac'
  if (lower.endsWith('.webm')) return 'audio/webm'
  if (lower.endsWith('.ogg')) return 'audio/ogg'
  if (lower.endsWith('.mp3')) return 'audio/mpeg'
  return 'audio/m4a'
}

/**
 * Stops the recorder and returns the finished file, or null if it could not be
 * finished. On Android stop() resolves and `uri` stays set even when the file
 * is unusable: only the finished event, which always follows, carries the error.
 */
async function stopRecorder(recorder: AudioRecorder): Promise<string | null> {
  if (Platform.OS !== 'android') {
    await recorder.stop()
    return recorder.uri
  }
  let onFinished: (succeeded: boolean) => void = () => {}
  const finished = new Promise<boolean>((resolve) => {
    onFinished = resolve
  })
  const subscription = recorder.addListener('recordingStatusUpdate', (status) => {
    if (status.isFinished || status.hasError) onFinished(!status.hasError)
  })
  try {
    await recorder.stop()
    return (await finished) ? recorder.uri : null
  } finally {
    subscription.remove()
  }
}

/**
 * Stands in for the composer's input row: records first, then holds the
 * finished recording for review. A failed send stays in review, so the
 * recording is never lost to a bad connection.
 */
export function VoiceRecorder({
  held,
  sending,
  surfaceColor,
  onSend,
  onCancel,
  onError,
}: {
  /** Something else has the composer: pause, and wait to be shown again. */
  held: boolean
  sending: boolean
  surfaceColor: string
  onSend(recording: VoiceRecording): Promise<void>
  onCancel(): void
  onError(message: string | null): void
}) {
  const [recording, setRecording] = useState<VoiceRecording | null>(null)
  const [worthKeeping, setWorthKeeping] = useState(false)
  const [asking, setAsking] = useState(false)
  const [leave, setLeave] = useState<(() => void) | null>(null)

  // Leaving the room discards the recording too. A note on its way out is safe.
  const allowLeaving = usePreventRemove(worthKeeping && !sending, ({ repeat }) => {
    setLeave(() => repeat)
    setAsking(true)
  })

  function discard() {
    if (!worthKeeping) {
      onCancel()
      return
    }
    setLeave(null)
    setAsking(true)
  }

  return (
    <>
      {recording ? (
        <VoiceReview
          recording={recording}
          held={held || asking}
          sending={sending}
          surfaceColor={surfaceColor}
          onSend={() => void onSend(recording)}
          onDiscard={discard}
        />
      ) : (
        <VoiceCapture
          held={held || asking}
          surfaceColor={surfaceColor}
          onWorthKeeping={() => setWorthKeeping(true)}
          onFinish={(finished, sendNow) => {
            setRecording(finished)
            if (sendNow) void onSend(finished)
          }}
          onDiscard={discard}
          onCancel={onCancel}
          onError={onError}
        />
      )}
      <ConfirmDialog
        open={asking}
        onClose={() => setAsking(false)}
        title="Discard voice note?"
        body="Your recording will be lost."
        confirmTitle="Discard"
        cancelTitle="Keep"
        tone="error"
        onConfirm={() => {
          setAsking(false)
          if (leave) {
            allowLeaving()
            leave()
          } else {
            onCancel()
          }
        }}
      />
    </>
  )
}

function VoiceCapture({
  held,
  surfaceColor,
  onWorthKeeping,
  onFinish,
  onDiscard,
  onCancel,
  onError,
}: {
  held: boolean
  surfaceColor: string
  onWorthKeeping(): void
  onFinish(recording: VoiceRecording, sendNow: boolean): void
  onDiscard(): void
  onCancel(): void
  onError(message: string | null): void
}) {
  const t = useTheme()
  const accentText = useClusterAccentText() ?? t.primary
  const isFocused = useIsFocused()
  // A screen that turns itself off pauses the recording mid-sentence.
  useKeepAwake()
  const recorder = useAudioRecorder(RECORDING_OPTIONS, (status) => {
    if (status.hasError || status.mediaServicesDidReset) fail('Recording failed. Try again.')
  })
  const [clock] = useState(() => createStopwatch())
  const [elapsedMs, setElapsedMs] = useState(0)
  const [readings, setReadings] = useState<number[]>([])
  const levels = useMemo(() => levelsFromReadings(readings), [readings])
  const [started, setStarted] = useState(false)
  const [recording, setRecording] = useState(false)
  const finishingRef = useRef(false)
  const recordingModeRef = useRef(false)
  const elapsedSec = Math.floor(elapsedMs / 1000)
  const secondsLeft = VOICE_MAX_SEC - elapsedSec
  const nearLimit = secondsLeft <= LIMIT_WARNING_SEC

  const leaveRecordingMode = useCallback(async () => {
    if (!recordingModeRef.current) return
    recordingModeRef.current = false
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {})
  }, [])

  function fail(message: string) {
    if (finishingRef.current) return
    finishingRef.current = true
    errorHaptic()
    onError(message)
    onCancel()
  }

  useEffect(() => {
    let cancelled = false
    async function start() {
      // Recording must not capture speaker output.
      stopActiveVoicePlayback()
      try {
        const permission = await AudioModule.requestRecordingPermissionsAsync()
        if (cancelled) return
        if (!permission.granted) {
          if (permission.canAskAgain) {
            fail('Allow microphone access to record a voice note.')
            return
          }
          onCancel()
          Alert.alert('Microphone is off', 'To record a voice note, allow microphone access in Settings.', [
            { text: 'Not now', style: 'cancel' },
            { text: 'Open Settings', onPress: () => void Linking.openSettings() },
          ])
          return
        }
        recordingModeRef.current = true
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
        if (cancelled) return
        await recorder.prepareToRecordAsync()
        if (cancelled) return
        recorder.record()
        clock.run()
        setRecording(true)
        setStarted(true)
        lightHaptic()
      } catch {
        if (!cancelled) fail('Could not start recording. Try again.')
      }
    }
    void start()
    return () => {
      cancelled = true
      void leaveRecordingMode()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The recorder reports levels only when asked. Its own duration depends on
  // the audio device clock, so the time comes from the stopwatch, which also
  // follows pauses made by the system.
  useEffect(() => {
    if (!started) return
    const timer = setInterval(() => {
      const status = recorder.getStatus()
      if (status.isRecording) {
        clock.run()
        setReadings((prev) => [...prev, status.metering ?? SILENCE_DB])
      } else {
        clock.hold()
      }
      setRecording(status.isRecording)
      setElapsedMs(clock.elapsedMs())
    }, SAMPLE_MS)
    return () => clearInterval(timer)
  }, [started, recorder, clock])

  async function finish(sendNow: boolean) {
    if (finishingRef.current) return
    finishingRef.current = true
    clock.hold()
    const capturedMs = clock.elapsedMs()
    let uri: string | null = null
    try {
      uri = await stopRecorder(recorder)
    } catch {
      // Reported below: no uri means there is nothing to send.
    }
    await leaveRecordingMode()
    lightHaptic()
    const problem =
      capturedMs < VOICE_MIN_CAPTURE_MS
        ? 'That was too short. Record for at least a second.'
        : !uri
          ? 'Could not finish that recording. Try again.'
          : uri.toLowerCase().endsWith('.3gp')
            ? 'That recording format is not supported on this device.'
            : null
    if (problem || !uri) {
      errorHaptic()
      onError(problem)
      onCancel()
      return
    }
    // Only once the microphone is off, or the speech ends up in the recording.
    if (!sendNow) AccessibilityInfo.announceForAccessibility('Recording stopped. Ready to review.')
    onFinish(
      {
        uri,
        mime: mimeForUri(uri),
        durationSec: Math.min(VOICE_MAX_SEC, Math.max(1, Math.round(capturedMs / 1000))),
        waveform: normalizePeaks(levels),
      },
      sendNow,
    )
  }

  const limitReached = elapsedSec >= VOICE_MAX_SEC
  useEffect(() => {
    if (limitReached) void finish(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limitReached])

  // A screen opened on top (a call, most of all) needs the microphone and the
  // audio session, so keep what was recorded and let go of both.
  useEffect(() => {
    if (isFocused) return
    if (started) void finish(false)
    else onCancel()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused])

  const worthKeeping = elapsedSec >= CONFIRM_DISCARD_SEC
  useEffect(() => {
    if (worthKeeping) onWorthKeeping()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [worthKeeping])

  function pause() {
    recorder.pause()
    clock.hold()
    setRecording(false)
    AccessibilityInfo.announceForAccessibility('Recording paused')
  }

  function togglePause() {
    if (finishingRef.current) return
    if (recording) {
      pause()
    } else {
      recorder.record()
      clock.run()
      setRecording(true)
    }
    lightHaptic()
  }

  // It stays paused afterwards: recording again is for the person to start.
  useEffect(() => {
    if (held && recording && !finishingRef.current) pause()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held, recording])

  return (
    <RecorderRow
      surfaceColor={surfaceColor}
      sendDisabled={!started}
      sending={false}
      onDiscard={() => {
        if (!finishingRef.current) onDiscard()
      }}
      onSend={() => void finish(true)}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: 8,
          height: 8,
          borderRadius: 4,
          marginStart: 10,
          backgroundColor: recording ? t.destructive : t.onSurfaceVariant,
        }}
      />
      <Timer
        text={nearLimit ? `${secondsLeft}s left` : formatVoiceDuration(elapsedSec)}
        label={recording || !started ? 'Recording' : 'Recording paused'}
        color={nearLimit ? t.error : t.onSurface}
      />
      <VoiceWaveform levels={levels} color={recording ? accentText : t.onSurfaceVariant} restColor={t.outlineVariant} />
      {/* The buttons bring their own space, which the waveform needs more. */}
      <View style={{ flexDirection: 'row', marginStart: -8 }}>
        <FieldButton
          label={recording || !started ? 'Pause recording' : 'Resume recording'}
          disabled={!started}
          onPress={togglePause}
        >
          {recording || !started ? (
            <PauseIcon size={20} color={t.onSurface} />
          ) : (
            <MicrophoneIcon size={20} color={t.destructive} />
          )}
        </FieldButton>
        <FieldButton label="Stop and review" disabled={!started} onPress={() => void finish(false)}>
          <SquareIcon size={20} color={t.onSurface} />
        </FieldButton>
      </View>
    </RecorderRow>
  )
}

function VoiceReview({
  recording,
  held,
  sending,
  surfaceColor,
  onSend,
  onDiscard,
}: {
  recording: VoiceRecording
  held: boolean
  sending: boolean
  surfaceColor: string
  onSend(): void
  onDiscard(): void
}) {
  const t = useTheme()
  const accentText = useClusterAccentText() ?? t.primary
  const { uri, durationSec, waveform } = recording
  const player = useAudioPlayer({ uri })
  const status = useAudioPlayerStatus(player)
  const elapsed = status.currentTime ?? 0
  const length = status.duration > 0 ? status.duration : durationSec

  const pauseSelf = useCallback(() => player.pause(), [player])
  useEffect(() => {
    return () => releaseVoicePlayback(pauseSelf)
  }, [pauseSelf])

  function pausePreview() {
    player.pause()
    releaseVoicePlayback(pauseSelf)
  }

  useEffect(() => {
    if (held) pausePreview()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held])

  // After a finished preview the player sits at the end position, where
  // play() would resume zero milliseconds. Rewind first so every tap plays.
  async function togglePlay() {
    if (status.playing) {
      pausePreview()
      return
    }
    if (isPlaybackFinished(player.currentStatus, durationSec)) {
      try {
        await player.seekTo(0)
      } catch {
        // fall through and try playing anyway
      }
    }
    claimVoicePlayback(pauseSelf)
    player.play()
  }

  return (
    <RecorderRow
      surfaceColor={surfaceColor}
      sendDisabled={sending}
      sending={sending}
      onDiscard={onDiscard}
      onSend={() => {
        pausePreview()
        onSend()
      }}
    >
      <FieldButton label={status.playing ? 'Pause preview' : 'Play preview'} onPress={() => void togglePlay()}>
        {status.playing ? (
          <PauseIcon size={20} color={accentText} weight="fill" />
        ) : (
          <PlayIcon size={20} color={accentText} weight="fill" />
        )}
      </FieldButton>
      <VoiceWaveform levels={waveform} progress={elapsed / length} color={accentText} restColor={withAlpha(t.onSurfaceVariant, 0.6)} />
      <View style={{ marginEnd: 10 }}>
        <Timer text={formatVoiceDuration(elapsed > 0 ? Math.floor(elapsed) : durationSec)} label="Voice note" color={t.onSurface} />
      </View>
    </RecorderRow>
  )
}

function RecorderRow({
  surfaceColor,
  sendDisabled,
  sending,
  onDiscard,
  onSend,
  children,
}: {
  surfaceColor: string
  sendDisabled: boolean
  sending: boolean
  onDiscard(): void
  onSend(): void
  children: ReactNode
}) {
  const t = useTheme()
  const onAccent = useClusterOnAccent() ?? t.onPrimary
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Pressable
        accessibilityLabel="Discard voice note"
        accessibilityRole="button"
        accessibilityState={{ disabled: sending }}
        disabled={sending}
        onPress={onDiscard}
        hitSlop={{ top: 8, bottom: 8, left: 8 }}
        style={{ width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', opacity: sending ? 0.4 : 1 }}
      >
        <TrashIcon size={22} color={t.destructive} />
      </Pressable>
      <View
        style={{
          flex: 1,
          minWidth: 0,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          backgroundColor: surfaceColor,
          borderWidth: 1,
          borderColor: t.outline,
          borderRadius: radii.md,
          paddingVertical: 2,
        }}
      >
        {children}
      </View>
      <Pressable
        accessibilityLabel="Send voice note"
        accessibilityRole="button"
        accessibilityState={{ disabled: sendDisabled, busy: sending }}
        disabled={sendDisabled}
        onPress={onSend}
        hitSlop={{ top: 8, bottom: 8, right: 8 }}
        style={{
          width: TOUCH_TARGET,
          height: TOUCH_TARGET,
          marginStart: 4,
          borderRadius: TOUCH_TARGET / 2,
          backgroundColor: t.primary,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: sendDisabled ? 0.4 : 1,
        }}
      >
        {sending ? (
          <ActivityIndicator size="small" color={onAccent} />
        ) : (
          <PaperPlaneTiltIcon size={22} color={onAccent} />
        )}
      </Pressable>
    </View>
  )
}

function Timer({ text, label, color }: { text: string; label: string; color: string }) {
  return (
    <Text
      accessibilityLabel={`${label}, ${text}`}
      numberOfLines={1}
      maxFontSizeMultiplier={1.4}
      style={{ fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'], color }}
    >
      {text}
    </Text>
  )
}

function FieldButton({
  label,
  disabled = false,
  onPress,
  children,
}: {
  label: string
  disabled?: boolean
  onPress(): void
  children: ReactNode
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{ width: TOUCH_TARGET, height: TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}
    >
      {children}
    </Pressable>
  )
}
