import { Pressable, Text, View } from 'react-native'
import { router } from 'expo-router'
import { ArrowLeftIcon } from 'phosphor-react-native'
import { ClusterMenu } from '../ClusterMenu'
import { useTheme } from '../../lib/use-theme'

export function RoomHeader({
  clusterId,
  name,
  subtitle,
  accentText,
}: {
  clusterId: string
  name: string
  subtitle: string
  accentText: string
}) {
  const t = useTheme()
  return (
    <View style={{ position: 'relative', flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to home"
        onPress={() => {
          // Deterministic parent, not history: the room always exits to
          // Home even when it was opened from settings, signals, or a
          // push tap.
          router.dismissTo('/home')
        }}
        hitSlop={8}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48, justifyContent: 'center', paddingRight: 8 }}
      >
        <ArrowLeftIcon size={18} color={accentText} weight="bold" />
        <Text style={{ fontSize: 15, fontWeight: '600', color: accentText }}>
          Home
        </Text>
      </Pressable>
      <View style={{ flex: 1 }} />
      <View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, bottom: 0, start: 0, end: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 88 }}
      >
        <Text style={{ fontSize: 17, lineHeight: 22, fontWeight: '600', color: t.onSurface, textAlign: 'center' }} numberOfLines={1} maxFontSizeMultiplier={1.4} accessibilityRole="header">
          {name}
        </Text>
        <Text style={{ fontSize: 12, lineHeight: 16, color: t.onSurfaceVariant, textAlign: 'center' }}>
          {subtitle}
        </Text>
      </View>
      <ClusterMenu clusterId={clusterId} active="room" />
    </View>
  )
}
