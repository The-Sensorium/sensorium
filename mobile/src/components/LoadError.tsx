import { Pressable, Text } from 'react-native'
import { useTheme } from '../lib/use-theme'
import { Card } from './ui'

/** Shown when a list failed to load, so a failure never reads as an empty list. */
export function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  const t = useTheme()
  return (
    <Card>
      <Text accessibilityRole="alert" style={{ fontSize: 14, lineHeight: 20, color: t.error }}>
        Couldn’t load {what}. Please try again.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Try loading ${what} again`}
        hitSlop={8}
        onPress={onRetry}
        style={{ marginTop: 4, paddingVertical: 8, minHeight: 44, alignItems: 'flex-start', justifyContent: 'center' }}
      >
        <Text style={{ fontSize: 14, fontWeight: '600', color: t.primary }}>Try again</Text>
      </Pressable>
    </Card>
  )
}
