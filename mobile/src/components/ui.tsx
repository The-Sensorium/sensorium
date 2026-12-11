import { useEffect, useId, useState, type ComponentRef, type ReactNode, type Ref, type RefObject } from 'react'
import {
  ActivityIndicator,
  type DimensionValue,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native'
import { EyeIcon, EyeSlashIcon, type Icon as PhosphorIcon } from 'phosphor-react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { KeyboardAwareScrollView, KeyboardChatScrollView, KeyboardStickyView, type KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import { Link, router, type Href } from 'expo-router'
import { radii, shadowShape, spacing } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { useResolvedScheme } from '../lib/theme-choice'
import { useClusterOnAccent, useProvidedAppearanceId } from '../lib/cluster-theme'
import { lightHaptic } from '../lib/haptics'
import { BrandMark } from './BrandMark'
import { BrandWordmark } from './BrandWordmark'
import { GoogleMark } from './GoogleMark'

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children?: ReactNode
}) {
  const t = useTheme()
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.background }}>
      <KeyboardAwareScrollView
        bottomOffset={16}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          padding: spacing.containerMargin,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ alignItems: 'center' }}>
          <BrandMark size={96} />
        </View>
          <BrandWordmark size={18} />
          <View
            style={{
              marginTop: spacing.gutter,
              backgroundColor: t.surfaceRaised,
              borderRadius: radii.xl,
              padding: spacing.containerMargin,
              ...shadowShape,
              shadowColor: t.shadowColor,
            }}
          >
            <Text style={{ fontSize: 22, lineHeight: 28, fontWeight: '600', color: t.onSurface }}>{title}</Text>
            {subtitle ? (
              <Text
                style={{
                  marginTop: 6,
                  fontSize: 14,
                  lineHeight: 20,
                  color: t.onSurfaceVariant,
                }}
              >
                {subtitle}
              </Text>
            ) : null}
            <View style={{ marginTop: spacing.gutter }}>{children}</View>
          </View>
        </KeyboardAwareScrollView>
    </SafeAreaView>
  )
}

export function Field({
  label,
  required,
  style,
  error,
  ...props
}: {
  label: string
  required?: boolean
  error?: string | null
  ref?: Ref<ComponentRef<typeof TextInput>>
} & TextInputProps) {
  const t = useTheme()
  const [focused, setFocused] = useState(false)
  const a11yLabel = props.accessibilityLabel ?? (required ? `${label}, required` : label)
  return (
    <View style={{ marginBottom: spacing.gutter }}>
      {label ? (
        <Text
          style={{ fontSize: 14, lineHeight: 20, fontWeight: '500', color: t.onSurfaceVariant, marginBottom: 6 }}
        >
          {label}
          {required ? <Text style={{ color: t.error }}> *</Text> : null}
        </Text>
      ) : null}
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        placeholderTextColor={t.onSurfaceVariant}
        accessibilityLabel={a11yLabel}
        style={[
          {
            backgroundColor: t.surfaceContainer,
            borderWidth: 1,
            // Soft border at rest; the focused field switches to the accent
            // so the active entry stays obvious.
            borderColor: error ? t.error : focused ? t.primary : t.outlineVariant,
            borderRadius: radii.md,
            paddingHorizontal: 16,
            paddingVertical: 12,
            fontSize: 16,
            // No lineHeight on single-line inputs: iOS anchors typed text to
            // the bottom of an explicit line box, clipping descenders while
            // editing (react-native #28012). Multiline inputs keep the token
            // line height for readable paragraphs.
            lineHeight: props.multiline ? 24 : undefined,
            minHeight: 48,
            color: t.onSurface,
          },
          style,
        ]}
        {...props}
        onFocus={(e) => {
          setFocused(true)
          props.onFocus?.(e)
        }}
        onBlur={(e) => {
          setFocused(false)
          props.onBlur?.(e)
        }}
      />
      {error ? (
        <Text accessibilityRole="alert" style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: t.error }}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}

export function PasswordField({
  label,
  error,
  ...props
}: Omit<{ label: string; error?: string | null } & TextInputProps, 'secureTextEntry'>) {
  const t = useTheme()
  const [visible, setVisible] = useState(false)
  const [focused, setFocused] = useState(false)
  const Icon = visible ? EyeSlashIcon : EyeIcon
  return (
    <View style={{ marginBottom: spacing.gutter }}>
      <Text
        style={{ fontSize: 14, lineHeight: 20, fontWeight: '500', color: t.onSurfaceVariant, marginBottom: 6 }}
      >
        {label}
      </Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: t.surfaceContainer,
          borderWidth: 1,
          borderColor: error ? t.error : focused ? t.primary : t.outlineVariant,
          borderRadius: radii.md,
        }}
      >
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          placeholderTextColor={t.onSurfaceVariant}
          secureTextEntry={!visible}
          accessibilityLabel={props.accessibilityLabel ?? label}
          textContentType={props.textContentType ?? 'password'}
          style={{
            flex: 1,
            paddingHorizontal: 16,
            paddingVertical: 12,
            fontSize: 16,
            // Same iOS clipping caveat as Field: no lineHeight on a
            // single-line input.
            minHeight: 48,
            color: t.onSurface,
          }}
          {...props}
          onFocus={(e) => {
            setFocused(true)
            props.onFocus?.(e)
          }}
          onBlur={(e) => {
            setFocused(false)
            props.onBlur?.(e)
          }}
        />
        <Pressable
          accessibilityLabel={visible ? 'Hide password' : 'Show password'}
          accessibilityRole="button"
          onPress={() => setVisible((v) => !v)}
          hitSlop={12}
          style={{
            width: 48,
            height: 48,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon size={20} color={t.onSurfaceVariant} />
        </Pressable>
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={{ marginTop: 4, fontSize: 12, lineHeight: 16, color: t.error }}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}

export function PrimaryButton({
  title,
  loadingTitle,
  onPress,
  loading,
  disabled,
  quietDisabled,
  icon,
  tone = 'primary',
}: {
  title: string
  loadingTitle?: string
  onPress: () => void
  loading?: boolean
  disabled?: boolean
  quietDisabled?: boolean
  icon?: ReactNode
  tone?: 'primary' | 'error'
}) {
  const t = useTheme()
  const clusterOnAccent = useClusterOnAccent()
  const inactive = disabled || loading
  const backgroundColor = tone === 'error' ? t.error : t.primary
  const color = tone === 'error' ? t.onError : (clusterOnAccent ?? t.onPrimary)
  return (
    <Pressable
      onPress={() => {
        lightHaptic()
        onPress()
      }}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive ?? false, busy: loading ?? false }}
      style={{
        backgroundColor,
        borderRadius: radii.pill,
        paddingHorizontal: 20,
        paddingVertical: 12,
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        // Working is not the same as unavailable: only a disabled button fades.
        opacity: inactive && !loading ? (quietDisabled ? 0.35 : 0.6) : 1,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        {loading ? <ActivityIndicator size="small" color={color} /> : icon}
        <Text style={{ color, fontSize: 16, lineHeight: 24, fontWeight: '600' }}>
          {loading ? (loadingTitle ?? 'Please wait…') : title}
        </Text>
      </View>
    </Pressable>
  )
}

export function SecondaryButton({
  title,
  onPress,
  disabled,
}: {
  title: string
  onPress: () => void
  disabled?: boolean
}) {
  const t = useTheme()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled ?? false }}
      style={{
        flex: 1,
        borderWidth: 1,
        borderColor: t.onSurfaceVariant,
        borderRadius: radii.pill,
        paddingHorizontal: 20,
        paddingVertical: 12,
        minHeight: 48,
        alignItems: 'center',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>{title}</Text>
    </Pressable>
  )
}

export function GoogleButton({
  title = 'Continue with Google',
  onPress,
  loading,
  disabled,
}: {
  title?: string
  onPress: () => void
  loading?: boolean
  disabled?: boolean
}) {
  const t = useTheme()
  const inactive = disabled || loading
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive ?? false, busy: loading ?? false }}
      style={{
        flexDirection: 'row',
        gap: 8,
        borderWidth: 1,
        borderColor: t.outlineVariant,
        borderRadius: radii.pill,
        paddingHorizontal: 20,
        paddingVertical: 12,
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: inactive ? 0.6 : 1,
      }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={t.primary} />
      ) : (
        <GoogleMark size={20} />
      )}
      <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onSurface }}>{title}</Text>
    </Pressable>
  )
}

export function OrDivider() {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 24 }}>
      <View style={{ flex: 1, height: 1, backgroundColor: t.outlineVariant }} />
      <Text style={{ marginHorizontal: 8, fontSize: 12, color: t.onSurfaceVariant }}>OR</Text>
      <View style={{ flex: 1, height: 1, backgroundColor: t.outlineVariant }} />
    </View>
  )
}

export function AuthLink({ href, children }: { href: Href; children: ReactNode }) {
  const t = useTheme()
  return (
    <Link
      href={href}
      style={{ color: t.primary, fontWeight: '600', fontSize: 14, lineHeight: 20, paddingVertical: 12, minHeight: 44 }}
    >
      {children}
    </Link>
  )
}

export function ErrorText({ message }: { message: string | null }) {
  const t = useTheme()
  if (!message) return null
  return (
    <Text
      accessibilityRole="alert"
      style={{ fontSize: 14, lineHeight: 20, color: t.error, marginBottom: spacing.gutter }}
    >
      {message}
    </Text>
  )
}

export function Screen({
  children,
  avoiding,
  footer,
  stickyFooterHeight,
  onStickyFooterLayout,
  onRefresh,
  refreshing,
  scrollRef,
}: {
  children: ReactNode
  avoiding?: boolean
  footer?: ReactNode
  stickyFooterHeight?: SharedValue<number>
  onStickyFooterLayout?(height: number): void
  onRefresh?: () => void
  refreshing?: boolean
  scrollRef?: RefObject<KeyboardAwareScrollViewRef | null>
}) {
  const t = useTheme()
  // Edge-to-edge production builds report a non-zero bottom inset (gesture
  // bar) while Expo Go's host activity reports zero, which is why a footer
  // padded by the parent SafeAreaView floats exactly inset-height too high
  // above the keyboard in prod only. Keep the bottom inset out of the parent
  // and own it inside the sticky footer instead.
  const { bottom } = useSafeAreaInsets()
  // Form screens with a pinned footer: the bar rides on top of the keyboard,
  // so the aware scroll view keeps the focused field clear of it as well.
  const [formFooterHeight, setFormFooterHeight] = useState(0)
  const refresh = onRefresh ? (
    <RefreshControl
      refreshing={refreshing ?? false}
      onRefresh={onRefresh}
      tintColor={t.primary}
      colors={[t.primary]}
      progressBackgroundColor={t.surfaceContainer}
    />
  ) : undefined
  // Instagram-style sticky footer: pinned above the keyboard with a native
  // frame-synced translate (no layout resize), so the composer and its action
  // row are never covered and never push the list around. The footer height is
  // measured into stickyFooterHeight so the chat scroll view can extend its
  // scroll range past the bar - list content never rests underneath it.
  const stickyFooter = footer ? (
    <KeyboardStickyView
      onLayout={(e) => {
        const height = e.nativeEvent.layout.height
        onStickyFooterLayout?.(height)
        if (!stickyFooterHeight) setFormFooterHeight(height)
      }}
      // Closed: bottom padding holds the bar above the gesture bar. Open:
      // the +bottom translate drops the padded bar's bottom edge behind the
      // keyboard so its content lands flush on the keyboard with no strip
      // of thread visible underneath.
      offset={{ closed: 0, opened: bottom }}
      style={{
        backgroundColor: t.background,
        paddingHorizontal: spacing.containerMargin,
        paddingTop: 8,
        paddingBottom: 8 + bottom,
      }}
    >
      {footer}
    </KeyboardStickyView>
  ) : null
  if (avoiding) {
    // Screens with a sticky footer use the chat pattern: the scroll range
    // extends via contentInset (no layout thrash) and content lifts only when
    // the end is visible (ChatGPT behavior); a mid-list reply target the user
    // is looking at is never shoved away, and bottom content always lifts
    // clear of the floating bar. Nothing is ever rendered beneath the bar.
    // Other screens keep the aware scroll view.
    const scrollBody = stickyFooterHeight ? (
      <KeyboardChatScrollView
        ref={scrollRef}
        extraContentPadding={stickyFooterHeight}
        keyboardLiftBehavior="whenAtEnd"
        contentContainerStyle={{ padding: spacing.containerMargin, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={refresh}
      >
        {children}
      </KeyboardChatScrollView>
    ) : (
      <KeyboardAwareScrollView
        ref={scrollRef}
        bottomOffset={16 + formFooterHeight}
        contentContainerStyle={{ padding: spacing.containerMargin, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={refresh}
      >
        {children}
      </KeyboardAwareScrollView>
    )
    return (
      <SafeAreaView edges={stickyFooter ? ['top', 'left', 'right'] : undefined} style={{ flex: 1, backgroundColor: t.background }}>
        {scrollBody}
        {stickyFooter}
      </SafeAreaView>
    )
  }
  const body = (
    <ScrollView
      contentContainerStyle={{ padding: spacing.containerMargin, paddingBottom: 24 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={refresh}
    >
      {children}
    </ScrollView>
  )
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: t.background }}>
      {body}
      {footer ? <View>{footer}</View> : null}
    </SafeAreaView>
  )
}

/** Content cards and panels share one raised role (white in light, near-black
 * in dark). A cluster appearance tints that role, so those cards keep a
 * hairline border to stay defined against the tinted page. `plain` is the
 * dashed tonal card for empty and low-emphasis states. */
export function Card({ children, plain }: { children: ReactNode; plain?: boolean }) {
  const t = useTheme()
  const themed = useProvidedAppearanceId() !== 'default'
  return (
    <View
      style={
        plain
          ? {
              backgroundColor: t.surfaceContainer,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: t.outlineVariant,
              borderRadius: radii.xl,
              padding: 16,
              marginBottom: 16,
            }
          : {
              backgroundColor: t.surfaceRaised,
              borderWidth: themed ? 1 : 0,
              borderColor: t.outlineVariant,
              borderRadius: radii.xl,
              padding: 16,
              marginBottom: 16,
              ...shadowShape,
              shadowColor: t.shadowColor,
            }
      }
    >
      {children}
    </View>
  )
}

/**
 * The shared "nothing here yet" card: an icon, an optional title, one line on
 * what will appear, and an optional button to the next step.
 */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: PhosphorIcon
  title?: string
  body: string
  action?: { title: string; href: Href }
}) {
  const t = useTheme()
  return (
    <Card plain>
      <View style={{ alignItems: 'center', padding: 16 }}>
        <Icon size={28} color={t.onSurfaceVariant} />
        {title ? (
          <Text
            accessibilityRole="header"
            style={{ marginTop: 12, fontSize: 16, lineHeight: 24, fontWeight: '600', textAlign: 'center', color: t.onSurface }}
          >
            {title}
          </Text>
        ) : null}
        <Text
          style={{ marginTop: title ? 4 : 12, fontSize: 14, lineHeight: 20, textAlign: 'center', color: t.onSurfaceVariant }}
        >
          {body}
        </Text>
        {action ? (
          <View style={{ marginTop: 16, alignSelf: 'stretch' }}>
            <PrimaryButton title={action.title} onPress={() => router.navigate(action.href)} />
          </View>
        ) : null}
      </View>
    </Card>
  )
}

export function LoadingView({ label }: { label?: string }) {
  const t = useTheme()
  const text = label ?? 'Loading…'
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={text}
      accessibilityLiveRegion="polite"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
    >
      <ActivityIndicator size="small" color={t.primary} />
      <Text style={{ fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant }}>{text}</Text>
    </View>
  )
}

/** Gentle opacity pulse for loading placeholders. Holds still when the OS
 * asks for reduced motion. One wrapper per skeleton keeps all its shapes in
 * step and announces it once. */
export function SkeletonPulse({ label, children, style }: { label: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduceMotion = useReducedMotion()
  const opacity = useSharedValue(1)
  useEffect(() => {
    if (reduceMotion) return
    opacity.set(withRepeat(withTiming(0.5, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true))
    return () => cancelAnimation(opacity)
  }, [reduceMotion, opacity])
  const pulse = useAnimatedStyle(() => ({ opacity: opacity.get() }))
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite" style={style}>
      {/* Composited offscreen so the fade applies to the skeleton as a whole:
          per-child opacity lets Android elevation shadows show through cards. */}
      <Animated.View needsOffscreenAlphaCompositing renderToHardwareTextureAndroid style={[pulse, style ? { flex: 1 } : null]}>
        {children}
      </Animated.View>
    </View>
  )
}

const SHIMMER_BAND = 0.6

/** Fills a media frame (position it absolutely over the frame) with a soft
 * band sweeping across, so the frame reads as loading rather than blank. The
 * band is always a highlight: white on light themes (a dark band reads as a
 * smear on the warm surface), a faint onSurface glow on dark. Holds still
 * when the OS asks for reduced motion. Unmount it once the image fires onLoad
 * or onError. */
export function ImageLoadingPulse() {
  const t = useTheme()
  const scheme = useResolvedScheme()
  const highlight = scheme === 'dark' ? { color: t.onSurface, peak: 0.1 } : { color: t.surfaceRaised, peak: 0.7 }
  const reduceMotion = useReducedMotion()
  const gradientId = useId()
  const [width, setWidth] = useState(0)
  const progress = useSharedValue(0)
  useEffect(() => {
    if (reduceMotion || width === 0) return
    progress.set(0)
    progress.set(withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }), -1, false))
    return () => cancelAnimation(progress)
  }, [reduceMotion, width, progress])
  const band = width * SHIMMER_BAND
  const sweep = useAnimatedStyle(() => ({
    transform: [{ translateX: -band + progress.get() * (width + band) }],
  }))
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading image"
      accessibilityLiveRegion="polite"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: t.surfaceHighest }}
    >
      {reduceMotion || width === 0 ? null : (
        <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, left: 0, width: band }, sweep]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={highlight.color} stopOpacity={0} />
                <Stop offset="0.5" stopColor={highlight.color} stopOpacity={highlight.peak} />
                <Stop offset="1" stopColor={highlight.color} stopOpacity={0} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={`url(#${gradientId})`} />
          </Svg>
        </Animated.View>
      )}
    </View>
  )
}

function SkeletonBar({ width, height }: { width: DimensionValue; height: number }) {
  const t = useTheme()
  return <View style={{ width, height, borderRadius: height / 2, backgroundColor: t.surfaceHighest }} />
}

/** Shaped like PostCard (surface, radius, padding, header, body lines and
 * action row) so the real card replaces it without a jump. */
function PostCardSkeleton({ shortLast }: { shortLast?: boolean }) {
  const t = useTheme()
  return (
    <View
      style={{ backgroundColor: t.surfaceRaised, borderRadius: radii.xl, marginBottom: 12, padding: 16, ...shadowShape, shadowColor: t.shadowColor }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 36 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.surfaceHighest }} />
        <View style={{ flex: 1, gap: 6 }}>
          <SkeletonBar width="55%" height={14} />
          <SkeletonBar width="30%" height={12} />
        </View>
      </View>
      <View style={{ marginTop: 16, gap: 10 }}>
        <SkeletonBar width="95%" height={14} />
        <SkeletonBar width="85%" height={14} />
        <SkeletonBar width={shortLast ? '40%' : '60%'} height={14} />
      </View>
      <View style={{ marginTop: 8, marginBottom: -8, flexDirection: 'row', gap: 8 }}>
        {[0, 1].map((half) => (
          <View key={half} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
            <SkeletonBar width={88} height={14} />
          </View>
        ))}
      </View>
    </View>
  )
}

/** Shaped like CommentItem: 32px avatar beside a name line and body lines. */
function CommentSkeleton({ lines }: { lines: number }) {
  const t = useTheme()
  return (
    <View style={{ flexDirection: 'row', gap: 12 }}>
      <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: t.surfaceHighest }} />
      <View style={{ flex: 1, gap: 8, paddingTop: 2 }}>
        <SkeletonBar width="40%" height={12} />
        {Array.from({ length: lines }, (_, i) => (
          <SkeletonBar key={i} width={i === lines - 1 ? '55%' : '90%'} height={14} />
        ))}
      </View>
    </View>
  )
}

/** Feed placeholder: compact post cards. */
export function FeedSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <SkeletonPulse label="Loading posts">
      {Array.from({ length: rows }, (_, i) => (
        <PostCardSkeleton key={i} shortLast={i % 2 === 1} />
      ))}
    </SkeletonPulse>
  )
}

/** Post detail placeholder: the post card, then the comments heading and a
 * few comments, matching CommentThread's spacing. */
export function PostDetailSkeleton() {
  return (
    <SkeletonPulse label="Loading post">
      <PostCardSkeleton />
      <View style={{ marginTop: 16 }}>
        <SkeletonBar width={110} height={14} />
        <View style={{ marginTop: 16, gap: 16 }}>
          <CommentSkeleton lines={2} />
          <CommentSkeleton lines={1} />
          <CommentSkeleton lines={2} />
        </View>
      </View>
    </SkeletonPulse>
  )
}

export function ProgressBar({ value, max }: { value: number; max: number }) {
  const t = useTheme()
  const pct = Math.min(100, Math.round((value / max) * 100))
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 14, color: t.onSurfaceVariant }}>
          {value} of {max}
        </Text>
        <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }}>{pct}%</Text>
      </View>
      <View
        style={{
          marginTop: 6,
          height: 8,
          borderRadius: 4,
          backgroundColor: t.surfaceContainer,
        }}
      >
        <View
          style={{
            height: '100%',
            borderRadius: 4,
            backgroundColor: t.primary,
            width: `${pct}%`,
          }}
        />
      </View>
    </View>
  )
}

export function MutedCenter({ children }: { children: ReactNode }) {
  const t = useTheme()
  return (
    <Text style={{ textAlign: 'center', fontSize: 14, color: t.onSurfaceVariant }}>
      {children}
    </Text>
  )
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  fill,
  outlined,
}: {
  options: readonly { value: T; label: string; icon?: ReactNode; accessibilityLabel?: string }[]
  value: T
  onChange: (value: T) => void
  accessibilityLabel?: string
  fill?: boolean
  /** Hairline-outlined track for use inside a bordered card, matching its
   * outlined rows instead of a tonal fill. */
  outlined?: boolean
}) {
  const t = useTheme()
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: 'row',
        alignSelf: fill ? 'stretch' : 'flex-start',
        backgroundColor: outlined ? 'transparent' : t.surfaceContainer,
        borderWidth: outlined ? 1 : 0,
        borderColor: t.outlineVariant,
        borderRadius: radii.pill,
        padding: 4,
        gap: 4,
      }}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (!active) lightHaptic()
              onChange(option.value)
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.accessibilityLabel ?? option.label}
            style={{
              flex: fill ? 1 : undefined,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              borderRadius: radii.pill,
              paddingHorizontal: 16,
              minHeight: 48,
              backgroundColor: active ? (outlined ? t.surfaceContainer : t.surfaceSelected) : 'transparent',
            }}
          >
            {option.icon}
            <Text
              style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: active ? t.primary : t.onSurfaceVariant }}
              maxFontSizeMultiplier={1.4}
            >
              {option.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  disabled,
  size = 48,
  tinted,
  testID,
  children,
}: {
  icon: ReactNode
  onPress?: () => void
  accessibilityLabel: string
  disabled?: boolean
  size?: number
  tinted?: boolean
  testID?: string
  children?: ReactNode
}) {
  const t = useTheme()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled ?? false }}
      testID={testID}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.5 : 1 }}
    >
      {({ pressed }) => (
        <>
          <View
            style={{
              width: tinted ? size - 4 : size,
              height: tinted ? size - 4 : size,
              borderRadius: tinted ? (size - 4) / 2 : size / 2,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? t.surfaceHighest : tinted ? t.surfaceRaised : 'transparent',
            }}
          >
            {icon}
          </View>
          {children}
        </>
      )}
    </Pressable>
  )
}
