import type { ReactNode } from 'react'
import { Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { radii } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { PrimaryButton, SecondaryButton } from './ui'

/** Bottom sheet around an iOS date or time picker, which renders in place
 * instead of opening its own dialog the way Android's does. */
export function PickerSheet({
  title,
  onClose,
  onDone,
  children,
}: {
  title: string
  onClose: () => void
  onDone: () => void
  children: ReactNode
}) {
  const t = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: t.scrim, justifyContent: 'flex-end' }}>
        <Pressable
          accessibilityLabel="Close picker"
          onPress={onClose}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <View
          style={{
            backgroundColor: t.surfaceRaised,
            borderTopLeftRadius: radii.xl,
            borderTopRightRadius: radii.xl,
            paddingHorizontal: 20,
            paddingTop: 20,
            paddingBottom: 20 + insets.bottom,
          }}
        >
          <Text accessibilityRole="header" style={{ fontSize: 18, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>
            {title}
          </Text>
          <View style={{ alignItems: 'center', marginTop: 8 }}>{children}</View>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 16 }}>
            <SecondaryButton title="Cancel" onPress={onClose} />
            <View style={{ flex: 1 }}>
              <PrimaryButton title="Done" onPress={onDone} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  )
}
