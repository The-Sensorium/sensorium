import { useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Image } from 'expo-image'
import { ArrowsOutIcon } from 'phosphor-react-native'
import { usePostImageUrl } from '../features/posts'
import { radii } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { SkeletonPulse } from './ui'
import { ZoomableImage } from './ZoomableImage'

/** Every feed card frames its media at this one ratio, so cards keep a steady
 * rhythm whatever was uploaded. The image is shown whole inside it (never
 * cropped or magnified) over a blurred copy of itself. */
const FEED_MEDIA_ASPECT = 1
/** Portrait ceiling on the post page (Instagram 4:5 standard): taller images
 * are center-cropped in the preview and open full-size on tap. */
const MAX_PORTRAIT_ASPECT = 4 / 5
/** On the post page, never cover-crop a source narrower than this: magnifying
 * a small image into the crop looks softer than showing the whole frame.
 * Needs roughly 2x the ~350pt card width for retina sharpness. */
const MIN_COVER_WIDTH = 700

export function PostMedia({
  imageUrl,
  gifUrl,
  alt,
  compact,
  onReady,
}: {
  imageUrl?: string | null
  gifUrl?: string | null
  alt?: string
  compact?: boolean
  onReady?: () => void
}) {
  const t = useTheme()
  const imageQuery = usePostImageUrl(imageUrl ?? null)
  const { data: signedUrl, isFetched: imageUrlFetched, isPaused: imageUrlPaused } = imageQuery
  const src = gifUrl ?? signedUrl ?? null
  const [open, setOpen] = useState(false)
  const [source, setSource] = useState<{ src: string; width: number; height: number } | null>(null)
  const [sizingFailed, setSizingFailed] = useState<string | null>(null)
  const [settledSrc, setSettledSrc] = useState<string | null>(null)
  const settled = settledSrc === src
  function handleSettled() {
    setSettledSrc(src)
    onReady?.()
  }

  // The post page shows the natural shape, so it measures first. It measures
  // through expo-image's own loader, which caches the download the rendered
  // Image then reuses, instead of fetching the file a second time.
  useEffect(() => {
    if (compact || !src) return
    let live = true
    Image.loadAsync(src)
      .then((ref) => {
        const { width, height } = ref
        ref.release()
        if (live && width > 0 && height > 0) setSource({ src, width, height })
        else if (live) setSizingFailed(src)
      })
      .catch(() => {
        if (live) setSizingFailed(src)
      })
    return () => {
      live = false
    }
  }, [compact, src])

  // A stored image whose signed URL never arrives has no src to load, so it
  // would otherwise hold back the progressive feed forever. Release the next
  // card when the URL lookup has settled (or paused offline) without a result.
  useEffect(() => {
    if (imageUrl && !src && (imageUrlFetched || imageUrlPaused)) onReady?.()
  }, [imageUrl, src, imageUrlFetched, imageUrlPaused, onReady])

  const fallbackHeight = 300

  if (!src) {
    return imageUrl && !imageUrlFetched && !imageUrlPaused ? (
      <MediaPlaceholder compact={compact} height={fallbackHeight} />
    ) : null
  }



  if (compact) {
    return (
      <>
        <Pressable onPress={() => setOpen(true)} accessibilityLabel="View image full size">
          <View
            style={{
              marginTop: 12,
              width: '100%',
              aspectRatio: FEED_MEDIA_ASPECT,
              borderRadius: radii.xl,
              overflow: 'hidden',
              backgroundColor: t.surfaceHigh,
            }}
          >
            {settled ? null : <ImagePulse />}
            <Image
              source={{ uri: src }}
              accessible={false}
              style={[StyleSheet.absoluteFill, { opacity: 0.6 }]}
              contentFit="cover"
              blurRadius={30}
              cachePolicy="memory-disk"
              transition={200}
            />
            <Image
              source={{ uri: src }}
              accessibilityLabel={alt ?? 'Shared media'}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              cachePolicy="memory-disk"
              transition={200}
              onLoad={handleSettled}
              onError={handleSettled}
            />
          </View>
        </Pressable>
        <ZoomableImage
          uri={src}
          accessibilityLabel={alt ?? 'Shared media'}
          open={open}
          onClose={() => setOpen(false)}
        />
      </>
    )
  }

  const known = source?.src === src ? source : null
  const sourceAspect = known ? known.width / known.height : null
  const smallSource = known !== null && known.width < MIN_COVER_WIDTH
  const cropped = sourceAspect !== null && sourceAspect < MAX_PORTRAIT_ASPECT && !smallSource
  const frameAspect = cropped ? MAX_PORTRAIT_ASPECT : sourceAspect
  // Reserve space while measuring so the image mounts once at its final
  // size. Mounting it first in a fallback box lets the native decoder cache
  // a low-res bitmap that gets upscaled after the layout jumps (blur).
  if (!frameAspect && sizingFailed !== src) return <MediaPlaceholder height={fallbackHeight} />

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityLabel={cropped ? 'Long image, tap to view full size' : 'View image full size'}
      >
        <View
          style={{
            marginTop: 12,
            width: '100%',
            ...(frameAspect ? { aspectRatio: frameAspect } : { height: fallbackHeight }),
            borderRadius: radii.xl,
            overflow: 'hidden',
            backgroundColor: t.surfaceHigh,
          }}
        >
          {settled ? null : <ImagePulse />}
          <Image
            source={{ uri: src }}
            accessibilityLabel={alt ?? 'Shared media'}
            style={StyleSheet.absoluteFill}
            contentFit={cropped ? 'cover' : 'contain'}
            cachePolicy="memory-disk"
            transition={200}
            onLoad={handleSettled}
            onError={handleSettled}
          />
        </View>
        {cropped ? (
          <View
            accessible={false}
            style={{
              position: 'absolute',
              end: 12,
              bottom: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              backgroundColor: 'rgba(0,0,0,0.65)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.35)',
              borderRadius: radii.pill,
              paddingHorizontal: 10,
              paddingVertical: 6,
            }}
          >
            <ArrowsOutIcon size={12} color="#fff" weight="bold" />
            <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: '600', color: '#fff' }}>Full image</Text>
          </View>
        ) : null}
      </Pressable>
      <ZoomableImage
        uri={src}
        accessibilityLabel={alt ?? 'Shared media'}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  )
}

function MediaPlaceholder({ compact, height }: { compact?: boolean; height: number }) {
  const t = useTheme()
  return (
    <View
      style={{
        marginTop: 12,
        width: '100%',
        ...(compact ? { aspectRatio: FEED_MEDIA_ASPECT } : { height }),
        borderRadius: radii.xl,
        overflow: 'hidden',
        backgroundColor: t.surfaceHigh,
      }}
    >
      <ImagePulse />
    </View>
  )
}

/** Pulses the empty frame while the image downloads, the same way the feed
 * skeleton does, so the frame reads as loading rather than blank. */
function ImagePulse() {
  const t = useTheme()
  return (
    <SkeletonPulse label="Loading image" style={StyleSheet.absoluteFill}>
      <View style={{ flex: 1, backgroundColor: t.surfaceHighest }} />
    </SkeletonPulse>
  )
}
