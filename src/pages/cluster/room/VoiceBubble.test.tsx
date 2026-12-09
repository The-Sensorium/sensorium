import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { VoiceBubble } from './VoiceBubble'

const note = vi.hoisted(() => ({ url: { data: undefined as string | undefined } }))
const voice = vi.hoisted(() => ({ claim: vi.fn(), release: vi.fn() }))

vi.mock('../../../features/cluster', () => ({
  useVoiceNoteUrl: () => note.url,
}))
vi.mock('../../../features/voice-notes', () => ({
  claimVoicePlayback: voice.claim,
  releaseVoicePlayback: voice.release,
}))

class FakeAudio {
  static instances: FakeAudio[] = []
  src: string
  preload = ''
  currentTime = 0
  duration = 0
  paused = true
  playResult: Promise<void> = Promise.resolve()
  private listeners = new Map<string, Set<() => void>>()

  constructor(src: string) {
    this.src = src
    FakeAudio.instances.push(this)
  }

  addEventListener(type: string, handler: () => void) {
    const set = this.listeners.get(type) ?? new Set<() => void>()
    set.add(handler)
    this.listeners.set(type, set)
  }

  removeEventListener(type: string, handler: () => void) {
    this.listeners.get(type)?.delete(handler)
  }

  removeAttribute(name: string) {
    if (name === 'src') this.src = ''
  }

  emit(type: string) {
    for (const handler of [...(this.listeners.get(type) ?? [])]) handler()
  }

  pause() {
    this.paused = true
    this.emit('pause')
  }

  play() {
    this.paused = false
    this.emit('play')
    return this.playResult
  }
}

function renderBubble(durationSec: number | null = 5, mine = false) {
  return render(<VoiceBubble path="c1/note.m4a" durationSec={durationSec} mine={mine} />)
}

beforeEach(() => {
  note.url = { data: 'signed://voice' }
  voice.claim.mockReset()
  voice.release.mockReset()
  FakeAudio.instances = []
  vi.stubGlobal('Audio', FakeAudio)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('VoiceBubble', () => {
  it('renders a static label while the signed URL is unavailable', () => {
    note.url = { data: undefined }
    renderBubble(42)
    expect(screen.getByText('Voice note (0:42)')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(FakeAudio.instances).toHaveLength(0)
  })

  it('renders the player with the stored duration once the URL resolves', () => {
    renderBubble(65)
    expect(screen.getByRole('button', { name: 'Play voice note' })).toBeInTheDocument()
    expect(screen.getByText('0:00 / 1:05')).toBeInTheDocument()
    expect(FakeAudio.instances).toHaveLength(1)
    expect(FakeAudio.instances[0].src).toBe('signed://voice')
    expect(FakeAudio.instances[0].preload).toBe('metadata')
  })

  it('falls back to 0:00 when no stored or element duration exists', () => {
    renderBubble(null)
    expect(screen.getByText('0:00 / 0:00')).toBeInTheDocument()
  })

  it('plays, tracks time updates, and pauses through the player button', async () => {
    renderBubble(5)
    const el = FakeAudio.instances[0]
    const button = screen.getByRole('button', { name: 'Play voice note' })

    await act(async () => {
      fireEvent.click(button)
    })
    expect(el.paused).toBe(false)
    expect(voice.claim).toHaveBeenCalledWith(expect.any(Function))
    expect(screen.getByRole('button', { name: 'Pause voice note' })).toBeInTheDocument()

    act(() => {
      el.currentTime = 2.4
      el.emit('timeupdate')
    })
    expect(screen.getByText('0:02 / 0:05')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Pause voice note' }))
    expect(el.paused).toBe(true)
    expect(voice.release).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Play voice note' })).toBeInTheDocument()
  })

  it('adopts the element duration when the stored duration is missing', () => {
    renderBubble(null)
    const el = FakeAudio.instances[0]
    el.duration = 63.4

    act(() => {
      el.emit('loadedmetadata')
    })
    expect(screen.getByText('0:00 / 1:03')).toBeInTheDocument()
  })

  it('rewinds a finished note before playing again', async () => {
    renderBubble(10)
    const el = FakeAudio.instances[0]
    el.currentTime = 9.9

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play voice note' }))
    })
    expect(el.currentTime).toBe(0)
    expect(el.paused).toBe(false)
  })

  it('releases the playback claim when play() is rejected', async () => {
    renderBubble(5)
    FakeAudio.instances[0].playResult = Promise.reject(new Error('blocked'))

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play voice note' }))
    })
    await waitFor(() => expect(voice.release).toHaveBeenCalledWith(expect.any(Function)))
    expect(voice.claim).toHaveBeenCalled()
  })

  it('pauses, releases, and detaches the element on unmount', () => {
    const view = renderBubble(5)
    const el = FakeAudio.instances[0]

    view.unmount()
    expect(el.paused).toBe(true)
    expect(el.src).toBe('')
    expect(voice.release).toHaveBeenCalledWith(expect.any(Function))
  })
})
