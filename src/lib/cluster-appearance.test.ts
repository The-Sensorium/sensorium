import { beforeEach, describe, expect, it } from 'vitest'
import { clusterAppearanceKey, getClusterAppearance, isClusterAppearanceId, setClusterAppearance } from './cluster-appearance'

beforeEach(() => window.localStorage.clear())

describe('cluster appearance', () => {
  it('defaults when signed out, missing or corrupt', () => {
    expect(getClusterAppearance(null, 'c1')).toBe('default')
    expect(getClusterAppearance('u1', 'c1')).toBe('default')
    window.localStorage.setItem(clusterAppearanceKey('u1', 'c1'), 'neon')
    expect(getClusterAppearance('u1', 'c1')).toBe('default')
  })

  it('stores a choice per user and cluster', () => {
    setClusterAppearance('u1', 'c1', 'ocean')
    expect(getClusterAppearance('u1', 'c1')).toBe('ocean')
    expect(getClusterAppearance('u1', 'c2')).toBe('default')
    expect(getClusterAppearance('u2', 'c1')).toBe('default')
  })

  it('carries the retired rose theme forward as amber', () => {
    window.localStorage.setItem(clusterAppearanceKey('u1', 'c1'), 'rose')
    expect(getClusterAppearance('u1', 'c1')).toBe('amber')
  })

  it('recognizes theme ids', () => {
    expect(isClusterAppearanceId('sage')).toBe(true)
    expect(isClusterAppearanceId('rose')).toBe(false)
  })
})
