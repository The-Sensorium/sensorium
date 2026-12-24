// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeAudio } from '../../../test/stubs/expo-audio-player'
import { VoiceBubble } from './VoiceBubble'

type UrlState = { data?: string; isError: boolean }
const urls = vi.hoisted(() => ({ byPath: {} as Record<string, UrlState>, refetch: vi.fn() }))

vi.mock('expo-audio', () => import('../../../test/stubs/expo-audio-player'))
vi.mock('../../features/cluster', () => ({
  useVoiceNoteUrl: (path: string) => ({ ...urls.byPath[path], refetch: urls.refetch }),
}))
vi.mock('../../lib/use-theme', () => ({ useTheme: () => ({}) }))
vi.mock('phosphor-react-native', () => ({
  ArrowClockwiseIcon: () => null,
  PauseIcon: () => null,
  PlayIcon: () => null,
}))
vi.mock('react-native', async () => {
  const { createElement } = await import('react')
  type Props = { children?: React.ReactNode; onPress?: () => void; accessibilityLabel?: string }
  return {
    ActivityIndicator: () => null,
    Text: ({ children }: Props) => createElement('span', null, children),
    View: ({ children }: Props) => createElement('div', null, children),
    Pressable: ({ children, onPress, accessibilityLabel }: Props) =>
      createElement('button', { onClick: onPress, 'aria-label': accessibilityLabel }, children),
  }
})

const roots: Root[] = []

function mount(path: string, storedDurationSec: number) {
  const host = document.createElement('div')
  const root = createRoot(host)
  roots.push(root)
  const render = () =>
    act(async () => root.render(<VoiceBubble path={path} durationSec={storedDurationSec} mine={false} />))
  const button = () => host.querySelector('button')!
  return {
    render,
    button,
    label: () => button().getAttribute('aria-label'),
    text: () => host.textContent,
    tap: () => act(async () => button().click()),
    async setUrl(state: UrlState) {
      urls.byPath[path] = state
      await render()
    },
  }
}

const player = () => fakeAudio.players[fakeAudio.players.length - 1]

async function mountLoaded(path: string, realSec: number, storedSec: number) {
  fakeAudio.realDurationSec = realSec
  const bubble = mount(path, storedSec)
  await bubble.setUrl({ data: `signed://${path}`, isError: false })
  await act(async () => player().load())
  return { bubble, player: player() }
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  urls.byPath = {}
  urls.refetch.mockReset()
  Object.assign(fakeAudio, { realDurationSec: 5, refusePlayback: false, players: [] })
})

afterEach(async () => {
  await act(async () => roots.splice(0).forEach((root) => root.unmount()))
  vi.unstubAllGlobals()
})

describe.each(['android', 'ios'] as const)('VoiceBubble on %s', (platform) => {
  beforeEach(() => {
    fakeAudio.platform = platform
  })

  it.each([
    [2.6, 3],
    [3.4, 3],
    [5, 5],
  ])('replays a %ss note stored as %ss', async (real, stored) => {
    const { bubble, player: p } = await mountLoaded('a', real, stored)
    for (let i = 0; i < 3; i++) {
      await bubble.tap()
      expect(bubble.label()).toBe('Pause voice note')
      expect(p.currentTime).toBe(0)
      await act(async () => p.finish())
      expect(bubble.label()).toBe('Play voice note')
    }
  })

  it('resumes where it was paused, even near the rounded end', async () => {
    const { bubble, player: p } = await mountLoaded('a', 3.4, 3)
    await bubble.tap()
    await act(async () => p.advanceTo(2.9))
    await bubble.tap()
    expect(bubble.label()).toBe('Play voice note')
    await bubble.tap()
    expect(p.currentTime).toBe(2.9)
    expect(p.playing).toBe(true)
  })

  it('keeps one button and a spinner from an early tap until the audio plays', async () => {
    const bubble = mount('a', 5)
    await bubble.setUrl({ isError: false })
    const button = bubble.button()
    await bubble.tap()
    expect(bubble.label()).toBe('Loading voice note')

    await bubble.setUrl({ data: 'signed://a', isError: false })
    expect(bubble.label()).toBe('Loading voice note')
    await act(async () => player().load())
    expect(bubble.label()).toBe('Pause voice note')
    expect(bubble.button()).toBe(button)
    expect(player().playCalls).toBe(1)
  })

  it('cancels a pending play on a second tap', async () => {
    const bubble = mount('a', 5)
    await bubble.setUrl({ isError: false })
    await bubble.tap()
    await bubble.setUrl({ data: 'signed://a', isError: false })
    await bubble.tap()
    await act(async () => player().load())
    expect(player().playing).toBe(false)
    expect(bubble.label()).toBe('Play voice note')
  })

  it('never plays two notes at once', async () => {
    const a = await mountLoaded('a', 5, 5)
    const b = await mountLoaded('b', 5, 5)
    await a.bubble.tap()
    await b.bubble.tap()
    expect([a.player.playing, b.player.playing]).toEqual([false, true])
    await a.bubble.tap()
    expect([a.player.playing, b.player.playing]).toEqual([true, false])
  })

  it('drops the spinner when the system refuses playback', async () => {
    fakeAudio.refusePlayback = true
    const bubble = mount('a', 5)
    await bubble.setUrl({ data: 'signed://a', isError: false })
    await bubble.tap()
    await act(async () => player().load())
    expect(bubble.label()).toBe('Play voice note')

    fakeAudio.refusePlayback = false
    await bubble.tap()
    expect(bubble.label()).toBe('Pause voice note')
  })

  it.each([
    ['before a tap', false],
    ['while a play is pending', true],
  ])('offers a retry when the audio fails to load %s', async (_name, tapFirst) => {
    const bubble = mount('a', 5)
    await bubble.setUrl({ data: 'signed://a', isError: false })
    if (tapFirst) await bubble.tap()
    await act(async () => player().fail())
    expect(bubble.text()).toBe('Voice note unavailable (0:05)')
    await bubble.tap()
    expect(urls.refetch).toHaveBeenCalledOnce()
    expect(bubble.label()).toBe('Retry loading voice note')

    await bubble.setUrl({ data: 'signed://a-2', isError: false })
    await act(async () => player().load())
    expect(bubble.label()).toBe('Play voice note')
    expect(player().playing).toBe(false)
  })

  it('offers a retry when the signed URL fails', async () => {
    const bubble = mount('a', 5)
    await bubble.setUrl({ isError: true })
    await bubble.tap()
    expect(urls.refetch).toHaveBeenCalledOnce()
  })
})
