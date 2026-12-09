import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useOnline } from './use-online'

let online = true
let onlineSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  online = true
  onlineSpy = vi.spyOn(window.navigator, 'onLine', 'get').mockImplementation(() => online)
})

afterEach(() => {
  onlineSpy.mockRestore()
})

describe('useOnline', () => {
  it('reports the initial navigator.onLine value', () => {
    online = true
    const { result } = renderHook(() => useOnline())
    expect(result.current).toBe(true)
  })

  it('tracks offline and online window events', () => {
    const { result } = renderHook(() => useOnline())
    expect(result.current).toBe(true)

    online = false
    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(result.current).toBe(false)

    online = true
    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(result.current).toBe(true)
  })

  it('subscribes to both events and removes them on unmount', () => {
    const addSpy = vi.spyOn(window, 'addEventListener')
    const removeSpy = vi.spyOn(window, 'removeEventListener')

    const { unmount } = renderHook(() => useOnline())

    expect(addSpy).toHaveBeenCalledWith('online', expect.any(Function))
    expect(addSpy).toHaveBeenCalledWith('offline', expect.any(Function))

    unmount()

    expect(removeSpy).toHaveBeenCalledWith('online', expect.any(Function))
    expect(removeSpy).toHaveBeenCalledWith('offline', expect.any(Function))

    addSpy.mockRestore()
    removeSpy.mockRestore()
  })
})
