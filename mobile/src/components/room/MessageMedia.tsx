import { useEffect, useState } from 'react'
import { Image as RNImage, Pressable, StyleSheet, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { useChatImageUrl } from '../../features/cluster'
import { ImageLoadingPulse } from '../ui'
import { radii } from '../../lib/theme-tokens'
import { useTheme } from '../../lib/use-theme'
import { ZoomableImage } from '../ZoomableImage'

/** Longest chat image edge: portraits are height-capped instead of
 * full-bleed so one photo cannot push the conversation off screen. */
const MAX_CHAT_IMAGE_HEIGHT = 320

function useNaturalSize(uri: string | undefined) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  useEffect(() => {
    setSize(null)
    if (!uri) return
    let live = true
    RNImage.getSize(
      uri,
      (width, height) => {
        if (live && width > 0 && height > 0) setSize({ width, height })
      },
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [uri])
  return size
}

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

  if (isError || (!isLoading && !src)) {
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
    return <ChatMediaFrame src={null} alt={alt} ratio={4 / 3} />
  }
  return <ChatMediaFrame src={src} alt={alt} ratio={4 / 3} onLongPress={onLongPress} />
}

export function MessageGif({ src, onLongPress }: { src: string; onLongPress?: () => void }) {
  return <ChatMediaFrame src={src} alt="GIF" ratio={16 / 9} onLongPress={onLongPress} />
}

/** Chat image box sized to the image, pulsing over a tonal fill until the
 * image loads or fails, so a downloading image never shows as a blank gap. */
function ChatMediaFrame({
  src,
  alt,
  ratio,
  onLongPress,
}: {
  src: string | null
  alt: string
  ratio: number
  onLongPress?: () => void
}) {
  const t = useTheme()
  const [open, setOpen] = useState(false)
  const [settledSrc, setSettledSrc] = useState<string | null>(null)
  const natural = useNaturalSize(src ?? undefined)
  const settled = src !== null && settledSrc === src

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
              source={{ uri: src }}
              accessibilityLabel={alt}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              cachePolicy="memory-disk"
              transition={200}
              onLoad={() => setSettledSrc(src)}
              onError={() => setSettledSrc(src)}
            />
          ) : null}
        </View>
      </Pressable>
      {src ? <ZoomableImage uri={src} accessibilityLabel={alt} open={open} onClose={() => setOpen(false)} /> : null}
    </>
  )
}
