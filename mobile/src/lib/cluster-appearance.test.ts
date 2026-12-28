import { beforeEach, describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => new Map<string, string>())

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: (key: string) => Promise.resolve(store.get(key) ?? null),
    setItem: (key: string, value: string) => {
      store.set(key, value)
      return Promise.resolve()
    },
  },
}))

import {
  CLUSTER_APPEARANCE_IDS,
  appearanceCardOrientation,
  clearClusterAppearanceCache,
  clusterAppearanceKey,
  getClusterAppearance,
  isClusterAppearanceId,
  resolveClusterPalette,
  setClusterAppearance,
} from './cluster-appearance'
import { colors, darkColors } from './theme-tokens'

const THEMED = ['lavender', 'sage', 'ocean'] as const

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

beforeEach(() => {
  store.clear()
  clearClusterAppearanceCache()
})

describe('cluster-appearance', () => {
  it('exposes exactly the four supported themes', () => {
    expect([...CLUSTER_APPEARANCE_IDS]).toEqual(['default', 'lavender', 'sage', 'ocean'])
  })

  it('validates stored appearance ids', () => {
    expect(isClusterAppearanceId('lavender')).toBe(true)
    expect(isClusterAppearanceId('amber')).toBe(false)
    expect(isClusterAppearanceId('rose')).toBe(false)
    expect(isClusterAppearanceId('gold')).toBe(false)
    expect(isClusterAppearanceId(null)).toBe(false)
    expect(isClusterAppearanceId('')).toBe(false)
  })

  it('keys preferences by user and cluster', () => {
    expect(clusterAppearanceKey('user-1', 'cluster-a')).toBe('sensorium:cluster-appearance:user-1:cluster-a')
    expect(clusterAppearanceKey('user-1', 'cluster-a')).not.toBe(clusterAppearanceKey('user-1', 'cluster-b'))
    expect(clusterAppearanceKey('user-1', 'cluster-a')).not.toBe(clusterAppearanceKey('user-2', 'cluster-a'))
  })

  it('resolves Default from the app theme in both schemes', () => {
    for (const [scheme, base] of [['light', colors], ['dark', darkColors]] as const) {
      expect(resolveClusterPalette('default', scheme, base)).toMatchObject({
        background: base.background,
        incoming: base.surfaceContainer,
        sent: base.chatOutgoing,
        accent: base.primary,
        accentText: base.primary,
        onAccent: base.onPrimary,
        surface: base.surface,
        raised: base.surfaceRaised,
        card: base.surfaceCard,
        composerSurface: base.surfaceRaised,
        border: base.outlineVariant,
        neutrals: { onSurface: base.onSurface, onSurfaceVariant: base.onSurfaceVariant, shadowColor: base.shadowColor },
      })
    }
  })

  it('changes only the accent, sent bubbles and Home card in dark mode', () => {
    const app = resolveClusterPalette('default', 'dark', darkColors)
    for (const id of THEMED) {
      const { sent, accent, accentText, onAccent, card } = resolveClusterPalette(id, 'dark', darkColors)
      expect(resolveClusterPalette(id, 'dark', darkColors), id).toEqual({ ...app, sent, accent, accentText, onAccent, card })
      expect(accent, id).not.toBe(app.accent)
    }
  })

  it('keeps dark theme fills visible and readable', () => {
    for (const id of THEMED) {
      const p = resolveClusterPalette(id, 'dark', darkColors)
      const { surfaceLow, surfaceHigh } = p.neutrals
      expect(contrast(surfaceLow, p.raised), `${id} row`).toBeGreaterThan(1.1)
      for (const fill of [p.background, p.raised, p.incoming, p.card, surfaceLow, surfaceHigh]) {
        for (const text of [p.neutrals.onSurface, p.neutrals.onSurfaceVariant, p.accentText]) {
          expect(contrast(text, fill), `${id} ${text} on ${fill}`).toBeGreaterThanOrEqual(4.5)
        }
      }
    }
  })

  it('leaves none of the warm app colors in a light theme', () => {
    const warm = resolveClusterPalette('default', 'light', colors).neutrals
    for (const id of THEMED) {
      const { neutrals } = resolveClusterPalette(id, 'light', colors)
      for (const key of Object.keys(warm) as (keyof typeof warm)[]) {
        expect(neutrals[key], `${id} ${key}`).not.toBe(warm[key])
      }
    }
  })

  it('raises white cards off the page in light themes', () => {
    for (const id of THEMED) {
      const palette = resolveClusterPalette(id, 'light', colors)
      expect(palette.raised).toBe('#ffffff')
      expect(palette.composerSurface).toBe('#ffffff')
      expect(palette.background).not.toBe('#ffffff')
      expect(palette.card).not.toBe(palette.raised)
    }
  })

  it('keeps light theme text and input borders readable', () => {
    for (const id of THEMED) {
      const p = resolveClusterPalette(id, 'light', colors)
      const surfaces = [p.background, p.incoming, p.raised, p.neutrals.surfaceLow, p.neutrals.surfaceHigh, p.neutrals.surfaceHighest]
      for (const surface of surfaces) {
        for (const text of [p.neutrals.onSurface, p.neutrals.onSurfaceVariant, p.accentText]) {
          expect(contrast(text, surface), `${id} ${text} on ${surface}`).toBeGreaterThanOrEqual(4.5)
        }
      }
      expect(contrast('#ffffff', p.sent)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(p.onAccent, p.accent)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(p.neutrals.outline, p.background)).toBeGreaterThanOrEqual(3)
      expect(contrast(p.neutrals.outline, p.raised)).toBeGreaterThanOrEqual(3)
    }
  })

  it('persists per user and cluster and falls back to Default', async () => {
    expect(await getClusterAppearance('user-1', 'cluster-a')).toBe('default')
    await setClusterAppearance('user-1', 'cluster-a', 'sage')
    // Force a real storage round-trip, not the write-through cache.
    clearClusterAppearanceCache()
    expect(await getClusterAppearance('user-1', 'cluster-a')).toBe('sage')
    clearClusterAppearanceCache()
    expect(await getClusterAppearance('user-1', 'cluster-b')).toBe('default')
    expect(await getClusterAppearance('user-2', 'cluster-a')).toBe('default')
    expect(await getClusterAppearance(null, 'cluster-a')).toBe('default')
  })

  it('falls back to Default for corrupt stored values', async () => {
    store.set(clusterAppearanceKey('user-1', 'cluster-a'), 'gold')
    expect(await getClusterAppearance('user-1', 'cluster-a')).toBe('default')
  })

  it('keeps the row layout at the platform default text size', () => {
    expect(appearanceCardOrientation(1)).toBe('row')
    expect(appearanceCardOrientation(0.94)).toBe('row')
  })

  it('stacks the card once the OS text size grows', () => {
    expect(appearanceCardOrientation(1.12)).toBe('stacked')
    expect(appearanceCardOrientation(1.24)).toBe('stacked')
    expect(appearanceCardOrientation(1.36)).toBe('stacked')
    expect(appearanceCardOrientation(2)).toBe('stacked')
  })
})
