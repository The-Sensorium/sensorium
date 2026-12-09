import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useBackOr } from './use-back-or'

const router = vi.hoisted(() => ({
  navigate: vi.fn(),
  location: { key: 'default' },
}))

vi.mock('react-router', () => ({
  useNavigate: () => router.navigate,
  useLocation: () => router.location,
}))

beforeEach(() => {
  router.navigate.mockReset()
  router.location = { key: 'default' }
})

describe('useBackOr', () => {
  it('uses the replacement fallback on a fresh entry with no in-app history', () => {
    const { result } = renderHook(() => useBackOr('/clusters'))

    act(() => result.current())

    expect(router.navigate).toHaveBeenCalledWith('/clusters', { replace: true })
  })

  it('goes back one entry when the location has a real history key', () => {
    router.location = { key: 'abc123' }
    const { result } = renderHook(() => useBackOr('/clusters'))

    act(() => result.current())

    expect(router.navigate).toHaveBeenCalledWith(-1)
  })

  it('returns a stable callback that reads the latest location each call', () => {
    const { result, rerender } = renderHook(() => useBackOr('/fallback'))

    act(() => result.current())
    expect(router.navigate).toHaveBeenLastCalledWith('/fallback', { replace: true })

    router.location = { key: 'next' }
    rerender()

    act(() => result.current())
    expect(router.navigate).toHaveBeenLastCalledWith(-1)
  })
})
