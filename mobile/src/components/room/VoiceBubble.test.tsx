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
vi.mock('../../lib/use-theme', () => ({ useTheme: () => ({ primary: '#111111', onPrimary: '#ffffff', onSurface: '#222222', onSurfaceVariant: '#333333' }) }))
vi.mock('../../lib/cluster-theme', () => ({ useClusterOnAccent: () => null }))
vi.mock('../../lib/haptics', () => ({ lightHaptic: vi.fn() }))
vi.mock('./VoiceWaveform', () => ({
  VoiceWaveform: ({ progress }: { progress: number }) => <i data-progress={progress.toFixed(2)} />,
}))

type Handler = (e: { x: number }, success: boolean) => void
const gestures = vi.hoisted(() => ({ handlers: {} as Record<string, Handler>, enabled: false }))
vi.mock('react-native-gesture-handler', () => {
  const builder = (kind: string) => {
    const chain: Record<string, unknown> = {}
    chain.enabled = (enabled: boolean) => {
      gestures.enabled = enabled
      return chain
    }
    for (const name of ['runOnJS', 'activeOffsetX', 'failOffsetY', 'maxDuration']) chain[name] = () => chain
    for (const name of ['onUpdate', 'onEnd'])
      chain[name] = (handler: Handler) => {
        gestures.handlers[`${kind}.${name}`] = handler
        return chain
      }
    return () => chain
  }
  return {
    Gesture: { Pan: builder('pan'), Tap: builder('tap'), Race: () => null },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  }
})
vi.mock('phosphor-react-native', () => ({
  ArrowClockwiseIcon: () => null,
  PauseIcon: () => null,
  PlayIcon: () => null,
}))
vi.mock('react-native', async () => {
  const { createElement, useEffect } = await import('react')
  type Props = {
    children?: React.ReactNode
    onPress?: () => void
    accessibilityLabel?: string
    onLayout?: (e: { nativeEvent: { layout: { width: number } } }) => void
  }
  return {
    ActivityIndicator: () => null,
    Text: ({ children }: Props) => createElement('span', null, children),
    View: function View({ children, onLayout }: Props) {
      useEffect(() => {
        onLayout?.({ nativeEvent: { layout: { width: 100 } } })
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])
      return createElement('div', null, children)
    },
    Pressable: ({ children, onPress, accessibilityLabel }: Props) =>
      createElement('button', { onClick: onPress, 'aria-label': accessibilityLabel }, children),
  }
})

const roots: Root[] = []

const REAL_LEVELS = [0.1, 0.9, 0.4]

function mount(path: string, storedDurationSec: number, waveform: unknown = REAL_LEVELS) {
  const host = document.createElement('div')
  const root = createRoot(host)
  roots.push(root)
  const render = () =>
    act(async () => root.render(<VoiceBubble path={path} durationSec={storedDurationSec} waveform={waveform} mine={false} />))
  const button = () => host.querySelector('button')!
  return {
    render,
    button,
    label: () => button().getAttribute('aria-label'),
    text: () => host.textContent,
    progress: () => host.querySelector('[data-progress]')?.getAttribute('data-progress'),
    speed: () => host.querySelector<HTMLButtonElement>('button[aria-label^="Playback speed"]'),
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

  it('shows the length, then the position while playing, and the length again at the end', async () => {
    const { bubble, player: p } = await mountLoaded('a', 5, 5)
    expect(bubble.text()).toBe('0:05')
    await bubble.tap()
    await act(async () => p.advanceTo(2.5))
    expect(bubble.text()).toBe('0:021x')
    expect(bubble.progress()).toBe('0.50')
    await act(async () => p.finish())
    expect(bubble.text()).toBe('0:05')
    expect(bubble.progress()).toBe('0.00')
  })

  it('follows a drag, then plays on from where it ends', async () => {
    const { bubble, player: p } = await mountLoaded('a', 10, 10)
    await bubble.tap()
    await act(async () => gestures.handlers['pan.onUpdate']!({ x: 40 }, true))
    expect(bubble.progress()).toBe('0.40')
    expect(p.currentTime).toBe(0)
    await act(async () => gestures.handlers['pan.onEnd']!({ x: 70 }, true))
    expect(p.currentTime).toBe(7)
    expect(p.playing).toBe(true)
    expect(bubble.progress()).toBe('0.70')
  })

  it('goes back to the real position when a drag is interrupted', async () => {
    const { bubble, player: p } = await mountLoaded('a', 10, 10)
    await act(async () => gestures.handlers['pan.onUpdate']!({ x: 40 }, true))
    await act(async () => gestures.handlers['pan.onEnd']!({ x: 40 }, false))
    expect(p.currentTime).toBe(0)
    expect(bubble.progress()).toBe('0.00')
  })

  it('stays silent when a finished note is moved, until play is pressed', async () => {
    const { bubble, player: p } = await mountLoaded('a', 10, 10)
    await bubble.tap()
    await act(async () => p.finish())
    await act(async () => gestures.handlers['tap.onEnd']!({ x: 30 }, true))
    expect(p.playing).toBe(false)
    expect(bubble.text()).toBe('0:03')
    await bubble.tap()
    expect(p.playing).toBe(true)
    expect(p.currentTime).toBe(3)
  })

  it('can be moved again while it waits for audio, and plays on', async () => {
    const bubble = mount('a', 10)
    fakeAudio.realDurationSec = 10
    await bubble.setUrl({ data: 'signed://a', isError: false })
    expect(gestures.enabled).toBe(false)
    const p = player()
    await act(async () => p.load())
    expect(gestures.enabled).toBe(true)
    await bubble.tap()
    await act(async () => gestures.handlers['tap.onEnd']!({ x: 30 }, true))
    await act(async () => p.wait())
    expect(gestures.enabled).toBe(true)
    await act(async () => gestures.handlers['tap.onEnd']!({ x: 60 }, true))
    await act(async () => p.load())
    expect(p.currentTime).toBe(6)
    expect(p.playing).toBe(true)
  })

  it('stays paused when a paused note is moved', async () => {
    const { bubble, player: p } = await mountLoaded('a', 10, 10)
    await bubble.tap()
    await bubble.tap()
    await act(async () => gestures.handlers['tap.onEnd']!({ x: 30 }, true))
    expect(p.currentTime).toBe(3)
    expect(p.playing).toBe(false)
  })

  it('offers the speed only while playing, and keeps it for the next note', async () => {
    const a = await mountLoaded('a', 5, 5)
    expect(a.bubble.speed()).toBeNull()
    await a.bubble.tap()
    await act(async () => a.bubble.speed()!.click())
    expect(a.player.rate).toBe(1.5)
    const b = await mountLoaded('b', 5, 5)
    expect(b.player.rate).toBe(1.5)
    await b.bubble.tap()
    await act(async () => b.bubble.speed()!.click())
    expect(b.player.rate).toBe(2)
    await act(async () => b.bubble.speed()!.click())
    expect(b.player.rate).toBe(1)
  })

  it.each([
    ['placeholder levels from older apps', Array(56).fill(0.3)],
    ['no levels', null],
  ])('draws a plain line for a note with %s', async (_name, waveform) => {
    const bubble = mount('a', 5, waveform)
    await bubble.setUrl({ data: 'signed://a', isError: false })
    expect(bubble.progress()).toBeUndefined()
    expect(bubble.text()).toBe('0:05')
  })

  it('offers a retry when the signed URL fails', async () => {
    const bubble = mount('a', 5)
    await bubble.setUrl({ isError: true })
    await bubble.tap()
    expect(urls.refetch).toHaveBeenCalledOnce()
  })
})
