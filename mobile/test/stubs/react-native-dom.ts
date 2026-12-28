import { createElement, useEffect, type ReactNode } from 'react'

type Props = {
  children?: ReactNode
  onPress?: () => void
  disabled?: boolean
  accessibilityLabel?: string
  value?: string
  onLayout?: (e: { nativeEvent: { layout: { width: number; height: number } } }) => void
}

/** Minimal DOM stand-ins for react-native views, for jsdom component tests. */
export const Platform = { OS: 'android' }
export const AccessibilityInfo = { announceForAccessibility: (_message: string) => {} }
export const Alert = { alert: (..._args: unknown[]) => {} }
export const Linking = { openSettings: async () => {} }
export const ActivityIndicator = () => null
export const Text = ({ children, accessibilityLabel }: Props) =>
  createElement('span', { 'aria-label': accessibilityLabel }, children)
export function View({ children, onLayout }: Props) {
  useEffect(() => {
    onLayout?.({ nativeEvent: { layout: { width: 100, height: 24 } } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return createElement('div', null, children)
}
export const Pressable = ({ children, onPress, disabled, accessibilityLabel }: Props) =>
  createElement('button', { onClick: onPress, disabled, 'aria-label': accessibilityLabel }, children)
export const TextInput = ({ value, accessibilityLabel }: Props) =>
  createElement('input', { value, readOnly: true, 'aria-label': accessibilityLabel })
