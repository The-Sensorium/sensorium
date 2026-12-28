import { Pressable, Text, View } from 'react-native'
import { router } from 'expo-router'
import { ArrowLeftIcon, PhoneIcon } from 'phosphor-react-native'
import { ClusterMenu } from '../ClusterMenu'
import { useTheme } from '../../lib/use-theme'
import type { RoomCall } from './use-room-call'

export function RoomHeader({
  clusterId,
  name,
  subtitle,
  accentText,
  call,
}: {
  clusterId: string
  name: string
  subtitle: string
  accentText: string
  /** Left out where the cluster cannot hold calls yet. */
  call?: RoomCall
}) {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingStart: 4, paddingEnd: 16, paddingVertical: 12 }}>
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
        style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
      >
        <ArrowLeftIcon size={20} color={accentText} weight="bold" />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, paddingHorizontal: 4 }}>
        <Text style={{ fontSize: 17, lineHeight: 22, fontWeight: '600', color: t.onSurface }} numberOfLines={1} maxFontSizeMultiplier={1.4} accessibilityRole="header">
          {name}
        </Text>
        <Text style={{ fontSize: 12, lineHeight: 16, color: t.onSurfaceVariant }} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      {call ? <CallButton call={call} accentText={accentText} /> : null}
      <ClusterMenu clusterId={clusterId} active="room" />
    </View>
  )
}

function CallButton({ call, accentText }: { call: RoomCall; accentText: string }) {
  const t = useTheme()
  const live = call.call
  // Starting while a leave is in flight races it, and start_call hands back
  // the not-yet-ended call. A live call locks like its banner does, until the
  // query confirms it has not just ended.
  const locked = call.leaving || (live !== null && call.refreshing)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={!live ? 'Start a call' : call.joined ? 'Return to call' : 'Join call'}
      accessibilityState={{ disabled: locked }}
      disabled={locked}
      onPress={() => {
        if (!live) call.start()
        else if (call.joined) call.openCall(live.id)
        else call.join(live.id)
      }}
      style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', opacity: locked ? 0.6 : 1 }}
    >
      <PhoneIcon size={20} color={live ? accentText : t.onSurfaceVariant} weight={live ? 'fill' : 'regular'} />
    </Pressable>
  )
}
