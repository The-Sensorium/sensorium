// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CommentComposer } from './CommentComposer'

const input = vi.hoisted(() => ({ change: (_text: string) => {} }))
const posts = vi.hoisted(() => ({
  create: vi.fn(async (_comment: unknown) => 'c1'),
  upload: vi.fn(async () => 'posts/p.jpg'),
}))
const pickAttachPhoto = vi.hoisted(() => vi.fn())
const back = vi.hoisted(() => ({ handlers: new Set<() => boolean>() }))

vi.mock('react-native', async () => {
  const dom = await import('../../test/stubs/react-native-dom')
  return {
    ...dom,
    BackHandler: {
      addEventListener: (_event: string, handler: () => boolean) => {
        back.handlers.add(handler)
        return { remove: () => back.handlers.delete(handler) }
      },
    },
    TextInput: (props: { onChangeText: (text: string) => void }) => {
      input.change = props.onChangeText
      return null
    },
  }
})
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react')
  return { useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]) }
})
vi.mock('phosphor-react-native', () => {
  const Icon = () => null
  return {
    ArrowBendUpLeftIcon: Icon, CameraIcon: Icon, CheckIcon: Icon, GifIcon: Icon, ImageSquareIcon: Icon,
    PaperPlaneTiltIcon: Icon, PlusIcon: Icon, XIcon: Icon,
  }
})
vi.mock('./PencilIcon', () => ({ PencilIcon: () => null }))
vi.mock('./CollapsibleChrome', () => ({
  CollapsibleChrome: ({ shown, children }: { shown: boolean; children: React.ReactNode }) => (shown ? children : null),
}))
vi.mock('./GifBadge', () => ({ GifBadge: () => null }))
vi.mock('./room/GifPicker', () => ({ GifPicker: () => 'gif picker' }))
vi.mock('./room/AttachmentPreview', () => ({ AttachmentPreview: () => 'photo attached' }))
vi.mock('./room/MentionSuggestions', () => ({ MentionSuggestions: () => null }))
vi.mock('../features/posts', () => ({
  COMMENT_CONTENT_MAX: 1000,
  uploadPostImage: posts.upload,
  useCreateComment: () => ({ isPending: false, mutateAsync: posts.create }),
  useEditComment: () => ({ isPending: false, mutateAsync: vi.fn() }),
}))
vi.mock('../lib/attach-image', () => ({ canCrop: () => false }))
vi.mock('../lib/crop-session', () => ({ requestCrop: vi.fn() }))
vi.mock('../lib/pick-attach-photo', () => ({ pickAttachPhoto, pickFailedMessage: () => 'Could not pick that image.' }))
vi.mock('../lib/haptics', () => ({ errorHaptic: vi.fn(), successHaptic: vi.fn() }))
vi.mock('../lib/use-theme', () => ({ useTheme: () => ({}) }))

let root: Root
let host: HTMLElement

const render = (overrides: Partial<ComponentProps<typeof CommentComposer>> = {}) =>
  act(async () =>
    root.render(
      <CommentComposer
        clusterId="k" postId="p" comments={[]} replyTo={null} editing={null} members={[]} selfId="me"
        onCancelReply={vi.fn()} onPosted={vi.fn()} {...overrides}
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
  pickAttachPhoto.mockResolvedValue({ uri: 'file:///p.jpg', mime: 'image/jpeg', width: 1, height: 1 })
  host = document.createElement('div')
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

describe('CommentComposer', () => {
  it.each([
    ['Gallery', 'library'],
    ['Camera', 'camera'],
  ])('attaches and sends a photo from %s', async (label, source) => {
    await render()
    expect(row(label)).toBeUndefined()
    await tap('Add a photo')
    await act(async () => row(label)!.click())
    expect(pickAttachPhoto).toHaveBeenCalledWith(source)
    expect(row(label)).toBeUndefined()
    expect(host.textContent).toContain('photo attached')
    await tap('Send comment')
    expect(posts.create).toHaveBeenCalledWith(expect.objectContaining({ postId: 'p', content: null, imageUrl: 'posts/p.jpg' }))
  })

  it('shows either the photo menu or the GIF picker, never both', async () => {
    await render()
    await tap('Add a photo')
    await tap('Add a GIF')
    expect(row('Gallery')).toBeUndefined()
    expect(host.textContent).toContain('gif picker')
    await tap('Add a photo')
    expect(row('Gallery')).toBeDefined()
    expect(host.textContent).not.toContain('gif picker')
  })

  it('closes the menu when typing starts and does not bring it back', async () => {
    await render()
    await tap('Add a photo')
    await type('hi')
    expect(row('Gallery')).toBeUndefined()
    await type('')
    expect(button('Add a photo')).not.toBeNull()
    expect(row('Gallery')).toBeUndefined()
  })

  it('closes the menu for an edit and does not bring it back', async () => {
    await render()
    await tap('Add a photo')
    await render({ editing: { id: 'c1', content: 'old' } })
    expect(row('Gallery')).toBeUndefined()
    expect(button('Add a photo')).toBeNull()
    await render()
    expect(row('Gallery')).toBeUndefined()
  })

  it.each([
    ['photo menu', 'Add a photo'],
    ['GIF picker', 'Add a GIF'],
  ])('closes the %s on Android Back, then leaves Back to the screen', async (_panel, opener) => {
    await render()
    expect(back.handlers.size).toBe(0)
    await tap(opener)
    expect(back.handlers.size).toBe(1)
    let handled = false
    await act(async () => {
      handled = [...back.handlers][0]()
    })
    expect(handled).toBe(true)
    expect(row('Gallery')).toBeUndefined()
    expect(host.textContent).not.toContain('gif picker')
    expect(back.handlers.size).toBe(0)
  })

  it('says why a photo could not be attached', async () => {
    pickAttachPhoto.mockRejectedValue(new Error('Camera access was denied.'))
    await render()
    await tap('Add a photo')
    await act(async () => row('Camera')!.click())
    expect(host.textContent).toContain('Camera access was denied.')
  })
})
