import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StepCustomization } from './step-customization'
import { EMPTY_DRAFT, type OnboardingDraft } from './draft'

const hooks = vi.hoisted(() => ({
  avatarThumb: { data: 'blob:thumb' as string | null },
  prepareVariants: vi.fn(),
  uploadPair: vi.fn(),
  deleteObjects: vi.fn(),
}))

vi.mock('../../features/avatars', () => ({
  useAvatarThumbUrl: () => hooks.avatarThumb,
  uploadAvatarPair: hooks.uploadPair,
  deleteAvatarObjects: hooks.deleteObjects,
}))
vi.mock('../../lib/image', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/image')>()
  return { ...actual, prepareAvatarVariants: hooks.prepareVariants }
})
vi.mock('../../components/AvatarCropModal', () => ({
  AvatarCropModal: ({
    open,
    imageSrc,
    fileName,
    onClose,
    onCropped,
  }: {
    open: boolean
    imageSrc: string | null
    fileName: string
    onClose: () => void
    onCropped: (file: File) => void
  }) =>
    open ? (
      <div data-e2e="crop-modal">
        <p>
          crop {fileName} {imageSrc}
        </p>
        <button type="button" onClick={onClose}>
          close crop
        </button>
        <button
          type="button"
          onClick={() => onCropped(new File(['x'], 'cropped.jpg', { type: 'image/jpeg' }))}
        >
          use crop
        </button>
      </div>
    ) : null,
}))

const createObjectURL = vi.fn(() => 'blob:local')
const revokeObjectURL = vi.fn()

function draft(overrides: Partial<OnboardingDraft> = {}): OnboardingDraft {
  return { ...EMPTY_DRAFT, ...overrides }
}

function renderStep(overrides: Partial<OnboardingDraft> = {}, patch = vi.fn()) {
  const view = render(<StepCustomization userId="u1" draft={draft(overrides)} patch={patch} />)
  return { ...view, patch }
}

function fileInput(container: HTMLElement): HTMLInputElement {
  return container.querySelector('input[type="file"]') as HTMLInputElement
}

function variants() {
  const full = new File(['full'], 'avatar_full.webp', { type: 'image/webp' })
  const thumb = new File(['thumb'], 'avatar_thumb.webp', { type: 'image/webp' })
  return { full, thumb }
}

beforeEach(() => {
  hooks.avatarThumb = { data: 'blob:thumb' }
  hooks.prepareVariants.mockReset()
  hooks.prepareVariants.mockResolvedValue(variants())
  hooks.uploadPair.mockReset()
  hooks.uploadPair.mockResolvedValue({ fullPath: 'u1/avatar_full.webp', thumbPath: 'u1/thumb.webp' })
  hooks.deleteObjects.mockReset()
  hooks.deleteObjects.mockResolvedValue(undefined)
  createObjectURL.mockClear()
  revokeObjectURL.mockClear()
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL })
})

describe('StepCustomization avatar', () => {
  it('starts with the upload placeholder and no remove control', () => {
    renderStep()

    expect(screen.getByRole('heading', { name: 'Make it yours' })).toBeVisible()
    expect(screen.getByText('Upload photo')).toBeVisible()
    expect(screen.queryByRole('img', { name: 'Your profile photo' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Remove photo' })).toBeNull()
  })

  it('shows an existing avatar and removes it', () => {
    const patch = vi.fn()
    renderStep(
      { avatarUrl: 'u1/avatar.jpg', avatarThumbUrl: 'u1/thumb.jpg' },
      patch,
    )

    expect(screen.getByRole('img', { name: 'Your profile photo' })).toHaveAttribute(
      'src',
      'blob:thumb',
    )
    expect(screen.getByText('Change photo')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
    expect(hooks.deleteObjects).toHaveBeenCalledWith('u1/avatar.jpg', 'u1/thumb.jpg')
    expect(patch).toHaveBeenCalledWith({ photo: null, avatarUrl: null, avatarThumbUrl: null })
  })

  it('rejects an unsupported file type', () => {
    const { container } = renderStep()
    const file = new File(['x'], 'notes.txt', { type: 'text/plain' })

    fireEvent.change(fileInput(container), { target: { files: [file] } })

    expect(screen.getByText('Please choose a JPG, PNG, WebP, or GIF image.')).toBeVisible()
    expect(createObjectURL).not.toHaveBeenCalled()
  })

  it('rejects a HEIC photo', () => {
    const { container } = renderStep()
    const file = new File(['x'], 'photo.heic', { type: 'image/heic' })

    fireEvent.change(fileInput(container), { target: { files: [file] } })
    expect(
      screen.getByText('Please choose a JPG, PNG, WebP, or GIF image (HEIC is not supported yet).'),
    ).toBeVisible()
  })

  it('opens the cropper for a non-GIF image and revokes the object URL on close', () => {
    const { container } = renderStep()
    const file = new File(['x'], 'photo.jpg', { type: 'image/jpeg' })

    fireEvent.change(fileInput(container), { target: { files: [file] } })

    expect(createObjectURL).toHaveBeenCalledWith(file)
    expect(screen.getByText(/crop photo.jpg blob:local/)).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'close crop' }))
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:local')
    expect(screen.queryByText(/crop photo.jpg/)).toBeNull()
  })

  it('uploads both variants after cropping and patches the draft', async () => {
    const patch = vi.fn()
    const { container } = renderStep({}, patch)
    const file = new File(['x'], 'photo.jpg', { type: 'image/jpeg' })

    fireEvent.change(fileInput(container), { target: { files: [file] } })
    fireEvent.click(screen.getByRole('button', { name: 'use crop' }))

    await waitFor(() => {
      expect(patch).toHaveBeenCalledWith({
        photo: expect.any(File),
        avatarUrl: 'u1/avatar_full.webp',
        avatarThumbUrl: 'u1/thumb.webp',
      })
    })
    const prepared = hooks.prepareVariants.mock.calls[0]?.[0] as File
    expect(prepared.name).toBe('cropped.jpg')
    const expected = await hooks.prepareVariants.mock.results[0]!.value
    expect(hooks.uploadPair).toHaveBeenCalledWith('u1', expected.full, expected.thumb)
    expect(hooks.deleteObjects).toHaveBeenCalledWith(null, null)
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:local')
  })

  it('uploads a GIF directly without cropping', async () => {
    const patch = vi.fn()
    const { container } = renderStep({}, patch)
    const gif = new File(['gif'], 'party.gif', { type: 'image/gif' })

    fireEvent.change(fileInput(container), { target: { files: [gif] } })

    expect(screen.queryByText(/crop party.gif/)).toBeNull()
    await waitFor(() => {
      expect(hooks.uploadPair).toHaveBeenCalledTimes(1)
    })
    expect(patch).toHaveBeenCalledWith(
      expect.objectContaining({ avatarUrl: 'u1/avatar_full.webp' }),
    )
  })

  it('shows a fallback upload error', async () => {
    const patch = vi.fn()
    hooks.prepareVariants.mockRejectedValue(new Error('prepare failed'))
    const { container } = renderStep({}, patch)
    const gif = new File(['gif'], 'party.gif', { type: 'image/gif' })

    fireEvent.change(fileInput(container), { target: { files: [gif] } })

    expect(await screen.findByText('prepare failed')).toBeVisible()
    expect(patch).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('Uploading')).toBeNull()
  })

  it('deletes the freshly uploaded objects if patching the draft fails', async () => {
    const patch = vi.fn(() => {
      throw new Error('patch failed')
    })
    const { container } = renderStep({ avatarUrl: 'u1/old.jpg' }, patch)
    const gif = new File(['gif'], 'party.gif', { type: 'image/gif' })

    fireEvent.change(fileInput(container), { target: { files: [gif] } })

    expect(await screen.findByText('patch failed')).toBeVisible()
    expect(hooks.deleteObjects).toHaveBeenCalledWith(
      'u1/avatar_full.webp',
      'u1/thumb.webp',
    )
  })

  it('shows the spinner while the upload is in flight', async () => {
    let resolveVariants: (value: ReturnType<typeof variants>) => void = () => {}
    hooks.prepareVariants.mockReturnValue(
      new Promise((resolve) => {
        resolveVariants = resolve
      }),
    )
    const patch = vi.fn()
    const { container } = renderStep({}, patch)
    const gif = new File(['gif'], 'party.gif', { type: 'image/gif' })

    fireEvent.change(fileInput(container), { target: { files: [gif] } })
    expect(await screen.findByLabelText('Uploading')).toBeVisible()

    resolveVariants(variants())
    await waitFor(() => {
      expect(patch).toHaveBeenCalledTimes(1)
    })
    expect(screen.queryByLabelText('Uploading')).toBeNull()
  })
})

describe('StepCustomization bio', () => {
  it('updates the bio and shows the character count', () => {
    const patch = vi.fn()
    renderStep({ bio: 'Hello' }, patch)

    const textarea = screen.getByPlaceholderText(
      'A few sentences so your cluster knows who you are.',
    )
    expect(textarea).toHaveValue('Hello')
    expect(textarea).toHaveAttribute('maxlength', '500')
    expect(screen.getByText('5/500')).toBeVisible()

    fireEvent.change(textarea, { target: { value: 'Hello there' } })
    expect(patch).toHaveBeenCalledWith({ bio: 'Hello there' })
  })
})
