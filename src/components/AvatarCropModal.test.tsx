import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { AvatarCropModal } from './AvatarCropModal'
import { cropAvatarImage } from '../lib/image'

const crop = vi.hoisted(() => ({ onComplete: null as null | ((area: unknown, pixels: unknown) => void) }))

vi.mock('./Modal', () => ({
  Modal: ({ open, title, children }: { open: boolean; title: string; children: ReactNode }) =>
    open ? (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ) : null,
}))
vi.mock('react-easy-crop', () => ({
  default: (props: { onCropComplete: (area: unknown, pixels: unknown) => void }) => {
    crop.onComplete = props.onCropComplete
    return null
  },
}))
vi.mock('../lib/image', () => ({ cropAvatarImage: vi.fn() }))

const cropMock = vi.mocked(cropAvatarImage)

const pixels = { x: 1, y: 2, width: 100, height: 100 }

function setup(overrides: Partial<Parameters<typeof AvatarCropModal>[0]> = {}) {
  const props = {
    open: true,
    imageSrc: 'blob:photo',
    fileName: 'photo.png',
    onClose: vi.fn(),
    onCropped: vi.fn(),
    ...overrides,
  }
  render(<AvatarCropModal {...props} />)
  return props
}

describe('AvatarCropModal', () => {
  beforeEach(() => {
    crop.onComplete = null
    cropMock.mockReset()
  })

  it('renders nothing while closed', () => {
    setup({ open: false })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('keeps Use photo disabled until the crop area is known', () => {
    setup()
    expect(screen.getByRole('button', { name: 'Use photo' })).toBeDisabled()
  })

  it('crops with the reported pixels and returns the file', async () => {
    const file = new File(['x'], 'avatar.png', { type: 'image/png' })
    cropMock.mockResolvedValue(file)
    const props = setup()
    act(() => crop.onComplete?.({}, pixels))

    const usePhoto = screen.getByRole('button', { name: 'Use photo' })
    expect(usePhoto).toBeEnabled()
    fireEvent.click(usePhoto)

    await waitFor(() => expect(props.onCropped).toHaveBeenCalledWith(file))
    expect(cropMock).toHaveBeenCalledWith('blob:photo', pixels, 'photo.png')
  })

  it('shows a friendly error when cropping fails', async () => {
    cropMock.mockRejectedValue(new Error('crop blew up'))
    setup()
    act(() => crop.onComplete?.({}, pixels))
    fireEvent.click(screen.getByRole('button', { name: 'Use photo' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('crop blew up')
  })

  it('wires Cancel to onClose', () => {
    const props = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(props.onClose).toHaveBeenCalledTimes(1)
  })
})
