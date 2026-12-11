import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { installChunkRecovery, isChunkLoadError } from './chunk-recovery'

const reload = vi.fn()

function fail(error: Error) {
  const event = Object.assign(new Event('vite:preloadError', { cancelable: true }), { payload: error })
  window.dispatchEvent(event)
  return event
}

beforeAll(() => {
  installChunkRecovery()
})

beforeEach(() => {
  reload.mockClear()
  sessionStorage.clear()
  vi.stubGlobal('location', { reload })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('chunk recovery', () => {
  it('reloads once per failing file and lets the error through', () => {
    const event = fail(new Error('Failed to fetch /assets/a.js'))
    fail(new Error('Failed to fetch /assets/a.js'))

    expect(reload).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(false)

    fail(new Error('Failed to fetch /assets/b.js'))
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('remembers which errors were load failures', () => {
    const error = new Error('Failed to fetch /assets/a.js')
    expect(isChunkLoadError(error)).toBe(false)

    fail(error)

    expect(isChunkLoadError(error)).toBe(true)
  })

  it('does not reload while offline', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)

    fail(new Error('Failed to fetch /assets/a.js'))

    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload when the attempt cannot be recorded', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })

    fail(new Error('Failed to fetch /assets/a.js'))

    expect(reload).not.toHaveBeenCalled()
  })
})
