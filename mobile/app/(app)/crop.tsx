import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View, type LayoutChangeEvent } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { Image, type ImageLoadEventData } from 'expo-image'
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated'
import { ArrowClockwiseIcon, XIcon } from 'phosphor-react-native'
import type { AttachImage } from '../../src/lib/attach-image'
import { cropRequestImage, settleCrop } from '../../src/lib/crop-session'
import {
  aspectRatio,
  croppedMime,
  CROP_ASPECTS,
  dragCorner,
  dragEdge,
  fitImage,
  moveFrame,
  presetFrame,
  toImageCrop,
  type Corner,
  type CropAspect,
  type Edge,
  type Rect,
} from '../../src/lib/crop-math'
import { toErrorMessage } from '../../src/lib/error'
import { darkColors, radii } from '../../src/lib/theme-tokens'
import { useTheme } from '../../src/lib/use-theme'

// Photo editors are dark whatever the app theme, so the photo reads true.
const CANVAS = '#000'
const ON_CANVAS = '#fff'
const ON_CANVAS_MUTED = 'rgba(255,255,255,0.7)'
const DIM = 'rgba(0,0,0,0.6)'
const GRID = 'rgba(255,255,255,0.35)'
// The dark theme's error role, made for dark surfaces like this canvas.
const ERROR_ON_CANVAS = darkColors.error
const MARGIN = 24
const TURN_MS = 260
const MIN_FRAME = 48
const HANDLE = 44
const BRACKET = 20
const BRACKET_WEIGHT = 3

type PanGesture = ReturnType<typeof Gesture.Pan>

const SAVE_FORMAT = { 'image/png': SaveFormat.PNG, 'image/webp': SaveFormat.WEBP, 'image/jpeg': SaveFormat.JPEG } as const
const EMPTY: Rect = { left: 0, top: 0, right: 0, bottom: 0 }
const CORNERS: Corner[] = ['tl', 'tr', 'bl', 'br']
const EDGES: Edge[] = ['l', 'r', 't', 'b']

/**
 * Full-screen crop editor opened by `requestCrop`. The photo sits still,
 * fitted to the screen, and the frame on top resizes from its corners (and
 * edges when free) or moves by dragging inside it. Presets snap the frame to
 * a shape and lock it there. Rotate turns only the view, a quarter at a time
 * with an animation, and the frame works on the turned photo's size. Done
 * turns and crops the photo's own pixels in one expo-image-manipulator pass
 * and hands the result back through
 * `settleCrop`; leaving any other way settles null.
 */
export default function CropScreen() {
  const t = useTheme()
  const { id = '' } = useLocalSearchParams<{ id: string }>()
  // Read once: the request leaves the session when it settles, and the
  // screen keeps rendering through its exit animation.
  const [photo, setPhoto] = useState<AttachImage | null>(() => cropRequestImage(id))
  const [area, setArea] = useState<{ width: number; height: number } | null>(null)
  const [aspect, setAspect] = useState<CropAspect>('free')
  // Clockwise quarter turns, never wrapped, so each tap animates forward.
  const [quarters, setQuarters] = useState(0)
  const [saving, setSaving] = useState(false)
  // The frame and Done wait for the decoded photo, whose orientation can
  // still correct the photo's size (see onPhotoLoad).
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const frame = useSharedValue<Rect>(EMPTY)
  const start = useSharedValue<Rect>(EMPTY)
  const bounds = useSharedValue<Rect>(EMPTY)
  const ratio = useSharedValue(0)
  // 1 while a finger is on the frame or a handle: the thirds grid shows only then.
  const active = useSharedValue(0)
  const spin = useSharedValue(0)
  const zoom = useSharedValue(1)
  // The frame fades out while the photo turns and back in at its new place.
  const chrome = useSharedValue(1)

  useEffect(
    () => () => {
      settleCrop(id, null)
    },
    [id],
  )

  const sideways = ((quarters % 4) + 4) % 4 % 2 === 1
  // The photo as it will be saved: turned sideways on odd quarter turns.
  const turned = useMemo(
    () => (photo && sideways ? { ...photo, width: photo.height, height: photo.width } : photo),
    [photo, sideways],
  )
  const fits = useMemo(() => {
    if (!area || !photo || !turned || photo.width <= 0 || photo.height <= 0) return null
    return { upright: fitImage(area, photo, MARGIN), display: fitImage(area, turned, MARGIN) }
  }, [area, photo, turned])
  const display = fits?.display ?? null

  // Both fits share the area's center, so turning the upright view about its
  // center and scaling it lands exactly on the turned fit.
  useEffect(() => {
    if (!fits) return
    const { upright, display: d } = fits
    const scale = sideways ? (d.right - d.left) / (upright.bottom - upright.top) : 1
    spin.set(withTiming(quarters * 90, { duration: TURN_MS, easing: Easing.out(Easing.cubic) }))
    zoom.set(withTiming(scale, { duration: TURN_MS, easing: Easing.out(Easing.cubic) }))
  }, [fits, quarters, sideways, spin, zoom])

  // A turn, screen size, or preset resets the frame to the preset's largest
  // centered shape.
  useEffect(() => {
    if (!display || !turned) return
    const r = aspectRatio(aspect, turned)
    bounds.set(display)
    ratio.set(r)
    frame.set(presetFrame(display, r))
  }, [display, turned, aspect, bounds, ratio, frame])

  const photoStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.get()}deg` }, { scale: zoom.get() }],
  }))
  const chromeStyle = useAnimatedStyle(() => ({ opacity: chrome.get() }))

  const gestures = useMemo(() => {
    const begin = () => {
      'worklet'
      start.set(frame.get())
    }
    const touch = () => {
      'worklet'
      active.set(1)
    }
    const release = () => {
      'worklet'
      active.set(0)
    }
    const corner = (c: Corner): PanGesture =>
      Gesture.Pan()
        .minDistance(0)
        .onBegin(touch)
        .onFinalize(release)
        .onStart(begin)
        .onUpdate((e) => {
          frame.set(dragCorner(start.get(), c, e.translationX, e.translationY, bounds.get(), ratio.get(), MIN_FRAME))
        })
    const edge = (side: Edge): PanGesture =>
      Gesture.Pan()
        .minDistance(0)
        .onBegin(touch)
        .onFinalize(release)
        .onStart(begin)
        .onUpdate((e) => {
          const d = side === 'l' || side === 'r' ? e.translationX : e.translationY
          frame.set(dragEdge(start.get(), side, d, bounds.get(), MIN_FRAME))
        })
    const move = Gesture.Pan()
      .onBegin(touch)
      .onFinalize(release)
      .onStart(begin)
      .onUpdate((e) => {
        frame.set(moveFrame(start.get(), e.translationX, e.translationY, bounds.get()))
      })
    return {
      move,
      corners: { tl: corner('tl'), tr: corner('tr'), bl: corner('bl'), br: corner('br') },
      edges: { l: edge('l'), r: edge('r'), t: edge('t'), b: edge('b') },
    }
  }, [frame, start, bounds, ratio, active])

  // Some Android pickers report a camera photo's size before its EXIF
  // rotation, while the decoded photo (and the manipulator) are upright.
  // The crop math needs the upright size, so take the orientation from the
  // decoded photo. Only the orientation: the decoded size may be downsampled.
  function onPhotoLoad(e: ImageLoadEventData) {
    setLoaded(true)
    const { width, height } = e.source
    if (!photo || !width || !height || width === height) return
    if (width > height === photo.width > photo.height) return
    setPhoto({ ...photo, width: photo.height, height: photo.width })
  }

  function onAreaLayout(e: LayoutChangeEvent) {
    const { width, height } = e.nativeEvent.layout
    setArea((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }))
  }

  // Hides the frame at once, before it moves to its new place, and fades it
  // back in once the photo has settled.
  function hideFrameWhileTurning() {
    chrome.set(withSequence(withTiming(0, { duration: 0 }), withDelay(TURN_MS, withTiming(1, { duration: 160 }))))
  }

  // Turning only moves the view; the pixels turn once, on Done.
  function rotate() {
    if (saving) return
    setError(null)
    hideFrameWhileTurning()
    setQuarters((q) => q + 1)
  }

  function reset() {
    if (saving) return
    setError(null)
    hideFrameWhileTurning()
    setAspect('free')
    // Back to the nearest full turn, so the photo takes the short way home.
    setQuarters((q) => Math.round(q / 4) * 4)
    if (display && !sideways) frame.set(presetFrame(display, 0))
  }

  async function done() {
    if (!photo || !turned || !display || saving) return
    setSaving(true)
    setError(null)
    try {
      const turns = ((quarters % 4) + 4) % 4
      const crop = toImageCrop(frame.get(), display, turned)
      // Untouched: hand back the original file instead of re-encoding it.
      if (turns === 0 && crop.originX === 0 && crop.originY === 0 && crop.width === photo.width && crop.height === photo.height) {
        if (settleCrop(id, photo)) router.back()
        return
      }
      const mime = croppedMime(photo.mime)
      const context = ImageManipulator.manipulate(photo.uri)
      let rendered: ImageRef | null = null
      try {
        if (turns !== 0) context.rotate(turns * 90)
        context.crop(crop)
        rendered = await context.renderAsync()
        const out = await rendered.saveAsync({ compress: 0.9, format: SAVE_FORMAT[mime] })
        // Already settled means the screen left during the save (hardware back).
        if (settleCrop(id, { uri: out.uri, mime, width: out.width, height: out.height })) router.back()
      } finally {
        rendered?.release()
        context.release()
      }
    } catch (e) {
      setSaving(false)
      setError(toErrorMessage(e, 'Could not crop that photo. Try again.'))
    }
  }

  const ready = loaded && photo !== null && display !== null

  return (
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: CANVAS }}>
      <StatusBar style="light" />
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingStart: 4, paddingEnd: 16, paddingVertical: 4, gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel crop"
          onPress={() => router.back()}
          disabled={saving}
          hitSlop={8}
          style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
        >
          <XIcon size={22} color={ON_CANVAS} />
        </Pressable>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: 16, lineHeight: 22, fontWeight: '600', color: ON_CANVAS }}>
          Crop photo
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Rotate"
          onPress={rotate}
          disabled={!ready || saving}
          hitSlop={4}
          style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
        >
          <ArrowClockwiseIcon size={22} color={ON_CANVAS} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reset crop"
          onPress={reset}
          disabled={!ready || saving}
          style={{ minHeight: 48, paddingHorizontal: 8, justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 14, fontWeight: '600', color: ON_CANVAS }}>Reset</Text>
        </Pressable>
      </View>

      <View style={{ flex: 1, overflow: 'hidden' }} onLayout={onAreaLayout}>
        {photo && fits && area ? (
          <>
            <Animated.View
              style={[
                {
                  position: 'absolute',
                  left: fits.upright.left,
                  top: fits.upright.top,
                  width: fits.upright.right - fits.upright.left,
                  height: fits.upright.bottom - fits.upright.top,
                },
                photoStyle,
              ]}
            >
              <Image
                source={{ uri: photo.uri }}
                accessibilityLabel="Photo to crop"
                contentFit="fill"
                onLoad={onPhotoLoad}
                onError={() => setError('Could not load this photo. Go back and try again.')}
                style={{ flex: 1 }}
              />
            </Animated.View>
            {loaded ? (
              <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, chromeStyle]}>
                <Shade frame={frame} area={area} />
                <FrameBox frame={frame} active={active} gesture={gestures.move} />
                {aspect === 'free' ? EDGES.map((e) => <EdgeHandle key={e} frame={frame} edge={e} gesture={gestures.edges[e]} />) : null}
                {CORNERS.map((c) => (
                  <CornerHandle key={c} frame={frame} corner={c} gesture={gestures.corners[c]} />
                ))}
              </Animated.View>
            ) : null}
          </>
        ) : null}
        {photo === null ? (
          // The request is gone, e.g. Android restored this screen after
          // the app was closed in the background.
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
            <Text style={{ fontSize: 14, lineHeight: 20, color: ON_CANVAS_MUTED, textAlign: 'center' }}>
              This photo is no longer open. Go back and pick it again.
            </Text>
          </View>
        ) : null}
      </View>

      {error ? (
        <Text accessibilityRole="alert" style={{ paddingHorizontal: 16, paddingTop: 8, fontSize: 14, lineHeight: 20, color: ERROR_ON_CANVAS }}>
          {error}
        </Text>
      ) : null}

      {/* Shapes on one scrolling line so it never wraps on a narrow phone,
          then Done in thumb reach. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 12 }}
      >
        {CROP_ASPECTS.map((a) => {
          const selected = a.id === aspect
          return (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              accessibilityLabel={`${a.label} aspect`}
              accessibilityState={{ selected, disabled: saving }}
              onPress={() => setAspect(a.id)}
              disabled={saving}
              style={{
                minHeight: 36,
                paddingHorizontal: 14,
                borderRadius: radii.pill,
                justifyContent: 'center',
                backgroundColor: selected ? ON_CANVAS : 'transparent',
              }}
            >
              <Text style={{ fontSize: 14, fontWeight: '600', color: selected ? CANVAS : ON_CANVAS_MUTED }}>{a.label}</Text>
            </Pressable>
          )
        })}
      </ScrollView>
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Done"
          accessibilityState={{ disabled: !ready || saving, busy: saving }}
          onPress={() => void done()}
          disabled={!ready || saving}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            minHeight: 48,
            borderRadius: radii.pill,
            backgroundColor: t.primary,
            opacity: !ready || saving ? 0.6 : 1,
          }}
        >
          {saving ? <ActivityIndicator size="small" color={t.onPrimary} /> : null}
          <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onPrimary }}>Done</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  )
}

/** Dims the area outside the frame with four bands. */
function Shade({ frame, area }: { frame: SharedValue<Rect>; area: { width: number; height: number } }) {
  const top = useAnimatedStyle(() => ({ height: frame.value.top }))
  const bottom = useAnimatedStyle(() => ({ top: frame.value.bottom }))
  const left = useAnimatedStyle(() => ({ top: frame.value.top, height: frame.value.bottom - frame.value.top, width: frame.value.left }))
  const right = useAnimatedStyle(() => ({
    top: frame.value.top,
    height: frame.value.bottom - frame.value.top,
    left: frame.value.right,
  }))
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width: area.width, height: area.height }}>
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: DIM }, top]} />
      <Animated.View style={[{ position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: DIM }, bottom]} />
      <Animated.View style={[{ position: 'absolute', left: 0, backgroundColor: DIM }, left]} />
      <Animated.View style={[{ position: 'absolute', right: 0, backgroundColor: DIM }, right]} />
    </View>
  )
}

/** The frame itself: border and thirds, and the area that drags to move it. */
function FrameBox({ frame, active, gesture }: { frame: SharedValue<Rect>; active: SharedValue<number>; gesture: PanGesture }) {
  const grid = useAnimatedStyle(() => ({ opacity: withTiming(active.get(), { duration: 150 }) }))
  const box = useAnimatedStyle(() => ({
    left: frame.value.left,
    top: frame.value.top,
    width: frame.value.right - frame.value.left,
    height: frame.value.bottom - frame.value.top,
  }))
  return (
    <GestureDetector gesture={gesture}>
    <Animated.View
      accessibilityLabel="Crop frame. Drag to move it."
      style={[{ position: 'absolute', borderWidth: 1, borderColor: ON_CANVAS }, box]}
    >
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, grid]}>
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <View style={{ flex: 1, borderRightWidth: 1, borderColor: GRID }} />
        <View style={{ flex: 1, borderRightWidth: 1, borderColor: GRID }} />
        <View style={{ flex: 1 }} />
      </View>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
        <View style={{ flex: 1, borderBottomWidth: 1, borderColor: GRID }} />
        <View style={{ flex: 1, borderBottomWidth: 1, borderColor: GRID }} />
        <View style={{ flex: 1 }} />
      </View>
      </Animated.View>
    </Animated.View>
    </GestureDetector>
  )
}

/** A touch target centered on a corner, drawn as an L bracket hugging it. */
function CornerHandle({ frame, corner, gesture }: { frame: SharedValue<Rect>; corner: Corner; gesture: PanGesture }) {
  const right = corner === 'tr' || corner === 'br'
  const bottom = corner === 'bl' || corner === 'br'
  const pos = useAnimatedStyle(() => ({
    left: (right ? frame.value.right : frame.value.left) - HANDLE / 2,
    top: (bottom ? frame.value.bottom : frame.value.top) - HANDLE / 2,
  }))
  // The corner point is the handle's center; each bar starts there and runs
  // inward along its side of the frame.
  const corner0 = HANDLE / 2 - BRACKET_WEIGHT / 2
  const x = right ? HANDLE / 2 - BRACKET + BRACKET_WEIGHT / 2 : corner0
  const y = bottom ? HANDLE / 2 - BRACKET + BRACKET_WEIGHT / 2 : corner0
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessibilityLabel={`Resize from the ${bottom ? 'bottom' : 'top'} ${right ? 'right' : 'left'} corner`}
        style={[{ position: 'absolute', width: HANDLE, height: HANDLE }, pos]}
      >
        <View pointerEvents="none" style={{ position: 'absolute', left: x, top: corner0, width: BRACKET, height: BRACKET_WEIGHT, backgroundColor: ON_CANVAS }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: corner0, top: y, width: BRACKET_WEIGHT, height: BRACKET, backgroundColor: ON_CANVAS }} />
      </Animated.View>
    </GestureDetector>
  )
}

/** A touch strip along one edge, between the corner targets, with a short grip at its middle. */
function EdgeHandle({ frame, edge, gesture }: { frame: SharedValue<Rect>; edge: Edge; gesture: PanGesture }) {
  const vertical = edge === 'l' || edge === 'r'
  const strip = useAnimatedStyle(() => {
    const f = frame.value
    if (vertical) {
      return {
        left: (edge === 'l' ? f.left : f.right) - HANDLE / 2,
        top: f.top + HANDLE / 2,
        width: HANDLE,
        height: Math.max(f.bottom - f.top - HANDLE, 0),
      }
    }
    return {
      left: f.left + HANDLE / 2,
      top: (edge === 't' ? f.top : f.bottom) - HANDLE / 2,
      width: Math.max(f.right - f.left - HANDLE, 0),
      height: HANDLE,
    }
  })
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessibilityLabel={`Resize from the ${{ l: 'left', r: 'right', t: 'top', b: 'bottom' }[edge]} edge`}
        style={[{ position: 'absolute', alignItems: 'center', justifyContent: 'center' }, strip]}
      >
        <View
          pointerEvents="none"
          style={{ width: vertical ? BRACKET_WEIGHT : BRACKET, height: vertical ? BRACKET : BRACKET_WEIGHT, backgroundColor: ON_CANVAS }}
        />
      </Animated.View>
    </GestureDetector>
  )
}
