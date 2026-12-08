import { Pressable, Text, View } from 'react-native'
import { Link } from 'expo-router'
import { ArchiveIcon, CalendarDotsIcon, CheckCircleIcon, CheckIcon, HourglassIcon, UsersIcon } from 'phosphor-react-native'
import type { ClusterTile } from '../features/discovery'
import { modeInfo } from '../lib/modes'
import { radii, shadowShape } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { useResolvedScheme } from '../lib/theme-choice'
import { STATUS_PALETTE } from '../lib/status-palette'

const formedFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
})

const statusMeta = {
  active: { icon: CheckCircleIcon, label: 'Active', palette: 'green' as const },
  introductions: { icon: HourglassIcon, label: 'Introductions in progress', palette: 'amber' as const },
  archived: { icon: ArchiveIcon, label: 'Archived', palette: null },
} as const

export function PublicClusterCard({
  cluster,
  isMember,
}: {
  cluster: ClusterTile
  isMember: boolean
}) {
  const t = useTheme()
  const scheme = useResolvedScheme()
  const status = statusMeta[cluster.status]
  const info = modeInfo(cluster.matching_mode)
  const Icon = info.icon
  const StatusIcon = status.icon
  const statusColor = status.palette ? STATUS_PALETTE[status.palette][scheme] : t.onSurfaceVariant

  const body = (
    <View
      style={{ backgroundColor: t.surfaceContainer, borderRadius: radii.xl, padding: 16, ...shadowShape, shadowColor: t.shadowColor }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Icon size={14} color={t.primary} />
            <Text
              style={{
                fontSize: 12,
                fontWeight: '600',
                textTransform: 'uppercase',
                letterSpacing: 1,
                color: t.primary,
                flexShrink: 1,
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
            {cluster.name}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 8 }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              backgroundColor: t.surfaceRaised,
              borderRadius: radii.pill,
              paddingHorizontal: 12,
              paddingVertical: 6,
              alignSelf: 'flex-start',
            }}
          >
            <UsersIcon size={14} color={t.onSurfaceVariant} />
            <Text style={{ fontSize: 12, fontWeight: '600', color: t.onSurfaceVariant }}>
              {cluster.member_count} members
            </Text>
          </View>
          {isMember ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: t.surfaceRaised,
                borderRadius: radii.pill,
                paddingHorizontal: 12,
                paddingVertical: 6,
                flexShrink: 0,
              }}
            >
              <CheckIcon size={14} color={t.primary} weight="bold" />
              <Text style={{ fontSize: 12, fontWeight: '600', color: t.primary }}>
                Your cluster
              </Text>
            </View>
          ) : null}
        </View>
      </View>
      <View style={{ marginTop: 12, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <StatusIcon size={16} color={statusColor} />
          <Text style={{ fontSize: 14, color: statusColor }}>{status.label}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <CalendarDotsIcon size={14} color={t.onSurfaceVariant} />
          <Text style={{ fontSize: 12, color: t.onSurfaceVariant }}>
            Formed {formedFormatter.format(new Date(cluster.created_at))}
          </Text>
        </View>
      </View>
    </View>
  )

  if (isMember) {
    return (
      <Link href={{ pathname: '/cluster/[clusterId]/room', params: { clusterId: cluster.id } }} asChild>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${cluster.name}`}
        style={{ marginBottom: 16 }}
      >
        {body}
      </Pressable>
    </Link>
    )
  }
  return <View style={{ marginBottom: 16 }}>{body}</View>
}
