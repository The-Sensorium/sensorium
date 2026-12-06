import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Image, type ImageLoadEventData } from 'expo-image'
import { useChatImageUrl } from '../../features/cluster'
import { ImageLoadingPulse } from '../ui'
import { chatImageSizes, type NaturalSize } from '../../lib/image-size-cache'
import { radii } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'
import { ZoomableImage } from '../ZoomableImage'

/** Longest chat image edge: portraits are height-capped instead of
 * full-bleed so one photo cannot push the conversation off screen. */
const MAX_CHAT_IMAGE_HEIGHT = 320

/** Display box that hugs the image: full-bleed exact fit for
 * landscape/square (height-capped like before), height-capped and centered
 * for portraits. No forced boxes, so no letterboxing; never crops. */
function chatImageStyle(natural: { width: number; height: number } | null, fallbackRatio: number) {
  if (!natural) return { width: '100%' as const, aspectRatio: fallbackRatio }
  if (natural.width >= natural.height) {
    return {
      width: '100%' as const,
      aspectRatio: natural.width / natural.height,
      maxHeight: MAX_CHAT_IMAGE_HEIGHT,
    }
  }
  return {
    height: MAX_CHAT_IMAGE_HEIGHT,
    aspectRatio: natural.width / natural.height,
    maxWidth: '100%' as const,
    alignSelf: 'center' as const,
  }
}

export function MessageImage({
  path,
  alt,
  onLongPress,
}: {
  path: string
  alt: string
  onLongPress?: () => void
}) {
  const t = useTheme()
  const { data: src, isError, isLoading } = useChatImageUrl(path)

  // A failed background refresh keeps the previous signed URL as data; keep
  // showing it rather than collapsing the row to the unavailable box.
  if (!src && (isError || !isLoading)) {
    return (
      <View
        style={{
          height: 128,
          borderRadius: radii.md,
          backgroundColor: t.surfaceContainer,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontSize: 14, color: t.onSurfaceVariant }}>Image unavailable</Text>
      </View>
    )
  }
  if (!src) {
    // Signed URL still resolving: the same pulsing frame the image loads in.
    return <ChatMediaFrame sizeKey={path} src={null} alt={alt} ratio={4 / 3} />
  }
  return <ChatMediaFrame sizeKey={path} src={src} alt={alt} ratio={4 / 3} onLongPress={onLongPress} />
}

export function MessageGif({ src, onLongPress }: { src: string; onLongPress?: () => void }) {
  return <ChatMediaFrame sizeKey={src} src={src} alt="GIF" ratio={16 / 9} onLongPress={onLongPress} />
}

/** Chat image box sized to the image, pulsing over a tonal fill until the
 * image loads or fails, so a downloading image never shows as a blank gap. */
function ChatMediaFrame({
  sizeKey,
  src,
  alt,
  ratio,
  onLongPress,
}: {
  sizeKey: string
  src: string | null
  alt: string
  ratio: number
  onLongPress?: () => void
}) {
  const t = useTheme()
  const [open, setOpen] = useState(false)
  // Keyed by sizeKey, not the URL: a refreshed signed URL is the same image,
  // so it keeps its measured size and does not fall back to the shimmer.
  const [measured, setMeasured] = useState<{ key: string; size: NaturalSize } | null>(null)
  const [settledKey, setSettledKey] = useState<string | null>(null)
  const natural = measured?.key === sizeKey ? measured.size : chatImageSizes.get(sizeKey)
  const settled = src !== null && settledKey === sizeKey

  function onLoad(e: ImageLoadEventData) {
    const { width, height } = e.source
    if (width > 0 && height > 0) {
      const size = { width, height }
      chatImageSizes.set(sizeKey, size)
      setMeasured({ key: sizeKey, size })
    }
    setSettledKey(sizeKey)
  }

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        onLongPress={onLongPress}
        delayLongPress={350}
        disabled={!src}
        accessibilityLabel="View image full size"
      >
        <View
          style={{
            ...chatImageStyle(natural, ratio),
            borderRadius: radii.md,
            overflow: 'hidden',
            // Cleared once loaded so transparent GIFs show the bubble behind.
            backgroundColor: settled ? 'transparent' : t.surfaceHigh,
          }}
        >
          {settled ? null : <ImageLoadingPulse />}
          {src ? (
            <Image
              source={{ uri: src, cacheKey: sizeKey }}
              accessibilityLabel={alt}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              cachePolicy="memory-disk"
              transition={200}
              onLoad={onLoad}
              onError={() => setSettledKey(sizeKey)}
            />
          ) : null}
        </View>
      </Pressable>
      {src ? <ZoomableImage uri={src} accessibilityLabel={alt} open={open} onClose={() => setOpen(false)} /> : null}
    </>
  )
}
