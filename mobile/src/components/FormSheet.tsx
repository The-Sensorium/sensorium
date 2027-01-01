import type { ComponentProps, ReactNode } from 'react'
import { Pressable, Text, View, useWindowDimensions } from 'react-native'
import Animated, { FadeIn, SlideInDown, useAnimatedStyle } from 'react-native-reanimated'
import { useKeyboardState, useReanimatedKeyboardAnimation } from 'react-native-keyboard-controller'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { XIcon } from 'phosphor-react-native'
import { radii } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'

/** Bottom sheet for forms with text entry. Render it from a transparent route
 * (`presentation: 'transparentModal'`), never inside a React Native Modal: a
 * Modal is its own Android window, whose keyboard frame differs from the app's
 * and which Android redraws too small while the keyboard hides. Put scrolling
 * content first and the input plus actions in a SheetFooter, so the field
 * being typed in and its button stay above the keyboard. */
export function FormSheet({
  title,
  onClose,
  closeDisabled,
  children,
}: {
  title: string
  onClose: () => void
  closeDisabled?: boolean
  children: ReactNode
}) {
  const t = useTheme()
  return (
    <View style={{ flex: 1 }}>
      <Animated.View entering={FadeIn} style={{ position: 'absolute', start: 0, end: 0, top: 0, bottom: 0, backgroundColor: t.scrim }}>
        <Pressable accessibilityLabel="Close dialog" onPress={onClose} disabled={closeDisabled} style={{ flex: 1 }} />
      </Animated.View>
      <KeyboardSheet>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingStart: 20, paddingEnd: 8, paddingTop: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text accessibilityRole="header" style={{ fontSize: 20, lineHeight: 28, fontWeight: '600', color: t.onSurface }}>
              {title}
            </Text>
          </View>
          <Pressable
            accessibilityLabel="Close dialog"
            accessibilityRole="button"
            onPress={onClose}
            disabled={closeDisabled}
            hitSlop={4}
            style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', opacity: closeDisabled ? 0.5 : 1 }}
          >
            <XIcon size={20} color={t.onSurfaceVariant} />
          </Pressable>
        </View>
        {children}
      </KeyboardSheet>
    </View>
  )
}

/** The sheet surface, anchored to the bottom of the screen. It rides the
 * keyboard with a transform (no per-frame layout), the same way the app's
 * sticky composer footers do: the footer's resting padding includes the bottom
 * inset, which the keyboard covers once open, so the lift is the keyboard
 * height minus that inset minus 4, turning the 16 point resting gap into a 12
 * point gap above the keyboard. A sheet-colored skirt fills the space below
 * the lifted sheet, and the height cap keeps a tall sheet below the status bar
 * once lifted; only the scrolling content shrinks. */
export function KeyboardSheet({
  children,
  exiting,
}: {
  children: ReactNode
  exiting?: ComponentProps<typeof Animated.View>['exiting']
}) {
  const t = useTheme()
  const { top, bottom } = useSafeAreaInsets()
  const { height: windowHeight } = useWindowDimensions()
  const keyboard = useReanimatedKeyboardAnimation()
  const openHeight = useKeyboardState((k) => (k.isVisible ? k.height : 0))
  const lift = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.max(0, Math.abs(keyboard.height.value) - bottom - 4) }],
  }))
  return (
    <View pointerEvents="box-none" style={{ flex: 1, justifyContent: 'flex-end', paddingTop: top + 24 }}>
      <Animated.View
        style={[
          {
            flexShrink: 1,
            width: '100%',
            maxWidth: 560,
            maxHeight: windowHeight - top - 24 - Math.max(0, openHeight - bottom - 4),
            alignSelf: 'center',
          },
          lift,
        ]}
      >
        <Animated.View
          entering={SlideInDown.duration(250)}
          exiting={exiting}
          style={{
            flexShrink: 1,
            backgroundColor: t.surfaceRaised,
            borderTopLeftRadius: radii.xl,
            borderTopRightRadius: radii.xl,
          }}
        >
          {children}
          <View
            pointerEvents="none"
            style={{ position: 'absolute', start: 0, end: 0, top: '100%', height: windowHeight, backgroundColor: t.surfaceRaised }}
          />
        </Animated.View>
      </Animated.View>
    </View>
  )
}

/** Pinned footer under the sheet's scrolling content, padded clear of the
 * bottom inset. */
export function SheetFooter({ children, divider = true }: { children: ReactNode; divider?: boolean }) {
  const t = useTheme()
  const { bottom } = useSafeAreaInsets()
  return (
    <View
      style={{
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: bottom + 16,
        gap: 12,
        borderTopWidth: divider ? 1 : 0,
        borderTopColor: t.outlineVariant,
      }}
    >
      {children}
    </View>
  )
}

/** Spacer that ends a sheet's scrolling content clear of the bottom inset,
 * for sheets without a footer. */
export function SheetBottomInset() {
  const { bottom } = useSafeAreaInsets()
  return <View style={{ height: bottom + 8 }} />
}
