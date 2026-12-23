import { Pressable, Text, View } from 'react-native'
import { Link } from 'expo-router'
import { CLUSTER_SIZE } from '../lib/constants'
import { AGE_MATCH_NOTE, isAgeFilteredMode, queueCountLabel } from '../lib/mode-availability'
import { useQueueCount, type MyQueueEntry } from '../features/matching'
import { modeInfo } from '../lib/modes'
import { WhatsNextSteps } from './WhatsNextSteps'
import { radii, shadowShape } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'

export function QueueProgress({ mode, queueKey }: { mode: MyQueueEntry['mode']; queueKey: string | null }) {
  const t = useTheme()
  const { count, isLoading } = useQueueCount(mode, queueKey)
  const current = count ?? 0
  const label = isLoading && count === null ? 'Checking…' : queueCountLabel(mode, current)

  if (isAgeFilteredMode(mode)) {
    return (
      <View>
        <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }}>{label}</Text>
        <Text style={{ marginTop: 6, fontSize: 14, lineHeight: 22, color: t.onSurfaceVariant }}>
          {AGE_MATCH_NOTE}
        </Text>
      </View>
    )
  }

  const pct = Math.min(100, Math.round((current / CLUSTER_SIZE) * 100))

  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 14, color: t.onSurfaceVariant }}>
          {label}
        </Text>
        <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }}>{pct}%</Text>
      </View>
      <View
        style={{
          marginTop: 6,
          height: 8,
          borderRadius: 4,
          backgroundColor: t.surfaceContainer,
        }}
      >
        <View
          style={{
            height: '100%',
            borderRadius: 4,
            backgroundColor: t.primary,
            width: `${pct}%`,
          }}
        />
      </View>
    </View>
  )
}

export function QueueCard({ entry }: { entry: MyQueueEntry }) {
  const t = useTheme()
  const info = modeInfo(entry.mode)
  const Icon = info.icon

  return (
    <Link href={{ pathname: '/queue/[queueId]', params: { queueId: entry.mode } }} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${info.label} queue`}
        style={{
          backgroundColor: t.surfaceRaised,
          borderRadius: radii.xl,
          padding: 16,
          marginBottom: 16,
          ...shadowShape,
          shadowColor: t.shadowColor,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon size={14} color={t.primary} />
          <Text
            style={{
              fontSize: 12,
              fontWeight: '600',
              textTransform: 'uppercase',
              letterSpacing: 1,
              color: t.primary,
            }}
            numberOfLines={1}
          >
            {info.label}
          </Text>
        </View>
        <Text
          style={{ marginTop: 4, fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface }}
          numberOfLines={1}
          maxFontSizeMultiplier={1.4}
        >
          {entry.mode === 'open_mix' ? 'Open pool' : entry.queue_key}
        </Text>
        <View style={{ marginTop: 16 }}>
          <QueueProgress mode={entry.mode} queueKey={entry.queue_key} />
        </View>
        <WhatsNextSteps compact />
      </Pressable>
    </Link>
  )
}
