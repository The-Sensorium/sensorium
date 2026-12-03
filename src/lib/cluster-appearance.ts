import { createContext, useContext, useSyncExternalStore } from 'react'
import { useAuth } from '../app/auth-context'

/** Per-cluster chat themes, shared with the mobile app. The palettes live in
 * index.css as `[data-cluster-appearance]` token overrides; the choice is
 * personal and stored on this device only. */
export const CLUSTER_APPEARANCE_IDS = ['default', 'lavender', 'sage', 'ocean', 'amber'] as const

export type ClusterAppearanceId = (typeof CLUSTER_APPEARANCE_IDS)[number]

export const CLUSTER_APPEARANCES: Record<ClusterAppearanceId, { name: string; description: string }> = {
  default: {
    name: 'Default',
    description: 'The standard Sensorium look, with warm terracotta in light mode and blue in dark mode.',
  },
  lavender: { name: 'Lavender', description: 'Calm, dreamy, and expressive. A soft and modern look.' },
  sage: { name: 'Sage', description: 'Grounded and natural. A peaceful, relaxed atmosphere.' },
  ocean: { name: 'Ocean', description: 'Fresh, balanced, and modern. A cool, friendly vibe.' },
  amber: { name: 'Amber', description: 'Warm, golden, and modern. A cozy, honeyed feel.' },
}

export function isClusterAppearanceId(value: unknown): value is ClusterAppearanceId {
  return typeof value === 'string' && (CLUSTER_APPEARANCE_IDS as readonly string[]).includes(value)
}

export function clusterAppearanceKey(userId: string, clusterId: string): string {
  return `sensorium:cluster-appearance:${userId}:${clusterId}`
}

export function getClusterAppearance(userId: string | null, clusterId: string | null | undefined): ClusterAppearanceId {
  if (!userId || !clusterId) return 'default'
  try {
    const stored = window.localStorage.getItem(clusterAppearanceKey(userId, clusterId))
    // Rose was replaced by Amber on mobile: carry the selection forward.
    if (stored === 'rose') return 'amber'
    return isClusterAppearanceId(stored) ? stored : 'default'
  } catch {
    return 'default'
  }
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  // Other tabs write the same keys; keep every open tab in step.
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function setClusterAppearance(
  userId: string | null,
  clusterId: string | null | undefined,
  appearance: ClusterAppearanceId,
): void {
  if (!userId || !clusterId) return
  window.localStorage.setItem(clusterAppearanceKey(userId, clusterId), appearance)
  for (const listener of listeners) listener()
}

export function useClusterAppearance(clusterId: string | null | undefined): ClusterAppearanceId {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  return useSyncExternalStore(
    subscribe,
    () => getClusterAppearance(userId, clusterId),
    () => 'default' as const,
  )
}

/** The theme of the cluster being viewed. ClusterLayout scopes the theme to
 * the cluster area, so the app's own navigation keeps the app look; portaled
 * surfaces such as modals read this to carry the same theme. */
export const ClusterAppearanceContext = createContext<ClusterAppearanceId>('default')

export function useScopedClusterAppearance(): ClusterAppearanceId {
  return useContext(ClusterAppearanceContext)
}
