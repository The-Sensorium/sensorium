import { Pressable, StyleSheet, Text, useColorScheme, View } from 'react-native'
import { colors, darkColors, radii, spacing } from '../lib/theme-tokens'

/**
 * Fallback shown by the router and global error boundaries. It deliberately
 * avoids app providers and theme context so it still renders if they failed.
 */
export function AppErrorScreen({ retry }: { retry: () => void | Promise<void> }) {
  const palette = useColorScheme() === 'dark' ? darkColors : colors

  return (
    <View
      testID="app-error-screen"
      style={[styles.screen, { backgroundColor: palette.background }]}
    >
      <Text accessibilityRole="header" style={[styles.title, { color: palette.onSurface }]}>
        Something went wrong
      </Text>
      <Text style={[styles.body, { color: palette.onSurfaceVariant }]}>
        Sensorium hit an unexpected error. Try again, and if it keeps happening, restart the app.
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Try again"
        onPress={() => void retry()}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: pressed ? palette.primaryContainer : palette.primary },
        ]}
      >
        <Text style={[styles.buttonText, { color: palette.onPrimary }]}>Try again</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.containerMargin,
    gap: spacing.gutter,
  },
  title: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    textAlign: 'center',
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 340,
  },
  button: {
    marginTop: spacing.unit,
    minHeight: 48,
    justifyContent: 'center',
    borderRadius: radii.pill,
    paddingHorizontal: spacing.containerMargin,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },
})
