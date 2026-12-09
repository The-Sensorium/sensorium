import { describe, expect, it, vi } from 'vitest'
import { createAuthUserTracker } from './auth-user-tracker'

describe('createAuthUserTracker', () => {
  it('ignores the first observation and repeats for the same user', () => {
    const onUserLeft = vi.fn()
    const observe = createAuthUserTracker(onUserLeft)
    observe(null)
    observe('u1')
    observe('u1')
    expect(onUserLeft).not.toHaveBeenCalled()
  })

  it('fires when the signed-in user signs out', () => {
    const onUserLeft = vi.fn()
    const observe = createAuthUserTracker(onUserLeft)
    observe('u1')
    observe(null)
    expect(onUserLeft).toHaveBeenCalledTimes(1)
  })

  it('fires when a different account replaces the current one', () => {
    const onUserLeft = vi.fn()
    const observe = createAuthUserTracker(onUserLeft)
    observe('u1')
    observe('u2')
    expect(onUserLeft).toHaveBeenCalledTimes(1)
  })

  it('does not fire again when signing in after a sign-out', () => {
    const onUserLeft = vi.fn()
    const observe = createAuthUserTracker(onUserLeft)
    observe('u1')
    observe(null)
    observe(null)
    observe('u2')
    expect(onUserLeft).toHaveBeenCalledTimes(1)
  })

  it('fires once per sign-out across repeated cycles', () => {
    const onUserLeft = vi.fn()
    const observe = createAuthUserTracker(onUserLeft)
    observe('u1')
    observe(null)
    observe('u2')
    observe(null)
    expect(onUserLeft).toHaveBeenCalledTimes(2)
  })
})

describe('createAuthUserTracker extra coverage', () => {
  it('does not fire for a signed-out observer before any user', () => {
    const onUserLeft = vi.fn()
    const observe = createAuthUserTracker(onUserLeft)
    observe(null)
    observe(null)
    expect(onUserLeft).not.toHaveBeenCalled()
  })

  it('fires for every distinct account replacement', () => {
    const onUserLeft = vi.fn()
    const observe = createAuthUserTracker(onUserLeft)
    observe('u1')
    observe('u2')
    observe('u3')
    expect(onUserLeft).toHaveBeenCalledTimes(2)
  })

  it('keeps independent state per tracker', () => {
    const first = vi.fn()
    const second = vi.fn()
    const observeFirst = createAuthUserTracker(first)
    const observeSecond = createAuthUserTracker(second)
    observeFirst('u1')
    observeSecond('u2')
    expect(first).not.toHaveBeenCalled()
    expect(second).not.toHaveBeenCalled()
  })
})
