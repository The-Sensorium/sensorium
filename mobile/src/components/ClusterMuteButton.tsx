import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { BellIcon, BellSlashIcon } from 'phosphor-react-native'
import { useNotificationPrefs, useUpsertNotificationPrefs } from '../features/notifications'
import { isClusterPushMuted, mutedUntilForDuration, type MuteDurationKey } from '../lib/cluster-mute'
import { toErrorMessage } from '../lib/error'
import { useClusterTheme } from '../lib/use-cluster-appearance'
import { useTheme } from '../lib/use-theme'
import { MuteDurationSheet } from './MuteDurationSheet'
import { IconButton } from './ui'

/**
 * Per-cluster push-mute bell for cluster cards. Tapping opens the duration
 * sheet; muting only stops pushes, unread counts and Settings are untouched.
 * Sibling of the card links on purpose: it must never trigger navigation.
 */
export function ClusterMuteButton({
  clusterId,
  clusterName,
}: {
  clusterId: string
  clusterName: string
}) {
  const t = useTheme()
  const clusterTheme = useClusterTheme(clusterId)
  const prefs = useNotificationPrefs()
  const upsert = useUpsertNotificationPrefs()
  const [sheetOpen, setSheetOpen] = useState(false)
  const [pendingKey, setPendingKey] = useState<MuteDurationKey | 'unmute' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const mutedUntil = useMemo(
    () => (prefs.data ?? []).find((p) => p.cluster_id === clusterId)?.push_muted_until ?? null,
    [prefs.data, clusterId],
  )
  const muted = isClusterPushMuted(mutedUntil)
  const busy = pendingKey !== null

  function openSheet() {
    setError(null)
    setSheetOpen(true)
  }

  function closeSheet() {
    if (busy) return
    setSheetOpen(false)
    setError(null)
  }

  async function apply(push_muted_until: string | null, key: MuteDurationKey | 'unmute') {
    setPendingKey(key)
    setError(null)
    try {
      await upsert.mutateAsync({ clusterId, toggles: {}, push_muted_until })
      setSheetOpen(false)
    } catch (err) {
      setError(toErrorMessage(err, 'Could not update. Try again.'))
    } finally {
      setPendingKey(null)
    }
  }

  return (
    <View>
      <IconButton
        tinted
        onPress={openSheet}
        accessibilityLabel={muted ? `Change mute for ${clusterName}` : `Mute ${clusterName} notifications`}
        testID={`cluster-mute-${clusterId}`}
        icon={
          muted ? (
            <BellSlashIcon size={22} color={clusterTheme.tokens.accent} />
          ) : (
            <BellIcon size={22} color={t.onSurfaceVariant} />
          )
        }
      />
      <MuteDurationSheet
        open={sheetOpen}
        onClose={closeSheet}
        clusterName={clusterName}
        muted={muted}
        mutedUntil={mutedUntil}
        headerFill={clusterTheme.tokens.accent}
        headerOnFill={clusterTheme.tokens.onAccent}
        pendingKey={pendingKey}
        error={error}
        onSelect={(key) => void apply(mutedUntilForDuration(key), key)}
        onUnmute={() => void apply(null, 'unmute')}
      />
    </View>
  )
}
