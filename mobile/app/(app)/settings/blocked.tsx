import { Pressable, Text, View } from 'react-native'
import { ArrowLeftIcon } from 'phosphor-react-native'
import { useMyBlocks } from '../../../src/features/moderation'
import { useClusterBack } from '../../../src/lib/use-cluster-back'
import { radii } from '../../../src/lib/theme-tokens'
import { useTheme } from '../../../src/lib/use-theme'
import { Avatar } from '../../../src/components/Avatar'
import { BlockButton } from '../../../src/components/BlockButton'
import { Card, LoadingView, Screen } from '../../../src/components/ui'

export default function BlockedMembersScreen() {
  const t = useTheme()
  const blocks = useMyBlocks()
  const goBack = useClusterBack('/settings')
  const blocked = blocks.data ?? []

  return (
    <Screen>
      <Pressable
        onPress={goBack}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={12}
        style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingVertical: 12, minHeight: 48, paddingRight: 16, marginBottom: 12 }}
      >
        <ArrowLeftIcon size={18} color={t.primary} weight="bold" />
        <Text style={{ fontSize: 15, fontWeight: '600', color: t.primary }}>
          Back
        </Text>
      </Pressable>

      <Text style={{ fontSize: 24, lineHeight: 30, letterSpacing: -0.2, fontWeight: '600', color: t.onSurface }} accessibilityRole="header">
        Blocked members
      </Text>
      <Text style={{ marginTop: 4, marginBottom: 16, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>
        You and a blocked member do not see each other’s messages, posts, comments, or signals. Neither person is told.
      </Text>

      {blocks.isLoading ? (
        <LoadingView />
      ) : blocks.isError ? (
        <Card>
          <Text accessibilityRole="alert" style={{ fontSize: 14, lineHeight: 20, color: t.error }}>
            Couldn’t load your blocked members. Please try again.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try loading blocked members again"
            hitSlop={8}
            onPress={() => void blocks.refetch()}
            style={{ marginTop: 4, paddingVertical: 8, minHeight: 44, alignItems: 'flex-start', justifyContent: 'center' }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.primary }}>
              Try again
            </Text>
          </Pressable>
        </Card>
      ) : blocked.length === 0 ? (
        <Card plain>
          <Text style={{ fontSize: 14, lineHeight: 20, textAlign: 'center', color: t.onSurfaceVariant }}>
            You haven’t blocked anyone.
          </Text>
        </Card>
      ) : (
        <View style={{ gap: 8 }}>
          {blocked.map((b) => (
            <View
              key={b.blocked_id}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, borderWidth: 1, borderColor: t.outlineVariant, borderRadius: radii.md, paddingHorizontal: 16, paddingVertical: 10 }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                <Avatar name={b.display_name ?? 'Member'} src={b.avatar_url} size={32} />
                <Text style={{ fontSize: 14, color: t.onSurface }} numberOfLines={1}>
                  {b.display_name ?? 'Member'}
                </Text>
              </View>
              <BlockButton targetUserId={b.blocked_id} targetName={b.display_name ?? 'Member'} />
            </View>
          ))}
        </View>
      )}
    </Screen>
  )
}
