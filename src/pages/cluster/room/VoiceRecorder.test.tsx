import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { VoiceRecorder } from './VoiceRecorder'
import { VOICE_MAX_BYTES } from '../../../lib/audio-format'
import type { VoiceDraft } from '../../../features/voice-notes'

const voice = vi.hoisted(() => ({ stopActivePlayback: vi.fn() }))
vi.mock('../../../features/voice-notes', () => ({
  stopActiveVoicePlayback: voice.stopActivePlayback,
}))

type RecorderOptions = { mimeType?: string; audioBitsPerSecond?: number }

class FakeMediaRecorder {
  static instances: FakeMediaRecorder[] = []
  static chunkSize = 4
  static isTypeSupported: (type: string) => boolean = () => true

  state: 'inactive' | 'recording' | 'paused' = 'inactive'
  mimeType: string
  stream: MediaStream
  ondataavailable: ((event: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  onpause: (() => void) | null = null
  onresume: (() => void) | null = null

  constructor(stream: MediaStream, options?: RecorderOptions) {
    this.stream = stream
    this.mimeType = options?.mimeType ?? 'audio/webm'
    FakeMediaRecorder.instances.push(this)
  }

  start = vi.fn((_timeslice?: number) => {
    this.state = 'recording'
  })

  pause = vi.fn(() => {
    this.state = 'paused'
    this.onpause?.()
  })

  resume = vi.fn(() => {
    this.state = 'recording'
    this.onresume?.()
  })

  stop = vi.fn(() => {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob([new Uint8Array(FakeMediaRecorder.chunkSize)]) })
    this.onstop?.()
  })
}

const getUserMedia = vi.fn()

function makeStream() {
  const track = { stop: vi.fn() }
  const stream = { getTracks: () => [track] } as unknown as MediaStream
  return { stream, track }
}

type Props = Parameters<typeof VoiceRecorder>[0]

function setup(overrides: Partial<Props> = {}) {
  const props: Props = {
    onSend: vi.fn<(draft: VoiceDraft) => Promise<void>>().mockResolvedValue(undefined),
    onCancel: vi.fn(),
    onError: vi.fn(),
    sending: false,
    ...overrides,
  }
  const view = render(<VoiceRecorder {...props} />)
  return { ...view, props }
}

async function flushStart() {
  await act(async () => {})
}

async function recordFor(ms: number) {
  await flushStart()
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

function stopAndPreview() {
  fireEvent.click(screen.getByRole('button', { name: 'Stop and preview' }))
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
  voice.stopActivePlayback.mockReset()
  getUserMedia.mockReset()
  getUserMedia.mockResolvedValue(makeStream().stream)
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  })
  FakeMediaRecorder.instances = []
  FakeMediaRecorder.chunkSize = 4
  FakeMediaRecorder.isTypeSupported = vi.fn(() => true)
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder)
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
})

afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: undefined })
})

describe('VoiceRecorder recording', () => {
  it('requests the microphone and starts a recorder with the probed mime', async () => {
    setup()
    await flushStart()

    expect(voice.stopActivePlayback).toHaveBeenCalledTimes(1)
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    })
    expect(FakeMediaRecorder.instances).toHaveLength(1)
    const rec = FakeMediaRecorder.instances[0]
    expect(rec.mimeType).toBe('audio/mp4;codecs=mp4a.40.2')
    expect(rec.start).toHaveBeenCalledWith(250)
    expect(screen.getByRole('button', { name: 'Pause recording' })).toBeInTheDocument()
    expect(screen.getByText('0:00 / 2:00')).toBeInTheDocument()
  })

  it('pauses and resumes the recorder', async () => {
    setup()
    await flushStart()
    const rec = FakeMediaRecorder.instances[0]

    fireEvent.click(screen.getByRole('button', { name: 'Pause recording' }))
    expect(rec.pause).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Resume recording' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Resume recording' }))
    expect(rec.resume).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Pause recording' })).toBeInTheDocument()
  })

  it('reports a blocked microphone and cancels', async () => {
    getUserMedia.mockRejectedValue(new Error('NotAllowedError'))
    const { props } = setup()
    await flushStart()

    expect(props.onError).toHaveBeenCalledWith('Microphone blocked. Allow access to record.')
    expect(props.onCancel).toHaveBeenCalledTimes(1)
    expect(FakeMediaRecorder.instances).toHaveLength(0)
  })

  it('rejects a stop under the minimum duration', async () => {
    const { props } = setup()
    await flushStart()

    stopAndPreview()
    expect(props.onError).toHaveBeenCalledWith('Hold to record a voice note first.')
    expect(props.onCancel).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/Preview Audio/)).not.toBeInTheDocument()
  })

  it('stops tracks and cancels when discarding mid-recording', async () => {
    const { stream, track } = makeStream()
    getUserMedia.mockResolvedValue(stream)
    const { props } = setup()
    await flushStart()

    fireEvent.click(screen.getByRole('button', { name: 'Discard voice note' }))
    expect(props.onCancel).toHaveBeenCalledTimes(1)
    expect(track.stop).toHaveBeenCalled()
  })

  it('auto-stops at the two minute cap and shows the preview', async () => {
    const { props } = setup()
    await recordFor(120_000)

    expect(FakeMediaRecorder.instances[0].stop).toHaveBeenCalled()
    expect(props.onError).not.toHaveBeenCalledWith('Hold to record a voice note first.')
    expect(props.onError).toHaveBeenLastCalledWith(null)
    expect(screen.getByText('Preview Audio (2:00)')).toBeInTheDocument()
  })
})

describe('VoiceRecorder preview', () => {
  it('builds a preview draft and sends it with the normalized metadata', async () => {
    const { props } = setup()
    await recordFor(1100)
    stopAndPreview()

    expect(URL.createObjectURL).toHaveBeenCalled()
    expect(screen.getByText('Preview Audio (0:01)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Play preview' })).toBeInTheDocument()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send voice note' }))
    })
    expect(props.onSend).toHaveBeenCalledTimes(1)
    const draft = props.onSend.mock.calls[0][0]
    expect(draft.mime).toBe('audio/mp4')
    expect(draft.ext).toBe('m4a')
    expect(draft.durationSec).toBe(1)
    expect(draft.waveform).toHaveLength(56)
    expect(draft.blob.size).toBe(4)
  })

  it('disables send and discard while a send is in flight', async () => {
    const { props, rerender } = setup()
    await recordFor(1100)
    stopAndPreview()

    rerender(<VoiceRecorder {...props} sending />)
    expect(screen.getByRole('button', { name: 'Send voice note' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Discard voice note' })).toBeDisabled()
  })

  it('keeps the draft when the caller rejects the send', async () => {
    const onSend = vi.fn<(draft: VoiceDraft) => Promise<void>>().mockRejectedValue(new Error('nope'))
    setup({ onSend })
    await recordFor(1100)
    stopAndPreview()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send voice note' }))
    })
    expect(onSend).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/Preview Audio/)).toBeInTheDocument()
  })

  it('discards the preview and revokes its object URL', async () => {
    const { props } = setup()
    await recordFor(1100)
    stopAndPreview()

    fireEvent.click(screen.getByRole('button', { name: 'Discard voice note' }))
    expect(props.onCancel).toHaveBeenCalledTimes(1)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview')
  })

  it('rejects a voice note over 5 MB', async () => {
    FakeMediaRecorder.chunkSize = VOICE_MAX_BYTES + 1
    const { props } = setup()
    await recordFor(1100)
    stopAndPreview()

    expect(props.onError).toHaveBeenCalledWith('Voice note must be 5 MB or smaller.')
    expect(props.onCancel).toHaveBeenCalledTimes(1)
    expect(screen.queryByText(/Preview Audio/)).not.toBeInTheDocument()
  })
})

describe('VoiceRecorder cleanup', () => {
  it('stops the microphone tracks on unmount', async () => {
    const { stream, track } = makeStream()
    getUserMedia.mockResolvedValue(stream)
    const view = setup()
    await flushStart()

    view.unmount()
    expect(track.stop).toHaveBeenCalled()
  })
})
