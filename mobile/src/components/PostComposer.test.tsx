// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PostComposer } from './PostComposer'

const pickAttachPhoto = vi.hoisted(() => vi.fn())
const publish = vi.hoisted(() => vi.fn())

vi.mock('react-native', async () => {
  const dom = await import('../../test/stubs/react-native-dom')
  return {
    ...dom,
    Keyboard: { dismiss: () => {} },
    ScrollView: ({ children }: { children?: ReactNode }) => children,
    StyleSheet: { absoluteFill: {} },
  }
})
vi.mock('react-native-keyboard-controller', () => ({
  KeyboardAvoidingView: ({ children }: { children?: ReactNode }) => children,
  useKeyboardState: () => false,
}))
vi.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children?: ReactNode }) => children,
  useSafeAreaInsets: () => ({ bottom: 0 }),
}))
vi.mock('expo-image', () => ({ Image: ({ accessibilityLabel }: { accessibilityLabel: string }) => accessibilityLabel }))
vi.mock('expo-router', () => ({
  router: { canGoBack: () => true, back: vi.fn(), replace: vi.fn() },
  usePreventRemove: () => () => {},
}))
vi.mock('phosphor-react-native', () => {
  const Icon = () => null
  return { CameraIcon: Icon, CropIcon: Icon, ImageSquareIcon: Icon, XIcon: Icon }
})
vi.mock('./room/GifPicker', () => ({ GifPicker: () => 'gif picker' }))
vi.mock('./GifBadge', () => ({ GifBadge: () => null }))
vi.mock('./ConfirmDialog', () => ({ ConfirmDialog: () => null }))
vi.mock('../features/posts', () => ({
  POST_CONTENT_MAX: 2000,
  POST_TITLE_MAX: 100,
  useEditPost: () => ({ isPending: false, mutateAsync: vi.fn() }),
  usePostImageUrl: () => ({ data: null }),
}))
vi.mock('../features/post-publishing', () => ({ usePublishActions: () => ({ publish }) }))
vi.mock('../lib/upload-image', () => ({ newStorageId: () => 'draft' }))
vi.mock('../lib/attach-image', () => ({ canCrop: () => false }))
vi.mock('../lib/crop-session', () => ({ requestCrop: vi.fn() }))
vi.mock('../lib/pick-attach-photo', () => ({ pickAttachPhoto, pickFailedMessage: () => 'Could not pick that image.' }))
vi.mock('../lib/haptics', () => ({ errorHaptic: vi.fn(), lightHaptic: vi.fn(), successHaptic: vi.fn() }))
vi.mock('../lib/use-theme', () => ({ useTheme: () => ({}) }))

const photo = { uri: 'file:///p.jpg', mime: 'image/jpeg', width: 1, height: 1, name: 'p.jpg' }
let root: Root
let host: HTMLElement

const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
const tap = (label: string) => act(async () => button(label)!.click())

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.clearAllMocks()
  pickAttachPhoto.mockResolvedValue(photo)
  host = document.createElement('div')
  root = createRoot(host)
  await act(async () => root.render(<PostComposer clusterId="k" />))
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

describe('PostComposer', () => {
  it.each([
    ['Gallery', 'library'],
    ['Camera', 'camera'],
  ])('attaches and posts a photo straight from %s', async (label, source) => {
    await tap(label)
    expect(pickAttachPhoto).toHaveBeenCalledWith(source)
    expect(host.textContent).toContain('Post image')
    await tap('Post')
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ image: photo, gifUrl: null }))
  })

  it('closes the GIF picker once a photo is attached', async () => {
    await tap('Add a GIF')
    expect(host.textContent).toContain('gif picker')
    await tap('Gallery')
    expect(host.textContent).not.toContain('gif picker')
  })

  it('opens one picker at a time, and again after a cancel or an error', async () => {
    let cancel = (_photo: null) => {}
    pickAttachPhoto.mockReturnValueOnce(new Promise((resolve) => { cancel = resolve }))
    await tap('Gallery')
    await tap('Camera')
    expect(pickAttachPhoto).toHaveBeenCalledTimes(1)
    await act(async () => cancel(null))
    pickAttachPhoto.mockRejectedValueOnce(new Error('Camera access was denied.'))
    await tap('Camera')
    expect(host.textContent).toContain('Camera access was denied.')
    await tap('Gallery')
    expect(pickAttachPhoto).toHaveBeenCalledTimes(3)
    expect(host.textContent).toContain('Post image')
  })
})
