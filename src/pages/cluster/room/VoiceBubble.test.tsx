import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { VoiceBubble } from './VoiceBubble'

const note = vi.hoisted(() => ({
  url: { data: undefined as string | undefined, isError: false, refetch: vi.fn() },
}))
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
  src = ''
  loadCalls = 0
  preload = ''
  currentTime = 0
  duration = 0
  paused = true
  ended = false
  playResult: Promise<void> = Promise.resolve()
  private listeners = new Map<string, Set<() => void>>()

  constructor() {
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

  load() {
    this.loadCalls += 1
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
  note.url = { data: 'signed://voice', isError: false, refetch: vi.fn() }
  voice.claim.mockReset()
  voice.release.mockReset()
  FakeAudio.instances = []
  vi.stubGlobal('Audio', FakeAudio)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('VoiceBubble', () => {
  it('shows the play button and duration while the signed URL loads', () => {
    note.url = { ...note.url, data: undefined, isError: false }
    renderBubble(42)
    expect(screen.getByRole('button', { name: 'Play voice note' })).toBeInTheDocument()
    expect(screen.getByText('0:00 / 0:42')).toBeInTheDocument()
    expect(FakeAudio.instances[0].src).toBe('')
  })

  it('starts a note pressed while loading once the URL resolves', async () => {
    note.url = { ...note.url, data: undefined, isError: false }
    const view = renderBubble(42)
    fireEvent.click(screen.getByRole('button', { name: 'Play voice note' }))
    expect(screen.getByRole('button', { name: 'Loading voice note' })).toBeInTheDocument()
    expect(FakeAudio.instances[0].loadCalls).toBe(1)

    note.url = { ...note.url, data: 'signed://voice', isError: false }
    await act(async () => {
      view.rerender(<VoiceBubble path="c1/note.m4a" durationSec={42} mine={false} />)
    })
    expect(FakeAudio.instances).toHaveLength(1)
    expect(FakeAudio.instances[0].src).toBe('signed://voice')
    expect(FakeAudio.instances[0].paused).toBe(false)
    expect(screen.getByRole('button', { name: 'Pause voice note' })).toBeInTheDocument()
  })

  it.each([
    ['pressed again', () => void fireEvent.click(screen.getByRole('button'))],
    ['another note takes the focus', () => act(() => voice.claim.mock.calls[0][0]())],
  ])('cancels a pending play when %s', async (_name, cancel) => {
    note.url = { ...note.url, data: undefined, isError: false }
    const view = renderBubble(42)
    fireEvent.click(screen.getByRole('button', { name: 'Play voice note' }))
    cancel()

    note.url = { ...note.url, data: 'signed://voice', isError: false }
    await act(async () => {
      view.rerender(<VoiceBubble path="c1/note.m4a" durationSec={42} mine={false} />)
    })
    expect(FakeAudio.instances[0].paused).toBe(true)
    expect(screen.getByRole('button', { name: 'Play voice note' })).toBeInTheDocument()
  })

  it('offers a retry when the signed URL fails', () => {
    note.url = { ...note.url, data: undefined, isError: true }
    renderBubble(42)
    expect(screen.getByText('Voice note unavailable (0:42)')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading voice note' }))
    expect(note.url.refetch).toHaveBeenCalled()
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
    el.currentTime = 9.6
    el.ended = true

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play voice note' }))
    })
    expect(el.currentTime).toBe(0)
    expect(el.paused).toBe(false)
  })

  it('resumes a note paused near the end of its rounded duration', async () => {
    renderBubble(3)
    const el = FakeAudio.instances[0]
    el.currentTime = 2.9

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play voice note' }))
    })
    expect(el.currentTime).toBe(2.9)
    expect(el.paused).toBe(false)
  })

  it('offers a retry when the audio fails to load, and recovers on a new URL', async () => {
    const view = renderBubble(5)
    const el = FakeAudio.instances[0]
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Play voice note' }))
    })
    act(() => el.emit('error'))
    expect(screen.getByText('Voice note unavailable (0:05)')).toBeInTheDocument()
    expect(voice.release).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading voice note' }))
    expect(note.url.refetch).toHaveBeenCalled()

    note.url = { ...note.url, data: 'signed://voice-2' }
    view.rerender(<VoiceBubble path="c1/note.m4a" durationSec={5} mine={false} />)
    expect(el.src).toBe('signed://voice-2')
    expect(screen.getByRole('button', { name: 'Play voice note' })).toBeInTheDocument()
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
