import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useAuth } from '../app/auth-context'
import {
  CLUSTER_APPEARANCES,
  CLUSTER_APPEARANCE_IDS,
  clusterAppearanceKey,
  getClusterAppearance,
  isClusterAppearanceId,
  setClusterAppearance,
  useClusterAppearance,
} from './cluster-appearance'

vi.mock('../app/auth-context', () => ({ useAuth: vi.fn() }))

const useAuthMock = vi.mocked(useAuth)

beforeEach(() => {
  window.localStorage.clear()
  useAuthMock.mockReset()
  useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.test' } as never)
})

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

  it('recognizes theme ids', () => {
    expect(isClusterAppearanceId('sage')).toBe(true)
    expect(isClusterAppearanceId('rose')).toBe(false)
  })
})

describe('cluster appearance extra coverage', () => {
  it('defaults for a missing cluster or user', () => {
    expect(getClusterAppearance('u1', null)).toBe('default')
    expect(getClusterAppearance('u1', undefined)).toBe('default')
    expect(getClusterAppearance('u1', '')).toBe('default')
    expect(getClusterAppearance('', 'c1')).toBe('default')
  })

  it('ignores writes without a user or cluster', () => {
    setClusterAppearance(null, 'c1', 'ocean')
    setClusterAppearance('u1', null, 'ocean')
    setClusterAppearance('u1', undefined, 'ocean')
    expect(window.localStorage.length).toBe(0)
  })

  it('describes every theme', () => {
    expect(CLUSTER_APPEARANCE_IDS).toEqual(['default', 'lavender', 'sage', 'ocean'])
    for (const id of CLUSTER_APPEARANCE_IDS) {
      expect(CLUSTER_APPEARANCES[id].name.length).toBeGreaterThan(0)
      expect(CLUSTER_APPEARANCES[id].description.length).toBeGreaterThan(0)
    }
  })

  it('rejects non-string ids', () => {
    expect(isClusterAppearanceId(undefined)).toBe(false)
    expect(isClusterAppearanceId(null)).toBe(false)
    expect(isClusterAppearanceId(3)).toBe(false)
    expect(isClusterAppearanceId('DEFAULT')).toBe(false)
  })

  it('updates a signed-in hook when the choice changes locally', () => {
    const { result } = renderHook(() => useClusterAppearance('c1'))
    expect(result.current).toBe('default')
    act(() => setClusterAppearance('u1', 'c1', 'lavender'))
    expect(result.current).toBe('lavender')
  })

  it('updates on a foreign-tab storage event', () => {
    const { result } = renderHook(() => useClusterAppearance('c1'))
    act(() => {
      window.localStorage.setItem(clusterAppearanceKey('u1', 'c1'), 'sage')
      window.dispatchEvent(new StorageEvent('storage', { key: clusterAppearanceKey('u1', 'c1') }))
    })
    expect(result.current).toBe('sage')
  })

  it('stays default while signed out', () => {
    useAuthMock.mockReturnValue({ state: 'signedOut' } as never)
    const { result } = renderHook(() => useClusterAppearance('c1'))
    expect(result.current).toBe('default')
  })

  it('removes its storage listener on unmount', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    const { unmount } = renderHook(() => useClusterAppearance('c1'))
    const listener = add.mock.calls.find(([type]) => type === 'storage')?.[1]
    unmount()
    expect(remove).toHaveBeenCalledWith('storage', listener)
  })
})
