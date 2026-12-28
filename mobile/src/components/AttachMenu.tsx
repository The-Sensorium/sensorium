import type { ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { CameraIcon, ImageSquareIcon } from 'phosphor-react-native'
import type { PhotoSource } from '../lib/pick-attach-photo'
import { radii, shadowShape } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'

/** The photo choices behind the + button of the chat and comment composers. */
export function AttachMenu({ onPick }: { onPick: (source: PhotoSource) => void }) {
  const t = useTheme()
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: t.surfaceRaised,
        // The outline and shadow set the menu apart from the content behind it.
        borderWidth: 1,
        borderColor: t.outlineVariant,
        borderRadius: radii.xl,
        padding: 4,
        marginBottom: 8,
        ...shadowShape,
        shadowColor: t.shadowColor,
      }}
    >
      <MenuRow label="Gallery" onPress={() => onPick('library')}>
        <ImageSquareIcon size={24} color={t.onSurfaceVariant} />
      </MenuRow>
      <MenuRow label="Camera" onPress={() => onPick('camera')}>
        <CameraIcon size={24} color={t.onSurfaceVariant} />
      </MenuRow>
    </View>
  )
}

function MenuRow({
  label,
  onPress,
  children,
}: {
  label: string
  onPress: () => void
  children: ReactNode
}) {
  const t = useTheme()
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 12,
        paddingVertical: 12,
        minHeight: 48,
        borderRadius: radii.md,
        backgroundColor: pressed ? t.surfaceContainer : 'transparent',
      })}
    >
      {children}
      <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>{label}</Text>
    </Pressable>
  )
}
