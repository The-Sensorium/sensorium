import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { Image } from 'expo-image'
import { CropIcon, XIcon } from 'phosphor-react-native'
import type { AttachImage } from '../../lib/attach-image'
import { radii } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'

const PREVIEW_HEIGHT = 160
const OVERLAY = 'rgba(0,0,0,0.65)'

/**
 * The staged chat image above the composer, in its own shape. Remove sits on
 * the top corner and Crop on the bottom one, the same dark round controls the
 * post composer uses over media. While the image uploads it dims under a
 * spinner and both controls go away.
 */
export function AttachmentPreview({
  image,
  uploading,
  onRemove,
  onCrop,
}: {
  image: AttachImage
  uploading: boolean
  onRemove(): void
  onCrop?(): void
}) {
  const t = useTheme()
  const ratio = image.width > 0 && image.height > 0 ? image.width / image.height : 1
  return (
    <View
      accessibilityLabel={uploading ? 'Sending image' : 'Attached image'}
      accessibilityState={{ busy: uploading }}
      style={{
        alignSelf: 'flex-start',
        height: PREVIEW_HEIGHT,
        aspectRatio: ratio,
        maxWidth: '100%',
        borderRadius: radii.lg,
        overflow: 'hidden',
        backgroundColor: t.surfaceHigh,
        marginBottom: 8,
      }}
    >
      <Image
        source={{ uri: image.uri }}
        style={[StyleSheet.absoluteFill, { opacity: uploading ? 0.5 : 1 }]}
        contentFit="cover"
      />
      {uploading ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: OVERLAY, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="small" color="#fff" />
          </View>
        </View>
      ) : (
        <>
          <OverlayButton label="Remove image" onPress={onRemove} style={{ top: 8, end: 8 }}>
            <XIcon size={16} color="#fff" weight="bold" />
          </OverlayButton>
          {onCrop ? (
            <OverlayButton label="Crop image" onPress={onCrop} style={{ bottom: 8, end: 8 }}>
              <CropIcon size={16} color="#fff" weight="bold" />
            </OverlayButton>
          ) : null}
        </>
      )}
    </View>
  )
}

function OverlayButton({
  label,
  onPress,
  style,
  children,
}: {
  label: string
  onPress(): void
  style: { top?: number; bottom?: number; end?: number }
  children: React.ReactNode
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => ({
        position: 'absolute',
        ...style,
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: OVERLAY,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {children}
    </Pressable>
  )
}
