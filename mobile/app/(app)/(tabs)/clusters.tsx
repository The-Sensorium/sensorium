import { Pressable, Text, View } from 'react-native'
import { Link, router } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowRightIcon, PlusIcon, UsersIcon } from 'phosphor-react-native'
import type { Icon as PhosphorIcon } from 'phosphor-react-native'

import { CLUSTER_SIZE } from '../../../src/lib/constants'
import { AVAILABLE_MATCHING_MODES, queueCountLabel } from '../../../src/lib/mode-availability'
import { usePublicClusterCounts } from '../../../src/features/discovery'
import { useMyQueueStatus, useMyClusters, type MyCluster } from '../../../src/features/matching'
import { isPendingCreated } from '../../../src/features/created-clusters'
import { liftShadow, radii, shadowShape } from '../../../src/lib/theme-tokens'
import { useTheme } from '../../../src/lib/use-theme'
import { EmptyState, ErrorText, LoadingView, Screen } from '../../../src/components/ui'
import { usePullToRefresh } from '../../../src/lib/use-pull-to-refresh'
import { refetchFailed } from '../../../src/lib/refetch-failed'
import { LoadError } from '../../../src/components/LoadError'
import { ClusterCard } from '../../../src/components/ClusterCard'
import { useUnreadChatCounts } from '../../../src/features/notifications'

export default function ClustersScreen() {
  const t = useTheme()
  const clusters = useMyClusters()
  const counts = usePublicClusterCounts()
  const status = useMyQueueStatus()
  const unread = useUnreadChatCounts((clusters.data ?? []).length > 0)
  const unreadByCluster = unread.data ?? new Map<string, number>()
  const countByMode = new Map((counts.data ?? []).map((r) => [r.mode, r.cluster_count]))
  const queryClient = useQueryClient()
  const pull = usePullToRefresh([
    () => clusters.refetch(),
    () => counts.refetch(),
    () => status.refetch(),
    () => queryClient.refetchQueries({ queryKey: ['notification-prefs'] }),
  ])

  return (
    <Screen onRefresh={pull.onRefresh} refreshing={pull.refreshing}>
      <Text style={{ fontSize: 24, lineHeight: 30, letterSpacing: -0.2, fontWeight: '600', color: t.onSurface }} accessibilityRole="header">Clusters</Text>
      {clusters.data?.length !== 0 && (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create a cluster"
            onPress={() => router.push('/clusters/new')}
            style={{
              marginTop: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: t.primary,
              borderRadius: radii.pill,
              paddingHorizontal: 18,
              paddingVertical: 12,
              minHeight: 48,
              alignSelf: 'flex-start',
              ...liftShadow,
              shadowColor: t.shadowColor,
            }}
          >
            <PlusIcon size={16} color={t.onPrimary} weight="bold" />
            <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '600', color: t.onPrimary }}>
              Create a cluster
            </Text>
          </Pressable>
          <Text style={{ marginTop: 8, fontSize: 12, lineHeight: 18, color: t.onSurfaceVariant, marginBottom: 24 }}>
            Bring people you’ve met in Sensorium together in a new space.
          </Text>
        </>
      )}
      <ErrorText message={clusters.data ? pull.error : null} />

      <Text style={{ fontSize: 20, lineHeight: 28, fontWeight: '600', color: t.onSurface, marginBottom: 12 }}>
        Your clusters
      </Text>
      {clusters.isPending ? (
        <LoadingView />
      ) : !clusters.data ? (
        <LoadError what="your clusters" onRetry={() => refetchFailed([clusters, counts, status])} />
      ) : clusters.data.length === 0 ? (
        <EmptyState
          icon={UsersIcon}
          title="You’re not in a cluster yet"
          body={`Pick how you want to be matched below and we’ll find ${CLUSTER_SIZE - 1} people for you.`}
        />
      ) : (
        <ClusterList items={clusters.data} unreadByCluster={unreadByCluster} />
      )}

      <Text style={{ fontSize: 20, lineHeight: 28, fontWeight: '600', color: t.onSurface, marginTop: 24, marginBottom: 12 }}>
        Find a match
      </Text>
      {AVAILABLE_MATCHING_MODES.map((mode) => (
        <ModeTile
          key={mode.value}
          value={mode.value}
          label={mode.label}
          detail={mode.detail}
          icon={mode.icon}
          count={counts.data ? (countByMode.get(mode.value) ?? 0) : undefined}
          status={status.data?.find((r) => r.mode === mode.value)}
          statusKnown={status.data !== undefined}
        />
      ))}
    </Screen>
  )
}

function ClusterList({
  items,
  unreadByCluster,
}: {
  items: MyCluster[]
  unreadByCluster: Map<string, number>
}) {
  const pending = items.filter((i) => isPendingCreated(i.cluster, i.memberCount))
  const active = items.filter((i) => !isPendingCreated(i.cluster, i.memberCount))
  return (
    <View>
      {pending.map((item) => (
        <ClusterCard
          key={item.cluster.id}
          item={item}
          unreadCount={unreadByCluster.get(item.cluster.id) ?? 0}
        />
      ))}
      {active.map((item) => (
        <ClusterCard
          key={item.cluster.id}
          item={item}
          unreadCount={unreadByCluster.get(item.cluster.id) ?? 0}
        />
      ))}
    </View>
  )
}

function ModeTile({
  value,
  label,
  detail,
  icon: Icon,
  count,
  status,
  statusKnown,
}: {
  value: string
  label: string
  detail: string
  icon: PhosphorIcon
  count: number | undefined
  status: { cluster_id: string | null; joined: boolean; waiting: number } | undefined
  statusKnown: boolean
}) {
  const t = useTheme()
  const stateLine = status
    ? status.cluster_id
      ? "You're in a cluster"
      : status.joined
        ? queueCountLabel(value, status.waiting)
        : 'No queue yet'
    : statusKnown
      ? 'No queue yet'
      : '…'

  return (
    <Link href={{ pathname: '/mode/[modeId]', params: { modeId: value } }} asChild>
      <Pressable
        style={{ backgroundColor: t.surfaceCard, borderRadius: radii.xl, padding: 16, marginBottom: 16, ...shadowShape, shadowColor: t.shadowColor }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
            <Icon size={20} color={t.primary} />
            <Text style={{ fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 1, color: t.primary }}>
              {label}
            </Text>
          </View>
          <View
            style={{ backgroundColor: t.surfaceRaised, borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 6 }}
          >
            <Text style={{ fontSize: 12, fontWeight: '600', color: t.onSurfaceVariant }}>
              {count === undefined ? '…' : `${count} ${count === 1 ? 'cluster' : 'clusters'}`}
            </Text>
          </View>
        </View>
        <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>{detail}</Text>
        <View style={{ marginTop: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ fontSize: 12, fontWeight: '600', color: t.onSurfaceVariant }}>{stateLine}</Text>
          <ArrowRightIcon size={16} color={t.onSurfaceVariant} weight="bold" />
        </View>
      </Pressable>
    </Link>
  )
}
