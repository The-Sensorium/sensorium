export const colors = {
  surface: '#fff8f6',
  surfaceDim: '#e5d7d2',
  // Mobile-only: the page cream instead of pure white (web uses #ffffff), so
  // light mode has no glaring white panels. Post cards keep their shadow.
  surfaceLowest: '#fff8f6',
  surfaceLow: '#fff1ec',
  surfaceContainer: '#faebe6',
  surfaceHigh: '#f4e5e0',
  surfaceHighest: '#eedfda',
  // Grouped containers on the page (cluster cards, Settings groups): tonal
  // pink in light, raised gray in dark. Aliases, not new colors.
  surfaceCard: '#faebe6',
  // Post cards and the post composer: white in light, surface-lowest in dark,
  // so posts stand apart from the page and from cluster cards in both modes.
  surfacePost: '#ffffff',
  // Selected segment in a segmented control's tonal track: white in light,
  // surface-highest in dark.
  surfaceSelected: '#ffffff',
  // Switch thumb: white in light, surface-lowest in dark.
  toggleThumb: '#ffffff',
  // Chat and mute circles on cluster cards: white in light, surface-lowest in dark.
  cardAction: '#ffffff',
  // Read notification rows: white in light, surface-lowest in dark.
  notificationRead: '#ffffff',
  // Member cards: white in light, surface-lowest in dark, matching how
  // post cards stand apart from the page in both modes.
  surfaceMemberCard: '#ffffff',
  // Mobile-only softer warm text; web uses #211a17 (see docs/DESIGN.md).
  onSurface: '#2e211c',
  // Mobile-only warmer tone; web uses #56423c (see docs/DESIGN.md). AA on
  // surfaceHighest, the darkest light surface (5.65:1).
  onSurfaceVariant: '#764c3c',
  inverseSurface: '#372f2b',
  inverseOnSurface: '#fdeee8',
  // Mobile-only lighter warm outline for input borders; web uses #8a726b.
  // Still 3.2:1 on the page cream (non-text contrast minimum is 3:1).
  outline: '#a5857a',
  outlineVariant: '#ddc0b8',
  primary: '#9d3d1c',
  onPrimary: '#ffffff',
  primaryContainer: '#bd5532',
  inversePrimary: '#ffb59e',
  secondary: '#615e58',
  onSecondary: '#ffffff',
  secondaryContainer: '#e7e2da',
  tertiary: '#695851',
  onTertiary: '#ffffff',
  tertiaryContainer: '#837069',
  error: '#ba1a1a',
  onError: '#ffffff',
  errorContainer: '#ffdad6',
  like: '#ba1a1a',
  // Destructive red for text and icons. Same red as `like` so it stays red
  // rather than the pink `error` role.
  destructive: '#ba1a1a',
  chatOutgoing: '#B5573A',
  background: '#fff8f6',
  onBackground: '#211a17',
  shadowColor: '#9d3d1c',
} as const

export const darkColors: Record<keyof typeof colors, string> = {
  surface: '#181818',
  surfaceDim: '#181818',
  surfaceLowest: '#111111',
  surfaceLow: '#1f1f1f',
  surfaceContainer: '#222222',
  surfaceHigh: '#2a2a2a',
  surfaceHighest: '#333333',
  surfaceCard: '#222222',
  surfacePost: '#111111',
  surfaceSelected: '#333333',
  toggleThumb: '#111111',
  cardAction: '#111111',
  notificationRead: '#111111',
  surfaceMemberCard: '#111111',
  onSurface: '#fcf9f2',
  onSurfaceVariant: '#A8A29E',
  inverseSurface: '#fcf9f2',
  inverseOnSurface: '#181818',
  outline: '#78736F',
  outlineVariant: '#404040',
  primary: '#2F6BEE',
  onPrimary: '#ffffff',
  primaryContainer: '#1E3A8A',
  inversePrimary: '#818cf8',
  secondary: '#cbc6be',
  onSecondary: '#33312c',
  secondaryContainer: '#4a4842',
  tertiary: '#d9c2b9',
  onTertiary: '#3b2d27',
  tertiaryContainer: '#53433d',
  error: '#ffb4ab',
  onError: '#690005',
  errorContainer: '#93000a',
  like: '#e5484d',
  // Destructive red for text and icons. Bright so it reads red rather than the
  // pink `error` role; clears AA as text (4.7:1) on `surfaceHigh`, the lightest
  // dark surface in use.
  destructive: '#ff5c5c',
  // Mobile-only dark outgoing tone; web uses #3F64C4 (see docs/DESIGN.md).
  chatOutgoing: '#3568C9',
  background: '#181818',
  onBackground: '#fcf9f2',
  shadowColor: '#000000',
}

/** Pre-blends a token with the surface behind it so inline styles can tint a
 * fill the way the web does with Tailwind opacity modifiers (`bg-x/40`). */
export function withAlpha(hex: string, alpha: number): string {
  const channel = Math.round(Math.min(Math.max(alpha, 0), 1) * 255)
  return `${hex.slice(0, 7)}${channel.toString(16).padStart(2, '0')}`
}

/** Font family names registered by `useFonts` in app/_layout.tsx. Each name is
 * a single weight, so set `fontFamily` alone: adding `fontWeight` to a custom
 * family makes Android fall back to the system font. */
export const fonts = {
  displaySemiBold: 'PlusJakartaSans_600SemiBold',
} as const

export const radii = {
  sm: 4,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  pill: 9999,
} as const

export const spacing = {
  unit: 8,
  containerMargin: 24,
  gutter: 16,
  sectionGap: 40,
} as const

/** Raised-card treatment: elevation for the lift, shadow tint pulled from the
 * active theme (terracotta in light, neutral black in dark). */
export const shadowShape = {
  elevation: 2,
  shadowOpacity: 0.14,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
} as const
