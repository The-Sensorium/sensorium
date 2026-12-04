import { useEffect, useState, useSyncExternalStore } from 'react'
import { Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { usePathname } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  BACK_DEBUG_ENABLED,
  clearBackDebug,
  getBackDebugEvents,
  recordBackDebug,
  startBackDebugCapture,
  subscribeBackDebug,
} from '../lib/back-debug'
import { describeBackDebugEvent, formatBackDebugTime } from '../lib/back-debug-log'
import { radii } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'

/** Floating back-button log for test builds (EXPO_PUBLIC_BACK_DEBUG=1). The
 * tester opens it after pressing back and sends a screenshot. Renders nothing
 * in any other build. */
export function BackDebugPanel() {
  if (!BACK_DEBUG_ENABLED) return null
  return <BackDebugPanelInner />
}

function BackDebugPanelInner() {
  const t = useTheme()
  const { top } = useSafeAreaInsets()
  const pathname = usePathname()
  const events = useSyncExternalStore(subscribeBackDebug, getBackDebugEvents)
  const [open, setOpen] = useState(false)

  useEffect(() => startBackDebugCapture(), [])
  useEffect(() => {
    recordBackDebug('screen', pathname)
  }, [pathname])

  if (!open) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open back button log"
        onPress={() => setOpen(true)}
        // Left edge, mid-screen: clear of headers, tab bar and composers.
        style={{
          position: 'absolute',
          top: '45%',
          left: 0,
          zIndex: 1000,
          elevation: 1000,
          backgroundColor: t.inverseSurface,
          borderTopRightRadius: radii.pill,
          borderBottomRightRadius: radii.pill,
          paddingHorizontal: 12,
          paddingVertical: 8,
          opacity: 0.85,
        }}
      >
        <Text style={{ fontSize: 12, fontWeight: '600', color: t.inverseOnSurface }}>Back log {events.length}</Text>
      </Pressable>
    )
  }

  return (
    <View
      style={{
        position: 'absolute',
        top: top + 4,
        left: 8,
        right: 8,
        maxHeight: '60%',
        zIndex: 1000,
        elevation: 1000,
        backgroundColor: t.inverseSurface,
        borderRadius: radii.lg,
        padding: 12,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Text style={{ flex: 1, fontSize: 12, fontWeight: '600', color: t.inverseOnSurface }}>
          Back log, Android {String(Platform.Version)}
        </Text>
        <Pressable accessibilityRole="button" onPress={clearBackDebug} hitSlop={8} style={{ paddingHorizontal: 8, paddingVertical: 4 }}>
          <Text style={{ fontSize: 12, fontWeight: '600', color: t.inversePrimary }}>Clear</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => setOpen(false)} hitSlop={8} style={{ paddingHorizontal: 8, paddingVertical: 4 }}>
          <Text style={{ fontSize: 12, fontWeight: '600', color: t.inversePrimary }}>Close</Text>
        </Pressable>
      </View>
      <ScrollView style={{ marginTop: 8 }}>
        {events.length === 0 ? (
          <Text style={{ fontSize: 12, color: t.inverseOnSurface }}>No events yet.</Text>
        ) : (
          [...events].reverse().map((event, i) => (
            <Text
              key={`${event.at}-${i}`}
              style={{
                fontSize: 12,
                lineHeight: 18,
                color: t.inverseOnSurface,
                fontWeight: event.kind === 'back' ? '600' : '400',
              }}
            >
              {formatBackDebugTime(event.at)}  {describeBackDebugEvent(event)}
            </Text>
          ))
        )}
      </ScrollView>
    </View>
  )
}
