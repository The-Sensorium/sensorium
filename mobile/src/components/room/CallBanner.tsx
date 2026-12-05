import { Pressable, Text, View } from 'react-native'
import { PhoneIcon } from 'phosphor-react-native'
import { radii } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'
import type { RoomCall } from './use-room-call'

export function CallBanner({
  call,
  initiatorName,
  onAccent,
}: {
  call: RoomCall
  initiatorName: string
  onAccent: string
}) {
  const t = useTheme()
  const live = call.call
  if (!live) return null
  const locked = call.pending || call.refreshing
  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: 8 }}>
      <View
        accessibilityLabel="Cluster call"
        style={{
          backgroundColor: t.surfaceContainer,
          borderWidth: 1,
          borderColor: t.primary,
          borderRadius: radii.xl,
          paddingHorizontal: 16,
          paddingVertical: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: t.primary,
          }}
        >
          <PhoneIcon size={16} color={onAccent} weight="bold" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }} numberOfLines={1}>
            {call.joined
              ? 'You are in this call'
              : live.status === 'ringing'
                ? `${initiatorName} started a call`
                : 'A call is live'}
          </Text>
          <Text style={{ fontSize: 12, color: t.onSurfaceVariant }}>
            {call.participantCount} in the call
          </Text>
        </View>
        <Pressable
          accessibilityLabel={call.joined ? 'Return to call' : 'Join call'}
          onPress={() => (call.joined ? call.openCall(live.id) : void call.join(live.id))}
          disabled={locked}
          style={{
            backgroundColor: t.primary,
            borderRadius: radii.pill,
            paddingHorizontal: 20,
            paddingVertical: 12,
            minHeight: 48,
            justifyContent: 'center',
            opacity: locked ? 0.6 : 1,
          }}
        >
          <Text style={{ fontSize: 14, fontWeight: '600', color: onAccent }}>
            {call.joined ? 'Open' : 'Join'}
          </Text>
        </Pressable>
        {call.joined ? (
          <Pressable
            accessibilityLabel="Leave call"
            onPress={() => void call.leave(live.id)}
            disabled={call.leaving || call.refreshing}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 12,
              minHeight: 48,
              justifyContent: 'center',
              opacity: call.leaving || call.refreshing ? 0.6 : 1,
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurfaceVariant }}>
              Leave
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  )
}
