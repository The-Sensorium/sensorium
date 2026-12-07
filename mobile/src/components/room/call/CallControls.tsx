import { useEffect, useState } from 'react'
import { AccessibilityInfo, Platform, Pressable, View } from 'react-native'
import { useConnectionState, useLocalParticipant, useRoomContext } from '@livekit/react-native'
import { ConnectionState } from 'livekit-client'
import { MicrophoneIcon, MicrophoneSlashIcon, PhoneSlashIcon, SpeakerHighIcon, SpeakerSlashIcon, VideoCameraIcon, VideoCameraSlashIcon } from 'phosphor-react-native'
import { hasExternalAudioOutputLive, setSpeakerEnabledLive } from '../../../lib/call-audio'
import { useTheme } from '../../../lib/use-theme'
import { useClusterOnAccent } from '../../../lib/cluster-theme'
import { useResolvedScheme } from '../../../lib/theme-choice'

interface CallControlsProps {
  onHangUp: () => void
  initialMicOn: boolean
  initialCameraOn: boolean
}

/** Mic, camera, speaker, and hang-up. */
export function CallControls({ onHangUp, initialMicOn, initialCameraOn }: CallControlsProps) {
  const t = useTheme()
  const onAccent = useClusterOnAccent() ?? t.onPrimary
  const scheme = useResolvedScheme()
  const { localParticipant } = useLocalParticipant()
  const room = useRoomContext()
  const connection = useConnectionState()
  const live = connection === ConnectionState.Connected
  const [micOn, setMicOn] = useState(initialMicOn)
  const [cameraOn, setCameraOn] = useState(initialCameraOn)
  const [speakerOn, setSpeakerOn] = useState(true)

  // Setup routes to the speaker unless an external device is connected, in
  // which case the toggle starts off so it reflects the actual route. iOS
  // cannot report external devices, so the toggle keeps its speaker default.
  useEffect(() => {
    let cancelled = false
    void hasExternalAudioOutputLive(Platform.OS).then((external) => {
      if (!cancelled && external) setSpeakerOn(false)
    })
    return () => {
      cancelled = true
    }
  }, [])

  async function toggleMic() {
    const next = !micOn
    setMicOn(next)
    try {
      await localParticipant.setMicrophoneEnabled(next)
      AccessibilityInfo.announceForAccessibility(next ? 'Microphone on' : 'Microphone muted')
    } catch {
      setMicOn(!next)
    }
  }

  async function toggleCamera() {
    const next = !cameraOn
    setCameraOn(next)
    try {
      await localParticipant.setCameraEnabled(next)
      AccessibilityInfo.announceForAccessibility(next ? 'Camera on' : 'Camera off')
    } catch {
      setCameraOn(!next)
    }
  }

  // Hang-up must disconnect LiveKit explicitly: the call screen can unmount
  // on top of a live session (back, swipe, state reset), and relying on the
  // unmount cleanup alone can leave the media connection alive long enough
  // for remote clients to keep a muted, no-network ghost tile.
  // Fire-and-forget so a stalled disconnect never blocks leaving; the parent
  // releases the server seat and unmounts the session regardless.
  function handleHangUp() {
    void room?.disconnect()?.catch(() => {})
    onHangUp()
  }

  async function toggleSpeaker() {
    const next = !speakerOn
    setSpeakerOn(next)
    const applied = await setSpeakerEnabledLive(next, Platform.OS)
    if (!applied) {
      setSpeakerOn(!next)
    } else {
      AccessibilityInfo.announceForAccessibility(next ? 'Speaker on' : 'Speaker off')
    }
  }

  const buttons = [
    {
      label: micOn ? 'Mute' : 'Unmute',
      on: micOn,
      onPress: toggleMic,
      onIcon: <MicrophoneIcon size={20} color={onAccent} weight="bold" />,
      offIcon: <MicrophoneSlashIcon size={20} color={t.onSurfaceVariant} weight="bold" />,
    },
    {
      label: cameraOn ? 'Camera off' : 'Camera on',
      on: cameraOn,
      onPress: toggleCamera,
      onIcon: <VideoCameraIcon size={20} color={onAccent} weight="bold" />,
      offIcon: <VideoCameraSlashIcon size={20} color={t.onSurfaceVariant} weight="bold" />,
    },
  ]

  return (
    <View style={{ padding: 16 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 16 }}>
        {buttons.map((b) => (
          <Pressable
            key={b.label}
            accessibilityLabel={b.label}
            accessibilityRole="button"
            accessibilityHint={b.label === 'Mute' || b.label === 'Unmute' ? 'Double tap to toggle your microphone' : 'Double tap to toggle your camera'}
            accessibilityState={{ selected: b.on, disabled: !live }}
            onPress={() => void b.onPress()}
            disabled={!live}
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: b.on ? t.primary : t.surfaceHighest,
              opacity: live ? 1 : 0.6,
            }}
          >
            {b.on ? b.onIcon : b.offIcon}
          </Pressable>
        ))}
        <Pressable
          accessibilityLabel={speakerOn ? 'Speaker off' : 'Speaker on'}
          accessibilityRole="button"
          accessibilityHint="Double tap to toggle the speaker"
          accessibilityState={{ selected: speakerOn, disabled: !live }}
          onPress={() => void toggleSpeaker()}
          disabled={!live}
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: speakerOn ? t.primary : t.surfaceHighest,
            opacity: live ? 1 : 0.6,
          }}
        >
          {speakerOn ? (
            <SpeakerHighIcon size={20} color={onAccent} weight="bold" />
          ) : (
            <SpeakerSlashIcon size={20} color={t.onSurfaceVariant} weight="bold" />
          )}
        </Pressable>
        <Pressable
          accessibilityLabel="Hang up"
          accessibilityRole="button"
          onPress={handleHangUp}
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: scheme === 'dark' ? t.errorContainer : t.error,
          }}
        >
          <PhoneSlashIcon size={20} color={t.onPrimary} weight="bold" />
        </Pressable>
      </View>
    </View>
  )
}
