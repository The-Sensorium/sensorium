// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Alert, Linking, Platform } from '../../../test/stubs/react-native-dom'
import { VoiceRecorder, type VoiceRecording } from './VoiceRecorder'

const audio = vi.hoisted(() => ({
  granted: true,
  canAskAgain: true,
  uri: 'file:///note.m4a' as string | null,
  metering: -30,
  isRecording: false,
  options: null as unknown,
  modes: [] as boolean[],
  prepareError: null as Error | null,
  stopFails: false,
  statusListener: null as null | ((status: { hasError: boolean }) => void),
}))
const nav = vi.hoisted(() => ({ focused: true, blocked: false, leave: null as null | ((e: { repeat: () => void }) => void) }))
const allowLeaving = vi.hoisted(() => vi.fn())

vi.mock('expo-audio', async () => {
  const player = await import('../../../test/stubs/expo-audio-player')
  type Listener = (status: { isFinished: boolean; hasError: boolean }) => void
  const listeners = new Set<Listener>()
  const recorder = {
    get uri() {
      return audio.uri
    },
    getStatus: () => ({ isRecording: audio.isRecording, metering: audio.metering }),
    prepareToRecordAsync: async () => {
      if (audio.prepareError) throw audio.prepareError
    },
    record: () => void (audio.isRecording = true),
    pause: () => void (audio.isRecording = false),
    addListener: (_event: string, listener: Listener) => {
      listeners.add(listener)
      return { remove: () => listeners.delete(listener) }
    },
    // Like the native recorders: stop() resolves either way, and only the
    // Android event that follows says whether the file is usable.
    stop: async () => {
      audio.isRecording = false
      if (Platform.OS !== 'android') return
      setTimeout(() => {
        for (const listener of [...listeners]) listener({ isFinished: true, hasError: audio.stopFails })
      }, 10)
    },
  }
  return {
    ...player,
    AudioModule: { requestRecordingPermissionsAsync: async () => ({ granted: audio.granted, canAskAgain: audio.canAskAgain }) },
    RecordingPresets: { HIGH_QUALITY: { extension: '.m4a' } },
    setAudioModeAsync: async (mode: { allowsRecording: boolean }) => void audio.modes.push(mode.allowsRecording),
    useAudioRecorder: (options: unknown, listener: typeof audio.statusListener) => {
      audio.options = options
      audio.statusListener = listener
      return recorder
    },
  }
})
vi.mock('expo-router', () => ({
  useIsFocused: () => nav.focused,
  usePreventRemove: (blocked: boolean, leave: typeof nav.leave) => {
    Object.assign(nav, { blocked, leave })
    return allowLeaving
  },
}))
vi.mock('expo-keep-awake', () => ({ useKeepAwake: () => {} }))
vi.mock('../ConfirmDialog', () => ({
  ConfirmDialog: (p: { open: boolean; confirmTitle: string; cancelTitle: string; onConfirm(): void; onClose(): void }) =>
    p.open ? (
      <>
        <button aria-label={p.confirmTitle} onClick={p.onConfirm} />
        <button aria-label={p.cancelTitle} onClick={p.onClose} />
      </>
    ) : null,
}))
vi.mock('react-native', () => import('../../../test/stubs/react-native-dom'))
vi.mock('phosphor-react-native', () => {
  const Icon = () => null
  return { MicrophoneIcon: Icon, PaperPlaneTiltIcon: Icon, PauseIcon: Icon, PlayIcon: Icon, SquareIcon: Icon }
})
vi.mock('../../features/voice-notes', () => ({
  claimVoicePlayback: vi.fn(),
  releaseVoicePlayback: vi.fn(),
  stopActiveVoicePlayback: vi.fn(),
}))
vi.mock('../TrashIcon', () => ({ TrashIcon: () => null }))
vi.mock('../../lib/use-theme', () => ({ useTheme: () => ({ onSurfaceVariant: '#333333' }) }))
vi.mock('../../lib/cluster-theme', () => ({ useClusterAccentText: () => null, useClusterOnAccent: () => null }))
vi.mock('../../lib/haptics', () => ({ errorHaptic: vi.fn(), lightHaptic: vi.fn() }))

let root: Root
let host: HTMLElement
const onSend = vi.fn<(recording: VoiceRecording) => Promise<void>>(async () => {})
const onCancel = vi.fn()
const onError = vi.fn()

const render = (props: { held?: boolean; sending?: boolean } = {}) =>
  act(async () =>
    root.render(<VoiceRecorder held={false} sending={false} surfaceColor="" onSend={onSend} onCancel={onCancel} onError={onError} {...props} />),
  )
const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
const tap = (label: string) =>
  act(async () => {
    button(label)!.click()
    await vi.advanceTimersByTimeAsync(20)
  })
const wait = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers()
  vi.clearAllMocks()
  Object.assign(audio, {
    granted: true,
    canAskAgain: true,
    uri: 'file:///note.m4a',
    metering: -30,
    isRecording: false,
    modes: [],
    prepareError: null,
    stopFails: false,
  })
  Platform.OS = 'android'
  nav.focused = true
  host = document.createElement('div')
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('VoiceRecorder', () => {
  it('records with metering on and sends real levels in one tap', async () => {
    await render()
    expect(audio.options).toMatchObject({ isMeteringEnabled: true })
    await wait(1500)
    audio.metering = 0
    await wait(1500)
    await tap('Send voice note')
    expect(onSend).toHaveBeenCalledTimes(1)
    const sent = onSend.mock.calls[0]![0]
    expect(sent).toMatchObject({ uri: 'file:///note.m4a', mime: 'audio/m4a', durationSec: 3 })
    expect(sent.waveform).toHaveLength(56)
    expect(sent.waveform[0]).toBeLessThan(0.1)
    expect(sent.waveform.at(-1)).toBe(1)
  })

  it('sends on iOS, where no finished event is needed', async () => {
    Platform.OS = 'ios'
    await render()
    await wait(2000)
    await tap('Send voice note')
    expect(onSend).toHaveBeenCalledTimes(1)
  })

  it('never sends a recording Android could not finish', async () => {
    audio.stopFails = true
    await render()
    await wait(2000)
    await tap('Send voice note')
    expect(onSend).not.toHaveBeenCalled()
    expect(onError).toHaveBeenCalledWith('Could not finish that recording. Try again.')
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(audio.modes).toEqual([true, false])
  })

  it('leaves pauses out of the length', async () => {
    await render()
    await wait(2000)
    await tap('Pause recording')
    await wait(10_000)
    expect(host.textContent).toContain('0:02')
    await tap('Resume recording')
    await wait(2000)
    await tap('Send voice note')
    expect(onSend.mock.calls[0]![0].durationSec).toBe(4)
  })

  it('stops into review, leaves recording mode, and sends from there', async () => {
    await render()
    await wait(2000)
    await tap('Stop and review')
    expect(audio.modes).toEqual([true, false])
    expect(onSend).not.toHaveBeenCalled()
    expect(button('Play preview')).not.toBeNull()
    await tap('Send voice note')
    expect(onSend).toHaveBeenCalledTimes(1)
  })

  it('stays in review after a send, so a failed one can be retried', async () => {
    await render()
    await wait(2000)
    await tap('Send voice note')
    await tap('Send voice note')
    expect(onSend).toHaveBeenCalledTimes(2)
    expect(onSend.mock.calls[1]![0]).toEqual(onSend.mock.calls[0]![0])
  })

  it('stops by itself at two minutes', async () => {
    await render()
    await wait(121_000)
    await wait(20)
    expect(button('Play preview')).not.toBeNull()
    await tap('Send voice note')
    expect(onSend.mock.calls[0]![0].durationSec).toBe(120)
  })

  it('keeps the recording when another screen covers the room', async () => {
    await render()
    await wait(2000)
    nav.focused = false
    await render()
    await wait(20)
    expect(audio.isRecording).toBe(false)
    expect(audio.modes).toEqual([true, false])
    expect(button('Play preview')).not.toBeNull()
  })

  it('leaves recording mode when discarded', async () => {
    await render()
    await wait(2000)
    await tap('Discard voice note')
    expect(onCancel).toHaveBeenCalledTimes(1)
    await act(async () => root.render(null))
    expect(audio.modes).toEqual([true, false])
  })

  it.each([
    ['refused microphone', () => (audio.granted = false), 'Allow microphone access to record a voice note.'],
    ['failed start', () => (audio.prepareError = new Error('busy')), 'Could not start recording. Try again.'],
  ])('closes with a message on a %s', async (_name, arrange, message) => {
    arrange()
    await render()
    expect(onError).toHaveBeenCalledWith(message)
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('offers Settings when the microphone can only be allowed there', async () => {
    const alert = vi.spyOn(Alert, 'alert')
    const openSettings = vi.spyOn(Linking, 'openSettings')
    Object.assign(audio, { granted: false, canAskAgain: false })
    await render()
    expect(onCancel).toHaveBeenCalledTimes(1)
    const buttons = alert.mock.calls[0]![2] as { text: string; onPress?: () => void }[]
    buttons.find((b) => b.text === 'Open Settings')!.onPress!()
    expect(openSettings).toHaveBeenCalledTimes(1)
  })

  it('asks before discarding a longer recording, paused meanwhile', async () => {
    await render()
    await wait(6000)
    await tap('Discard voice note')
    expect(onCancel).not.toHaveBeenCalled()
    expect(audio.isRecording).toBe(false)
    await tap('Keep')
    expect(button('Resume recording')).not.toBeNull()
    await tap('Discard voice note')
    await tap('Discard')
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('asks before leaving the room with a recording, unless it is being sent', async () => {
    const repeat = vi.fn()
    await render()
    await wait(2000)
    expect(nav.blocked).toBe(false)
    await wait(4000)
    expect(nav.blocked).toBe(true)
    await act(async () => nav.leave!({ repeat }))
    expect(repeat).not.toHaveBeenCalled()
    await tap('Discard')
    expect(allowLeaving).toHaveBeenCalledTimes(1)
    expect(repeat).toHaveBeenCalledTimes(1)
    await render({ sending: true })
    expect(nav.blocked).toBe(false)
  })

  it('pauses while something else has the composer, and stays paused', async () => {
    await render()
    await wait(2000)
    await render({ held: true })
    expect(audio.isRecording).toBe(false)
    await render()
    expect(button('Resume recording')).not.toBeNull()
  })

  it('counts down in words before the limit', async () => {
    await render()
    await wait(105_000)
    expect(host.textContent).toContain('1:45')
    await wait(8000)
    expect(host.textContent).toContain('7s left')
  })

  it('closes with a message when recording breaks or is too short', async () => {
    await render()
    await wait(300)
    await tap('Send voice note')
    expect(onError).toHaveBeenCalledWith('That was too short. Record for at least a second.')
    expect(onSend).not.toHaveBeenCalled()

    await act(async () => root.render(null))
    onError.mockClear()
    await render()
    await act(async () => audio.statusListener!({ hasError: true }))
    expect(onError).toHaveBeenCalledWith('Recording failed. Try again.')
  })
})
