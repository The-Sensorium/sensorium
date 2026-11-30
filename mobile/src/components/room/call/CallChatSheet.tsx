import { Pressable, Text, View } from 'react-native'
import { KeyboardStickyView } from 'react-native-keyboard-controller'
import { X } from 'lucide-react-native'
import { InCallChat } from './InCallChat'
import { radii } from '../../../lib/theme-tokens'
import { useTheme } from '../../../lib/use-theme'

/**
 * Bottom-sheet chat surface. Always mounted (hidden with `display: none`) so
 * `InCallChat`'s LiveKit `useChat` subscription survives closing the sheet —
 * on Android a `Modal` unmounts its children, which would drop the session
 * history and any messages received while the sheet was closed.
 */
export function CallChatSheet({
  open,
  onClose,
  onUnreadChange,
}: {
  open: boolean
  onClose: () => void
  onUnreadChange?: (count: number) => void
}) {
  const t = useTheme()

  return (
    <View
      pointerEvents={open ? 'auto' : 'none'}
      style={{
        position: 'absolute',
        top: 0,
        start: 0,
        end: 0,
        bottom: 0,
        justifyContent: 'flex-end',
        display: open ? 'flex' : 'none',
      }}
    >
      <Pressable
        accessibilityLabel="Close chat"
        onPress={onClose}
        style={{
          position: 'absolute',
          top: 0,
          start: 0,
          end: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
        }}
      />
      <KeyboardStickyView
        // The sheet rides the native keyboard frame instead of tracking
        // keyboard events and shifting with margin, which jumped on Android
        // and missed floating keyboards. The negative opened offset tucks the
        // sheet's bottom padding under the keyboard so the input row sits
        // flush above it.
        offset={{ opened: -16 }}
        style={{
          height: '60%',
          flexShrink: 1,
          backgroundColor: t.surface,
          borderTopLeftRadius: radii.xl,
          borderTopRightRadius: radii.xl,
          padding: 16,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 8,
          }}
        >
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>Messages</Text>
          <Pressable
            accessibilityLabel="Close chat"
            onPress={onClose}
            hitSlop={10}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} color={t.onSurfaceVariant} strokeWidth={1.5} />
          </Pressable>
        </View>
        <InCallChat open={open} onUnreadChange={onUnreadChange} />
      </KeyboardStickyView>
    </View>
  )
}
