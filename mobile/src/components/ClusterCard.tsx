import { Pressable, Text, View } from 'react-native'
import { Link, type Href } from 'expo-router'
import { UsersIcon } from 'phosphor-react-native'
import type { MyCluster } from '../features/matching'
import { isCreatedCluster } from '../features/created-clusters'
import { modeInfo } from '../lib/modes'
import { radii, shadowShape } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { useClusterTheme } from '../lib/use-cluster-appearance'
import { ChatIcon } from './ChatIcon'
import { ClusterMuteButton } from './ClusterMuteButton'

// The whole card opens the chat, so the corner holds only the mute bell: a
// filled 44px circle in a 48px touch target. The bottom row reserves that
// width so the cluster name never runs underneath the overlaid button.
const MUTE_WIDTH = 48

export function ClusterCard({
  item,
  unreadCount,
}: {
  item: MyCluster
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
  const count = unreadCount ?? 0
  const created = isCreatedCluster(cluster)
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
          accessibilityLabel={
            count > 0
              ? `Open ${cluster.name}, ${count} unread ${count === 1 ? 'message' : 'messages'}`
              : `Open ${cluster.name}`
          }
          style={{ margin: -16, padding: 16, borderRadius: radii.xl }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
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
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                backgroundColor: t.surfaceRaised,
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
            {/* Chat glyph with the unread badge, part of the card link (which
                opens the chat and reads the count) rather than its own control. */}
            <View
              testID={`cluster-chat-${cluster.id}`}
              accessible={false}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: t.surfaceRaised,
              }}
            >
              {/* Neutral until there is something to read, like the mute bell. */}
              <ChatIcon size={24} color={count > 0 ? accent : t.onSurfaceVariant} />
              {count > 0 && (
                <View
                  testID={`cluster-unread-badge-${cluster.id}`}
                  style={{
                    position: 'absolute',
                    right: -4,
                    top: -4,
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
            </View>
            <Text
              style={{ flex: 1, fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface }}
              numberOfLines={1}
              maxFontSizeMultiplier={1.4}
            >
              {cluster.name}
            </Text>
            <View style={{ width: MUTE_WIDTH }} />
          </View>
        </Pressable>
      </Link>
      <View pointerEvents="box-none" style={{ position: 'absolute', right: 10, bottom: 10 }}>
        <ClusterMuteButton clusterId={cluster.id} clusterName={cluster.name} />
      </View>
    </View>
  )
}
