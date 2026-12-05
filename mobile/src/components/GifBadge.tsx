import { Text, View } from 'react-native'

/** The outlined "GIF" mark used by every GIF picker toggle (chat, comments,
 * posts). Decorative: the surrounding button carries the accessibility label. */
export function GifBadge({ color }: { color: string }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ borderWidth: 1.5, borderColor: color, borderRadius: 6, paddingHorizontal: 5, paddingVertical: 3 }}
    >
      <Text style={{ fontSize: 12, fontWeight: '800', color }}>GIF</Text>
    </View>
  )
}
