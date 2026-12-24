import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Composer } from './Composer'
import type { MentionMember } from '../../../features/mentions'

vi.mock('../../../features/avatars', () => ({
  useAvatarUrl: () => ({ data: undefined }),
  useAvatarThumbUrl: () => ({ data: undefined }),
  useAvatarFullUrl: () => ({ data: undefined }),
  avatarThumbFor: (s: string | null | undefined) => s ?? null,
  avatarFullFor: (s: string | null | undefined) => s ?? null,
}))

vi.mock('../../../features/gifs', () => ({
  gifSearchEnabled: true,
  useSearchGifs: () => ({ data: [], isPending: false, error: null }),
  useTrendingGifs: () => ({ data: [], isPending: false, error: null }),
}))

// jsdom has no layout engine, so scrolling primitives are stubs.
window.scrollTo = vi.fn()

const members: MentionMember[] = [
  { id: 'r1', display_name: 'Rio Mendez', avatar_url: null },
  { id: 'r2', display_name: 'Alice Blue', avatar_url: null },
]

function setup(overrides: Partial<Parameters<typeof Composer>[0]> = {}) {
  const base = {
    members,
    selfId: 'me',
    pending: false,
    raisePending: false,
    error: null,
    replyTo: null,
    onError: vi.fn(),
    onSend: vi.fn().mockResolvedValue(undefined),
    onSendImage: vi.fn().mockResolvedValue(undefined),
    onSendGif: vi.fn().mockResolvedValue(undefined),
    onSendVoice: vi.fn().mockResolvedValue(undefined),
    onCancelReply: vi.fn(),
    onOpenSignal: vi.fn(),
    onStartCall: vi.fn(),
    callActive: false,
  }
  const props = { ...base, ...overrides }
  const utils = render(
    <Composer
      members={props.members}
      selfId={props.selfId}
      pending={props.pending}
      raisePending={props.raisePending}
      error={props.error}
      replyTo={props.replyTo}
      onError={props.onError}
      onSend={props.onSend}
      onSendImage={props.onSendImage}
      onSendGif={props.onSendGif}
      onSendVoice={props.onSendVoice}
      onCancelReply={props.onCancelReply}
      onOpenSignal={props.onOpenSignal}
      onStartCall={props.onStartCall}
      callActive={props.callActive}
    />,
  )
  return { ...utils, props }
}

const input = () => screen.getByRole('combobox', { name: 'Message' })

describe('Composer', () => {
  it('renders the message box at 16px on mobile so iOS does not auto-zoom on focus', () => {
    setup()
    expect(input()).toHaveClass('text-base')
  })

  it('resets any stranded page offset when the message box loses focus', async () => {
    setup()
    await userEvent.click(input())
    fireEvent.blur(input())
    await waitFor(() => expect(window.scrollTo).toHaveBeenCalledWith(0, 0))
  })

  it('disables the send button while empty', () => {
    setup()
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled()
  })

  it('submits trimmed content via onSend on Enter', async () => {
    const { props } = setup()
    await userEvent.type(input(), '  hello there   ')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(props.onSend).toHaveBeenCalledWith('hello there'))
  })

  it('opens the mention listbox on @ and inserts the selected member', async () => {
    const { props } = setup()
    await userEvent.type(input(), 'hey @Rio')
    const option = screen.getByRole('option', { name: /Rio Mendez/ })
    expect(option).toBeInTheDocument()
    expect(option).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(input()).toHaveValue('hey @Rio Mendez '))
    expect(props.onSend).not.toHaveBeenCalled()
  })

  it('places the caret after an inserted mention before the next keystroke', async () => {
    setup()
    const box = input() as HTMLTextAreaElement
    fireEvent.change(box, { target: { value: 'hi  there' } })
    box.setSelectionRange(3, 3)
    await userEvent.type(box, '@Ri', { initialSelectionStart: 3, initialSelectionEnd: 3 })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(box).toHaveValue('hi @Rio Mendez  there')
    // Asserted synchronously: a caret moved in a later frame would land behind
    // anything typed before that frame.
    expect(box.selectionStart).toBe('hi @Rio Mendez '.length)
    expect(box).toHaveFocus()
  })

  it('excludes the current user from the autocomplete', async () => {
    setup({ selfId: 'r1' })
    await userEvent.type(input(), 'hey @Rio')
    expect(screen.queryByRole('option', { name: /Rio Mendez/ })).not.toBeInTheDocument()
  })

  it('pins @everyone first on a bare @ and inserts it on Enter', async () => {
    setup()
    await userEvent.type(input(), 'hey @')
    const options = screen.getAllByRole('option')
    expect(options[0]).toHaveTextContent('everyone')
    expect(options[0]).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(input()).toHaveValue('hey @everyone '))
  })

  it('inserts @everyone when selected by click', async () => {
    setup()
    await userEvent.type(input(), '@every')
    await userEvent.click(screen.getByRole('option', { name: 'everyone', exact: true }))
    await waitFor(() => expect(input()).toHaveValue('@everyone '))
  })

  it('calls onOpenSignal from the room actions menu', async () => {
    const { props } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Raise a signal' }))
    expect(props.onOpenSignal).toHaveBeenCalledTimes(1)
  })

  it('offers Start a call from the room actions menu only when no call is live', async () => {
    const { props } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Start a call' }))
    expect(props.onStartCall).toHaveBeenCalledTimes(1)
  })

  it('hides Start a call from the menu while a call is live', async () => {
    setup({ callActive: true })
    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    expect(screen.queryByRole('menuitem', { name: 'Start a call' })).not.toBeInTheDocument()
  })

  it('does not submit the message when Enter is pressed in the GIF search box', async () => {
    const { props } = setup()
    await userEvent.type(input(), 'hello')
    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Send a GIF' }))
    const search = screen.getByRole('searchbox', { name: 'Search GIFs' })
    await userEvent.type(search, 'puppy{Enter}')
    expect(props.onSend).not.toHaveBeenCalled()
    expect(search).toHaveValue('puppy')
  })

  it('rejects an unsupported image with an error via onError', async () => {
    const { container, props } = setup()
    const file = new File(['x'], 'bad.txt', { type: 'text/plain' })
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement | null
    expect(fileInput).not.toBeNull()
    fireEvent.change(fileInput as HTMLInputElement, { target: { files: [file] } })
    await waitFor(() =>
      expect(props.onError).toHaveBeenCalledWith('Only JPG, PNG, WebP and GIF images are supported.'),
    )
  })

  it('clears the input synchronously on send, before the request resolves', async () => {
    let resolveSend!: () => void
    const gated = new Promise<void>((resolve) => {
      resolveSend = resolve
    })
    const { props } = setup({ onSend: vi.fn().mockReturnValue(gated) })
    await userEvent.type(input(), 'hello there')
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }))
    await waitFor(() => expect(props.onSend).toHaveBeenCalledWith('hello there'))
    expect(input()).toHaveValue('')
    expect(props.onError).toHaveBeenCalledWith(null)
    resolveSend()
    await waitFor(() => expect(gated).resolves.toBeUndefined())
  })

  it('blocks a second submit while the first send is still in flight', async () => {
    let resolveSend!: () => void
    const gated = new Promise<void>((resolve) => {
      resolveSend = resolve
    })
    const { props } = setup({ onSend: vi.fn().mockReturnValue(gated) })
    await userEvent.type(input(), 'hello there')
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }))
    await waitFor(() => expect(props.onSend).toHaveBeenCalledTimes(1))
    // New text typed mid-flight re-enables the button, so only the
    // in-flight guard can block the resubmit. Without it this second send
    // would go through because the pending prop has not flipped yet.
    await userEvent.type(input(), 'second message')
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }))
    await userEvent.keyboard('{Enter}')
    expect(props.onSend).toHaveBeenCalledTimes(1)
    expect(input()).toHaveValue('second message')
    resolveSend()
    await waitFor(() => expect(gated).resolves.toBeUndefined())
    expect(input()).toHaveValue('second message')
  })

  it('restores the draft when the send fails so the message can be retried', async () => {
    const { props } = setup({ onSend: vi.fn().mockRejectedValueOnce(new Error('nope')) })
    await userEvent.type(input(), 'hello there')
    await userEvent.click(screen.getByRole('button', { name: 'Send message' }))
    await waitFor(() => expect(props.onError).toHaveBeenCalled())
    expect(input()).toHaveValue('hello there')
  })

  it('shows the replying banner with the target and cancels it', async () => {
    const { props } = setup({
      replyTo: { id: 'm1', authorName: 'Alice Blue', preview: 'Hello world' },
    })
    await waitFor(() => expect(screen.getByText('Replying to Alice Blue')).toBeInTheDocument())
    expect(screen.getByText('Hello world')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel reply' }))
    expect(props.onCancelReply).toHaveBeenCalledTimes(1)
  })
})

vi.mock('./VoiceRecorder', () => ({
  VoiceRecorder: ({
    onSend,
    onCancel,
    onError,
    sending,
  }: {
    onSend: (draft: {
      blob: Blob
      mime: string
      ext: string
      durationSec: number
      waveform: number[]
    }) => Promise<void>
    onCancel: () => void
    onError: (message: string | null) => void
    sending: boolean
  }) => (
    <div data-testid="voice-recorder">
      <span data-testid="voice-sending">{sending ? 'sending' : 'idle'}</span>
      <button
        type="button"
        onClick={() =>
          void onSend({
            blob: new Blob(['voice'], { type: 'audio/mp4' }),
            mime: 'audio/mp4',
            ext: 'm4a',
            durationSec: 3,
            waveform: [0.5],
          })
        }
      >
        Send draft
      </button>
      <button type="button" onClick={onCancel}>
        Cancel draft
      </button>
      <button type="button" onClick={() => onError('voice failed')}>
        Fail draft
      </button>
    </div>
  ),
}))

async function openVoiceRecorder() {
  await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
  await userEvent.click(screen.getByRole('menuitem', { name: 'Record Audio' }))
}

describe('Composer keyboard and errors', () => {
  it('does not send on Shift+Enter', async () => {
    const { props } = setup()
    await userEvent.type(input(), 'line one')
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}')
    expect(props.onSend).not.toHaveBeenCalled()
    expect(input()).toHaveValue('line one\n')
  })

  it('renders the error banner passed in from the room', () => {
    setup({ error: 'Could not send your message. Try again.' })
    expect(screen.getByRole('alert')).toHaveTextContent('Could not send your message. Try again.')
  })

  it('disables send and shows the spinner while pending', () => {
    setup({ pending: true })
    fireEvent.change(input(), { target: { value: 'hello' } })
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled()
  })

  it('closes the room actions menu on Escape', async () => {
    setup()
    const trigger = screen.getByRole('button', { name: 'Room actions' })
    await userEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard('{Escape}')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu', { name: 'Room actions' })).not.toBeInTheDocument()
  })

  it('disables the room actions trigger while a signal is being raised', () => {
    setup({ raisePending: true })
    expect(screen.getByRole('button', { name: 'Room actions' })).toBeDisabled()
  })
})

describe('Composer images', () => {
  it('sends a supported image through onSendImage', async () => {
    const { container, props } = setup()
    const file = new File(['x'], 'photo.png', { type: 'image/png' })
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [file] },
    })
    await waitFor(() => expect(props.onSendImage).toHaveBeenCalledWith(file))
    expect(props.onError).toHaveBeenCalledWith(null)
  })

  it('rejects an image over 5 MB', async () => {
    const { container, props } = setup()
    const file = new File(['x'], 'huge.png', { type: 'image/png' })
    Object.defineProperty(file, 'size', { value: 5 * 1024 * 1024 + 1 })
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [file] },
    })
    await waitFor(() =>
      expect(props.onError).toHaveBeenCalledWith('Images must be 5 MB or smaller.'),
    )
    expect(props.onSendImage).not.toHaveBeenCalled()
  })

  it('reports an image upload failure with the underlying message', async () => {
    const onSendImage = vi.fn().mockRejectedValue(new Error('disk full'))
    const { container, props } = setup({ onSendImage })
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })] },
    })
    await waitFor(() => expect(props.onError).toHaveBeenCalledWith('disk full'))
  })

  it('opens the GIF picker from the room actions menu', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    await userEvent.click(screen.getByRole('menuitem', { name: 'Send a GIF' }))
    expect(screen.getByRole('searchbox', { name: 'Search GIFs' })).toBeInTheDocument()
    expect(screen.getByText('No trending GIFs available.')).toBeInTheDocument()
  })
})

describe('Composer voice notes', () => {
  it('opens the recorder and hides the text input row', async () => {
    setup()
    await openVoiceRecorder()
    expect(screen.getByTestId('voice-recorder')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Send message' })).not.toBeInTheDocument()
  })

  it('sends the recorded draft and closes the recorder', async () => {
    const { props } = setup()
    await openVoiceRecorder()
    await userEvent.click(screen.getByRole('button', { name: 'Send draft' }))

    await waitFor(() => expect(props.onSendVoice).toHaveBeenCalledTimes(1))
    expect(props.onSendVoice.mock.calls[0][0]).toEqual(
      expect.objectContaining({ mime: 'audio/mp4', ext: 'm4a', durationSec: 3 }),
    )
    await waitFor(() => expect(screen.queryByTestId('voice-recorder')).not.toBeInTheDocument())
  })

  it('keeps the recorder open and reports a failed voice send', async () => {
    const onSendVoice = vi.fn().mockRejectedValue(new Error('voice failed'))
    const { props } = setup({ onSendVoice })
    await openVoiceRecorder()
    await userEvent.click(screen.getByRole('button', { name: 'Send draft' }))

    await waitFor(() => expect(props.onError).toHaveBeenCalledWith('voice failed'))
    expect(screen.getByTestId('voice-recorder')).toBeInTheDocument()
    expect(screen.getByTestId('voice-sending')).toHaveTextContent('idle')
  })

  it('cancels recording back to the text composer', async () => {
    setup()
    await openVoiceRecorder()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel draft' }))
    expect(screen.queryByTestId('voice-recorder')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Send message' })).toBeInTheDocument()
  })

  it('disables Record Audio while a send is pending', async () => {
    setup({ pending: true })
    await userEvent.click(screen.getByRole('button', { name: 'Room actions' }))
    expect(screen.getByRole('menuitem', { name: 'Record Audio' })).toBeDisabled()
  })

  it('forwards recorder errors and can return to the composer', async () => {
    const { props } = setup()
    await openVoiceRecorder()
    await userEvent.click(screen.getByRole('button', { name: 'Fail draft' }))
    expect(props.onError).toHaveBeenCalledWith('voice failed')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel draft' }))
    expect(screen.queryByTestId('voice-recorder')).not.toBeInTheDocument()
  })
})