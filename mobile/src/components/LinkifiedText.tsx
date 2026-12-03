import { Text, Linking, type TextProps } from 'react-native'
import { parseLinks } from '../lib/links'
import { useTheme } from '../lib/use-theme'

/** Renders plain text with external http(s)/www URLs as tappable links. */
export function LinkifiedText({
  text,
  fontSize = 14,
  lineHeight = 20,
  color,
  linkColor,
  numberOfLines,
  italic = false,
  onTextLayout,
  hiddenFromAccessibility = false,
}: {
  text: string
  fontSize?: number
  lineHeight?: number
  color?: string
  linkColor?: string
  numberOfLines?: number
  italic?: boolean
  onTextLayout?: TextProps['onTextLayout']
  /** For off-screen measuring copies that must not be read or focused. */
  hiddenFromAccessibility?: boolean
}) {
  const t = useTheme()
  const bodyColor = color ?? t.onSurface
  const parts = parseLinks(text)
  return (
    <Text
      style={{ fontSize, lineHeight, color: bodyColor, fontStyle: italic ? 'italic' : 'normal' }}
      numberOfLines={numberOfLines}
      onTextLayout={onTextLayout}
      accessible={hiddenFromAccessibility ? false : undefined}
      aria-hidden={hiddenFromAccessibility || undefined}
    >
      {parts.map((part, i) =>
        part.type === 'text' ? (
          <Text key={i}>{part.value}</Text>
        ) : (
          <Text
            key={i}
            accessibilityRole="link"
            onPress={() => void Linking.openURL(part.href)}
            style={{ color: linkColor ?? t.primary, textDecorationLine: 'underline', fontWeight: '600' }}
          >
            {part.value}
          </Text>
        ),
      )}
    </Text>
  )
}
