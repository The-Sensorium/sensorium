import AsyncStorage from '@react-native-async-storage/async-storage'

export const CLUSTER_APPEARANCE_IDS = ['default', 'lavender', 'sage', 'ocean'] as const

export type ClusterAppearanceId = (typeof CLUSTER_APPEARANCE_IDS)[number]

export interface ClusterPalette {
  /** The chat and every cluster page. Nearly white in light mode, so color
   * stays on bubbles, buttons, icons and labels. */
  background: string
  incoming: string
  sent: string
  accent: string
  accentText: string
  onAccent: string
  surface: string
  /** Content cards, sheets and menus on cluster screens: white in light mode,
   * near-black in dark mode. */
  raised: string
  /** The cluster's card on Home and Clusters, which sits on the app page. */
  card: string
  composerSurface: string
  border: string
  neutrals: ClusterNeutrals
}

/** Supporting colors that carry the app theme's warm tint in light mode, so a
 * light palette replaces them to match its hue. In dark mode every palette keeps
 * the app theme's own grays. */
export interface ClusterNeutrals {
  onSurface: string
  onSurfaceVariant: string
  tertiary: string
  outline: string
  surfaceLow: string
  surfaceHigh: string
  surfaceHighest: string
  primaryContainer: string
  shadowColor: string
  scrim: string
}

export interface ClusterAppearanceMeta {
  id: ClusterAppearanceId
  name: string
  description: string
}

/** Every gray and black is the app theme's own in dark mode, so all clusters
 * look the same apart from the accent, sent bubbles and the card on Home. */
type DarkPalette = Pick<ClusterPalette, 'sent' | 'accent' | 'accentText' | 'onAccent' | 'card'>

interface ThemedAppearance extends ClusterAppearanceMeta {
  light: ClusterPalette
  dark: DarkPalette
}

export const CLUSTER_APPEARANCES: { default: ClusterAppearanceMeta } & Record<Exclude<ClusterAppearanceId, 'default'>, ThemedAppearance> = {
  default: {
    id: 'default',
    name: 'Default',
    description: 'The standard Sensorium look, with warm terracotta in light mode and blue in dark mode.',
  },
  lavender: {
    id: 'lavender',
    name: 'Lavender',
    description: 'Calm, dreamy, and expressive. A soft and modern look.',
    light: {
      background: '#FBFAFE', incoming: '#EAE2FB', sent: '#7A52CC', accent: '#6A3FC0', accentText: '#6A3FC0', onAccent: '#ffffff', surface: '#FBFAFE', raised: '#ffffff', card: '#EAE2FB', composerSurface: '#ffffff', border: '#D3C5EF',
      neutrals: { onSurface: '#241C33', onSurfaceVariant: '#5F5378', tertiary: '#5F5378', outline: '#8B7BB3', surfaceLow: '#F5F1FD', surfaceHigh: '#E3D9F7', surfaceHighest: '#DACDF3', primaryContainer: '#7A52CC', shadowColor: '#6A3FC0', scrim: 'rgba(36,16,71,0.32)' },
    },
    dark: { sent: '#7656D6', accent: '#9A86F0', accentText: '#9A86F0', onAccent: '#111014', card: '#1C1921' },
  },
  sage: {
    id: 'sage',
    name: 'Sage',
    description: 'Grounded and natural. A peaceful, relaxed atmosphere.',
    light: {
      background: '#F9FCFA', incoming: '#DCEFE1', sent: '#2B7D51', accent: '#1F6B43', accentText: '#1F6B43', onAccent: '#ffffff', surface: '#F9FCFA', raised: '#ffffff', card: '#DCEFE1', composerSurface: '#ffffff', border: '#B9D9C3',
      neutrals: { onSurface: '#18261D', onSurfaceVariant: '#4A6153', tertiary: '#4A6153', outline: '#6C8F78', surfaceLow: '#F0F8F2', surfaceHigh: '#D2E8D8', surfaceHighest: '#C7E0CF', primaryContainer: '#2B7D51', shadowColor: '#1F6B43', scrim: 'rgba(8,41,23,0.32)' },
    },
    dark: { sent: '#477F5E', accent: '#65A978', accentText: '#65A978', onAccent: '#101412', card: '#191F1B' },
  },
  ocean: {
    id: 'ocean',
    name: 'Ocean',
    description: 'Fresh, balanced, and modern. A cool, friendly vibe.',
    light: {
      background: '#F8FBFC', incoming: '#D5EDF3', sent: '#0F7690', accent: '#0B6279', accentText: '#0B6279', onAccent: '#ffffff', surface: '#F8FBFC', raised: '#ffffff', card: '#D5EDF3', composerSurface: '#ffffff', border: '#AFD7E1',
      neutrals: { onSurface: '#14252A', onSurfaceVariant: '#456068', tertiary: '#456068', outline: '#628E9C', surfaceLow: '#EFF7F9', surfaceHigh: '#C9E6EE', surfaceHighest: '#BDDEE8', primaryContainer: '#0F7690', shadowColor: '#0B6279', scrim: 'rgba(4,36,46,0.32)' },
    },
    dark: { sent: '#2A7B81', accent: '#4BB3BA', accentText: '#4BB3BA', onAccent: '#0E1415', card: '#172022' },
  },
}

export function isClusterAppearanceId(value: unknown): value is ClusterAppearanceId {
  return typeof value === 'string' && (CLUSTER_APPEARANCE_IDS as readonly string[]).includes(value)
}

export function clusterAppearanceKey(userId: string, clusterId: string): string {
  return `sensorium:cluster-appearance:${userId}:${clusterId}`
}

const appearanceCache = new Map<string, ClusterAppearanceId>()

function cacheKey(userId: string, clusterId: string): string {
  return `${userId}:${clusterId}`
}

export function clearClusterAppearanceCache(): void {
  appearanceCache.clear()
}

export function getCachedClusterAppearance(
  userId: string | null,
  clusterId: string | null | undefined,
): ClusterAppearanceId | undefined {
  if (!userId || !clusterId) return undefined
  return appearanceCache.get(cacheKey(userId, clusterId))
}

export async function getClusterAppearance(
  userId: string | null,
  clusterId: string | null | undefined,
): Promise<ClusterAppearanceId> {
  if (!userId || !clusterId) return 'default'
  const key = cacheKey(userId, clusterId)
  const cached = appearanceCache.get(key)
  if (cached) return cached
  try {
    const stored = await AsyncStorage.getItem(clusterAppearanceKey(userId, clusterId))
    if (isClusterAppearanceId(stored)) {
      appearanceCache.set(key, stored)
      return stored
    }
    // Missing keys resolve to a stable Default: the sole writer is
    // setClusterAppearance, which maintains the cache. Corrupt values are
    // deliberately not cached so a later valid write is picked up.
    if (stored === null) appearanceCache.set(key, 'default')
  } catch {
    // Local read is best-effort; fall through to Default.
  }
  return 'default'
}

export async function setClusterAppearance(
  userId: string | null,
  clusterId: string | null | undefined,
  appearance: ClusterAppearanceId,
): Promise<void> {
  if (!userId || !clusterId) return
  await AsyncStorage.setItem(clusterAppearanceKey(userId, clusterId), appearance)
  appearanceCache.set(cacheKey(userId, clusterId), appearance)
}

/**
 * The appearance card's preview and radio keep their pixel size, so a larger
 * OS text size leaves the description with almost no width and every card
 * turns into a wall of narrow lines. Past the platform default the card stacks
 * the preview above the label instead of squeezing it.
 */
export function appearanceCardOrientation(fontScale: number): 'row' | 'stacked' {
  return fontScale > 1.05 ? 'stacked' : 'row'
}

export interface ClusterBaseTokens extends ClusterNeutrals {
  background: string
  surfaceContainer: string
  surfaceCard: string
  chatOutgoing: string
  primary: string
  onPrimary: string
  surface: string
  surfaceRaised: string
  outlineVariant: string
}

export function resolveClusterPalette(
  appearance: ClusterAppearanceId,
  scheme: 'light' | 'dark',
  base: ClusterBaseTokens,
): ClusterPalette {
  const baseNeutrals: ClusterNeutrals = {
    onSurface: base.onSurface,
    onSurfaceVariant: base.onSurfaceVariant,
    tertiary: base.tertiary,
    outline: base.outline,
    surfaceLow: base.surfaceLow,
    surfaceHigh: base.surfaceHigh,
    surfaceHighest: base.surfaceHighest,
    primaryContainer: base.primaryContainer,
    shadowColor: base.shadowColor,
    scrim: base.scrim,
  }
  if (appearance === 'default') {
    return {
      background: base.background,
      incoming: base.surfaceContainer,
      sent: base.chatOutgoing,
      accent: base.primary,
      accentText: base.primary,
      onAccent: base.onPrimary,
      surface: base.surface,
      raised: base.surfaceRaised,
      card: base.surfaceCard,
      // The light room is the page cream, so the message box is raised to
      // stand apart from it. The dark room is the page charcoal, so the box
      // uses the same raised role there.
      composerSurface: base.surfaceRaised,
      border: base.outlineVariant,
      neutrals: baseNeutrals,
    }
  }
  const { light, dark } = CLUSTER_APPEARANCES[appearance]
  if (scheme === 'light') return light
  return {
    ...dark,
    background: base.background,
    incoming: base.surfaceContainer,
    surface: base.surface,
    raised: base.surfaceRaised,
    composerSurface: base.surfaceRaised,
    border: base.outlineVariant,
    neutrals: baseNeutrals,
  }
}
