import { Pressable, Text, View } from 'react-native'
import { Link, type Href } from 'expo-router'
import { ChatsIcon, UsersIcon } from 'phosphor-react-native'
import type { MyCluster } from '../features/matching'
import { isCreatedCluster, isPendingCreated } from '../features/created-clusters'
import { useMyMembership } from '../features/introductions'
import { modeInfo } from '../lib/modes'
import { radii, shadowShape } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { useClusterTheme } from '../lib/use-cluster-appearance'
import { ClusterMuteButton } from './ClusterMuteButton'

function statusLabel(status: string): string {
  if (status === 'archived') return 'Archived'
  return 'Active'
}

// Chat + bell icon buttons side-by-side in the card corner: two filled
// 44px circles, each centred in a 48px touch target. The bottom row reserves the same width so status text
// never runs underneath the overlaid buttons.
const CHAT_MUTE_WIDTH = 48 + 48

export function ClusterCard({
  item,
  myIntroCompletedAt,
  unreadCount,
}: {
  item: MyCluster
  myIntroCompletedAt?: string | null
  unreadCount?: number
}) {
  const t = useTheme()
  const { cluster } = item
  const clusterTheme = useClusterTheme(cluster.id)
  const themed = clusterTheme.appearanceId !== 'default'
  const accent = clusterTheme.tokens.accent
  const accentText = clusterTheme.tokens.accentText
  const cardBg = clusterTheme.appearanceId === 'default' ? t.surfaceCard : clusterTheme.tokens.surface
  const info = modeInfo(cluster.matching_mode)
  const Icon = info.icon
  const needsIntros = myIntroCompletedAt === null
  const count = unreadCount ?? 0
  const created = isCreatedCluster(cluster)
  const pending = isPendingCreated(cluster, item.memberCount)
  const statusText = pending
    ? `Pending · ${3 - item.memberCount} more to activate`
    : needsIntros
      ? 'Complete your introductions'
      : statusLabel(cluster.status)
  const target: Href = { pathname: '/cluster/[clusterId]/room', params: { clusterId: cluster.id } }

  return (
    <View
      style={{
        backgroundColor: cardBg,
        borderRadius: radii.xl,
        padding: 16,
        marginBottom: 16,
        ...shadowShape,
        shadowColor: t.shadowColor,
      }}
    >
      <Link href={target} asChild>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${statusText}, open ${cluster.name}`}
          style={{ margin: -16, padding: 16, borderRadius: radii.xl }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {created ? (
                  <UsersIcon size={20} color={accent} />
                ) : (
                  <Icon size={20} color={accent} />
                )}
                <Text
                  style={{
                    fontSize: 12,
                    lineHeight: 16,
                    fontWeight: '600',
                    textTransform: 'uppercase',
                    letterSpacing: 1,
                    color: accentText,
                    flexShrink: 1,
                  }}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.4}
                >
                  {created ? 'Created cluster' : info.label}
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
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: t.cardAction,
                borderWidth: 1,
                borderColor: themed ? t.outlineVariant : 'transparent',
                borderRadius: radii.pill,
                paddingHorizontal: 12,
                paddingVertical: 6,
                alignSelf: 'flex-start',
              }}
            >
              <UsersIcon size={20} color={t.onSurfaceVariant} />
              <Text style={{ fontSize: 12, fontWeight: '600', color: t.onSurfaceVariant }}>
                {item.memberCount} members
              </Text>
            </View>
          </View>
          <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
            <Text style={{ flex: 1, fontSize: 14, color: t.onSurfaceVariant }}>
              {statusText}
            </Text>
            <View style={{ width: CHAT_MUTE_WIDTH }} />
          </View>
        </Pressable>
      </Link>
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          right: 10,
          bottom: 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Link href={target} asChild>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              count > 0
                ? `Open ${cluster.name} chat, ${count} unread messages`
                : `Open ${cluster.name} chat`
            }
            testID={`cluster-chat-${cluster.id}`}
            style={{
              position: 'relative',
              width: 48,
              height: 48,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {({ pressed }) => (
              <>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: pressed ? t.surfaceHighest : t.cardAction,
              }}
            >
              <ChatsIcon size={22} color={accent} />
            </View>
            {count > 0 && (
              <View
                testID={`cluster-unread-badge-${cluster.id}`}
                accessibilityLabel={`${count} unread messages`}
                accessibilityRole="text"
                style={{
                  position: 'absolute',
                  right: -2,
                  top: -2,
                  minWidth: 20,
                  minHeight: 20,
                  borderRadius: 10,
                  backgroundColor: t.error,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 4,
                }}
              >
                <Text
                  style={{ fontSize: 11, lineHeight: 16, fontWeight: '600', color: t.onError }}
                  maxFontSizeMultiplier={1.4}
                >
                  {count > 9 ? '9+' : count}
                </Text>
              </View>
            )}
              </>
            )}
          </Pressable>
        </Link>
        <ClusterMuteButton clusterId={cluster.id} clusterName={cluster.name} />
      </View>
    </View>
  )
}

/** ClusterCard with the caller's intro state: personalizes the pending copy. */
export function MemberClusterCard({ item, unreadCount }: { item: MyCluster; unreadCount?: number }) {
  const membership = useMyMembership(item.cluster.id)
  return (
    <ClusterCard
      item={item}
      myIntroCompletedAt={membership.data ? membership.data.intro_completed_at : undefined}
      unreadCount={unreadCount}
    />
  )
}
