// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Composer } from './Composer'

const input = vi.hoisted(() => ({ change: (_text: string) => {} }))
const pickAttachPhoto = vi.hoisted(() => vi.fn(async (_source: string) => ({ uri: 'file:///p.jpg', mime: 'image/jpeg', width: 1, height: 1 })))
const recorder = vi.hoisted(() => ({ send: async () => {} }))

vi.mock('react-native', async () => {
  const dom = await import('../../../test/stubs/react-native-dom')
  return {
    ...dom,
    TextInput: (props: { onChangeText: (text: string) => void }) => {
      input.change = props.onChangeText
      return null
    },
  }
})
vi.mock('phosphor-react-native', () => {
  const Icon = () => null
  return {
    ArrowBendUpLeftIcon: Icon, CameraIcon: Icon, CheckIcon: Icon, ImageSquareIcon: Icon, MicrophoneIcon: Icon,
    PaperPlaneTiltIcon: Icon, PlusIcon: Icon, XIcon: Icon,
  }
})
vi.mock('../PencilIcon', () => ({ PencilIcon: () => null }))
vi.mock('./VoiceRecorder', () => ({
  VoiceRecorder: ({ held, onSend }: { held: boolean; onSend: (recording: unknown) => Promise<void> }) => {
    recorder.send = () => onSend({})
    return held ? 'recorder waiting' : 'recorder shown'
  },
}))
vi.mock('../CollapsibleChrome', () => ({
  CollapsibleChrome: ({ shown, children }: { shown: boolean; children: React.ReactNode }) => (shown ? children : null),
}))
vi.mock('./MentionSuggestions', () => ({ MentionSuggestions: () => null }))
vi.mock('./GifPicker', () => ({ GifPicker: () => null }))
vi.mock('../GifBadge', () => ({ GifBadge: () => null }))
vi.mock('./AttachmentPreview', () => ({ AttachmentPreview: () => null }))
vi.mock('../../features/gifs', () => ({}))
vi.mock('../../lib/attach-image', () => ({ canCrop: () => false }))
vi.mock('../../lib/crop-session', () => ({ requestCrop: vi.fn() }))
vi.mock('../../lib/pick-attach-photo', () => ({
  pickAttachPhoto,
  pickFailedMessage: () => '',
}))
vi.mock('../../lib/haptics', () => ({ errorHaptic: vi.fn(), lightHaptic: vi.fn() }))
vi.mock('../../lib/use-theme', () => ({ useTheme: () => ({}) }))
vi.mock('../../lib/cluster-theme', () => ({ useClusterAccentText: () => null, useClusterOnAccent: () => null }))

let root: Root
let host: HTMLElement
const onSend = vi.fn(async () => {})
const onMenuOpenChange = vi.fn()

const render = (overrides: Partial<ComponentProps<typeof Composer>> = {}) =>
  act(async () =>
    root.render(
      <Composer
        members={[]} selfId="me" pending={false} error={null} replyTo={null}
        editing={null} editPending={false} gifPickerOpen={false} menuOpen={false} onMenuOpenChange={onMenuOpenChange} onError={vi.fn()} onSend={onSend}
        onSaveEdit={vi.fn()} onSendImage={vi.fn()} onSendGif={vi.fn()} onSendVoice={vi.fn()}
        onCancelReply={vi.fn()} onCancelEdit={vi.fn()} {...overrides}
      />,
    ),
  )
const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
const tap = (label: string) => act(async () => button(label)!.click())
const row = (label: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === label)
const type = (text: string) => act(async () => input.change(text))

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

describe('Composer', () => {
  it('swaps the microphone for send as text comes and goes', async () => {
    await render()
    expect(button('Record a voice note')!.disabled).toBe(false)
    expect(button('Send message')).toBeNull()
    await type('hi')
    expect(button('Record a voice note')).toBeNull()
    await tap('Send message')
    expect(onSend).toHaveBeenCalledWith('hi')
    expect(button('Record a voice note')).not.toBeNull()
  })

  it('offers send, not the microphone, for a photo without a caption', async () => {
    await render({ menuOpen: true })
    await act(async () => row('Gallery')!.click())
    await render()
    expect(button('Record a voice note')).toBeNull()
    expect(button('Send message')!.disabled).toBe(false)
  })

  it('does not offer the microphone while a message is being sent', async () => {
    await render({ pending: true })
    expect(button('Record a voice note')).toBeNull()
    expect(button('Send message')!.disabled).toBe(true)
  })

  it('ignores a second tap on send instead of recording', async () => {
    let settle = () => {}
    const slowSend = vi.fn(() => new Promise<void>((resolve) => (settle = resolve)))
    // `pending` stays false: the mutation reports it only after a render.
    await render({ onSend: slowSend })
    await type('hi')
    await tap('Send message')
    expect(button('Record a voice note')).toBeNull()
    await tap('Send message')
    expect(slowSend).toHaveBeenCalledTimes(1)
    expect(host.textContent).not.toContain('recorder')
    await act(async () => settle())
    expect(button('Record a voice note')!.disabled).toBe(false)
  })

  it('returns to an uploading note after an edit instead of offering another recording', async () => {
    let settle = () => {}
    const onSendVoice = vi.fn(() => new Promise<void>((resolve) => (settle = resolve)))
    await render({ onSendVoice })
    await tap('Record a voice note')
    await act(async () => void recorder.send())
    await render({ onSendVoice, editing: { id: 'm1', content: 'old' } })
    await render({ onSendVoice })
    expect(button('Record a voice note')).toBeNull()
    expect(host.textContent).toContain('recorder shown')
    await act(async () => settle())
    expect(button('Record a voice note')!.disabled).toBe(false)
  })

  it('puts the recorder in place of the input, and keeps the recording through an edit', async () => {
    await render()
    await tap('Record a voice note')
    expect(host.textContent).toContain('recorder shown')
    expect(button('Add a GIF')).toBeNull()
    await render({ editing: { id: 'm1', content: 'old' } })
    expect(host.textContent).toContain('recorder waiting')
    expect(button('Save edit')).not.toBeNull()
    await render()
    expect(host.textContent).toContain('recorder shown')
    expect(button('Save edit')).toBeNull()
  })

  it('opens a menu of photo sources from +, and keeps GIF in the message box', async () => {
    await render()
    expect(button('Add a GIF')).not.toBeNull()
    expect(row('Camera')).toBeUndefined()
    await tap('Add a photo')
    expect(onMenuOpenChange).toHaveBeenCalledWith(true)
  })

  it.each([
    ['Gallery', 'library'],
    ['Camera', 'camera'],
  ])('picks from %s directly and closes the menu', async (label, source) => {
    await render({ menuOpen: true })
    await act(async () => row(label)!.click())
    expect(pickAttachPhoto).toHaveBeenCalledWith(source)
    expect(onMenuOpenChange).toHaveBeenCalledWith(false)
  })
})
