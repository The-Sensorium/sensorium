// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RoomHeader } from './RoomHeader'
import type { RoomCall } from './use-room-call'

vi.mock('react-native', () => import('../../../test/stubs/react-native-dom'))
vi.mock('expo-router', () => ({ router: { dismissTo: vi.fn() } }))
vi.mock('phosphor-react-native', () => ({ ArrowLeftIcon: () => null, PhoneIcon: () => null }))
vi.mock('../ClusterMenu', () => ({ ClusterMenu: () => null }))
vi.mock('../../lib/use-theme', () => ({ useTheme: () => ({}) }))

let root: Root
let host: HTMLElement
const start = vi.fn()
const join = vi.fn()
const openCall = vi.fn()

function render(state?: { live?: boolean; joined?: boolean; leaving?: boolean; refreshing?: boolean }) {
  const { live = false, ...rest } = state ?? {}
  const call = { call: live ? { id: 'c1' } : null, joined: false, leaving: false, refreshing: false, ...rest, start, join, openCall }
  return act(async () =>
    root.render(
      <RoomHeader clusterId="k" name="Aurora" subtitle="8 members" accentText="" call={state ? (call as unknown as RoomCall) : undefined} />,
    ),
  )
}
const callButton = () => host.querySelectorAll('button')[1]

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.clearAllMocks()
  host = document.createElement('div')
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

describe('RoomHeader call button', () => {
  it.each([
    ['Start a call', {}, start, []],
    ['Join call', { live: true }, join, ['c1']],
    ['Return to call', { live: true, joined: true }, openCall, ['c1']],
  ])('offers "%s"', async (label, state, action, args) => {
    await render(state)
    expect(callButton()!.getAttribute('aria-label')).toBe(label)
    await act(async () => callButton()!.click())
    expect(action).toHaveBeenCalledWith(...args)
  })

  it('locks while a call is being left or rechecked, but not while idle', async () => {
    await render({ leaving: true })
    expect(callButton()!.disabled).toBe(true)
    await render({ live: true, refreshing: true })
    expect(callButton()!.disabled).toBe(true)
    await render({ refreshing: true })
    expect(callButton()!.disabled).toBe(false)
  })

  it('is absent where calls are not available', async () => {
    await render()
    expect(callButton()).toBeUndefined()
  })
})
