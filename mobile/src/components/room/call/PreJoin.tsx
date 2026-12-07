import { useState } from 'react'
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native'
import { useCameraPermissions, useMicrophonePermissions } from 'expo-camera'
import { MicrophoneIcon, MicrophoneSlashIcon, VideoCameraIcon, VideoCameraSlashIcon } from 'phosphor-react-native'
import { radii } from '../../../lib/theme-tokens'
import { useTheme } from '../../../lib/use-theme'

export interface PreJoinChoices {
  mic: boolean
  camera: boolean
}

interface PreJoinProps {
  initialMicOn: boolean
  initialCameraOn: boolean
  onJoin(choices: PreJoinChoices): void
  onCancel(): void
  /** The start or join request is in flight. */
  pending?: boolean
  /** Why the last start or join failed. */
  error?: string | null
}

/**
 * Pre-join sheet: explains mic/camera use before the OS prompt, requests
 * permissions, and lets the caller choose devices before connecting. Calls are
 * audio-first on mobile, so the camera starts off. Denied permissions narrow
 * the join (audio-only / muted) instead of blocking it.
 *
 * The permission hooks start as null while the OS status loads. Null renders
 * a calm loader, never the Continue screen, so mounting (or remounting) the
 * sheet cannot flash the Continue content in and out.
 */
export function PreJoin({ initialMicOn, initialCameraOn, onJoin, onCancel, pending = false, error = null }: PreJoinProps) {
  const t = useTheme()
  const [cameraPermission, requestCameraPermission] = useCameraPermissions()
  const [micPermission, requestMicPermission] = useMicrophonePermissions()
  const [mic, setMic] = useState(initialMicOn)
  const [camera, setCamera] = useState(initialCameraOn)
  const [requesting, setRequesting] = useState(false)

  const cameraResolved =
    cameraPermission !== null && cameraPermission.status !== 'undetermined'
  const micResolved = micPermission !== null && micPermission.status !== 'undetermined'
  const camGranted = cameraPermission?.status === 'granted'
  const micGranted = micPermission?.status === 'granted'

  async function requestPermissions() {
    setRequesting(true)
    try {
      await Promise.all([requestCameraPermission(), requestMicPermission()])
    } catch {
      // Denial surfaces through the permission state above; nothing to do here.
    } finally {
      setRequesting(false)
    }
  }

  function openSettings() {
    void Linking.openSettings()
  }

  const toggleBase = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 12,
    backgroundColor: t.surfaceContainer,
    borderRadius: radii.xl,
    paddingHorizontal: 16,
    paddingVertical: 12,
  }

  if (!cameraResolved || !micResolved) {
    if (cameraPermission === null || micPermission === null) {
      return (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <ActivityIndicator color={t.primary} />
          <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>Preparing the call…</Text>
          <Pressable
            accessibilityLabel="Cancel"
            onPress={onCancel}
            hitSlop={8}
            style={{ alignItems: 'center', paddingVertical: 12, minHeight: 48, justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurfaceVariant }}>Cancel</Text>
          </Pressable>
        </View>
      )
    }
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 16, gap: 16 }}>
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 20, lineHeight: 28, fontWeight: '600', color: t.onSurface, textAlign: 'center' }}>
            Join the call
          </Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant, textAlign: 'center' }}>
            Calls use your microphone and, if you turn it on, your camera. Your
            camera starts off.
          </Text>
        </View>
        <Pressable
          accessibilityLabel="Continue"
          onPress={() => void requestPermissions()}
          disabled={requesting}
          style={{
            backgroundColor: t.primary,
            borderRadius: radii.pill,
            paddingVertical: 14,
            minHeight: 48,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: requesting ? 0.6 : 1,
          }}
        >
          {requesting ? (
            <ActivityIndicator size="small" color={t.onPrimary} />
          ) : (
            <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onPrimary }}>Continue</Text>
          )}
        </Pressable>
        <Pressable
          accessibilityLabel="Cancel"
          onPress={onCancel}
          hitSlop={8}
          style={{ alignItems: 'center', paddingVertical: 12, minHeight: 48, justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.onSurfaceVariant }}>Cancel</Text>
        </Pressable>
      </View>
    )
  }

  const toggles = [
    {
      key: 'mic',
      label: 'Microphone',
      on: mic,
      granted: micGranted,
      onPress: () => setMic((v) => !v),
      onIcon: <MicrophoneIcon size={20} color={t.onPrimary} weight="bold" />,
      offIcon: <MicrophoneSlashIcon size={20} color={t.onSurface} weight="bold" />,
    },
    {
      key: 'camera',
      label: 'Camera',
      on: camera,
      granted: camGranted,
      onPress: () => setCamera((v) => !v),
      onIcon: <VideoCameraIcon size={20} color={t.onPrimary} weight="bold" />,
      offIcon: <VideoCameraSlashIcon size={20} color={t.onSurface} weight="bold" />,
    },
  ]

  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 16, gap: 12 }}>
      <Text style={{ fontSize: 20, lineHeight: 28, fontWeight: '600', color: t.onSurface, textAlign: 'center' }}>
        Join the call
      </Text>
      {toggles.map((toggle) => (
        <View key={toggle.key} style={{ gap: 4 }}>
          <View style={toggleBase}>
            <Pressable
              accessibilityLabel={toggle.on ? `Turn ${toggle.label} off` : `Turn ${toggle.label} on`}
              onPress={toggle.onPress}
              disabled={!toggle.granted}
              style={{
                width: 48,
                height: 48,
                borderRadius: 24,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: toggle.on && toggle.granted ? t.primary : t.surfaceHighest,
                opacity: toggle.granted ? 1 : 0.6,
              }}
            >
              {toggle.on && toggle.granted ? toggle.onIcon : toggle.offIcon}
            </Pressable>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }}>
                {toggle.label}
              </Text>
              {!toggle.granted ? (
                <Text style={{ fontSize: 12, lineHeight: 16, color: t.onSurfaceVariant }}>
                  {toggle.key === 'camera'
                    ? 'Camera unavailable. You will join audio-only.'
                    : 'Microphone unavailable. You will join muted.'}
                </Text>
              ) : null}
            </View>
          </View>
        </View>
      ))}
      {(!camGranted || !micGranted) && (
        <Pressable
          accessibilityLabel="Open settings"
          onPress={openSettings}
          hitSlop={8}
          style={{ alignItems: 'center', paddingVertical: 12, minHeight: 48, justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.primary }}>
            Open settings to enable access
          </Text>
        </Pressable>
      )}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={{ fontSize: 14, lineHeight: 20, color: t.error, textAlign: 'center' }}>
          {error}
        </Text>
      ) : null}
      <Pressable
        accessibilityLabel="Join call"
        onPress={() => onJoin({ mic: mic && micGranted, camera: camera && camGranted })}
        disabled={pending}
        style={{
          backgroundColor: t.primary,
          borderRadius: radii.pill,
          paddingVertical: 14,
          minHeight: 48,
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 8,
          opacity: pending ? 0.6 : 1,
        }}
      >
        {pending ? (
          <ActivityIndicator size="small" color={t.onPrimary} />
        ) : (
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onPrimary }}>Join call</Text>
        )}
      </Pressable>
      <Pressable
        accessibilityLabel="Cancel"
        onPress={onCancel}
        disabled={pending}
        hitSlop={8}
        style={{ alignItems: 'center', paddingVertical: 12, minHeight: 48, justifyContent: 'center' }}
      >
        <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurfaceVariant }}>Cancel</Text>
      </Pressable>
    </View>
  )
}
