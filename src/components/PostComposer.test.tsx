import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { PostComposer } from './PostComposer'

vi.mock('../features/posts', () => ({
  useCreatePost: vi.fn(),
  uploadPostImage: vi.fn(),
  POST_CONTENT_MAX: 2000,
  POST_TITLE_MAX: 200,
}))
vi.mock('../pages/cluster/room/GifPicker', () => ({ GifPicker: () => null }))

import { uploadPostImage, useCreatePost } from '../features/posts'

const createMutate = vi.fn().mockResolvedValue('new-id')

function setup() {
  vi.mocked(useCreatePost).mockReturnValue({
    mutateAsync: createMutate,
    isPending: false,
  } as never)
  render(<PostComposer clusterId="c1" />)
}

function openComposer() {
  fireEvent.click(screen.getByRole('button', { name: 'New post' }))
}

describe('PostComposer', () => {
  it('is collapsed to a trigger button until opened', () => {
    setup()
    expect(screen.getByRole('button', { name: 'New post' })).toBeVisible()
    expect(screen.queryByRole('textbox', { name: 'Post title' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: 'New post' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Post' })).not.toBeInTheDocument()
  })

  it('expands to the full composer when the trigger is clicked', () => {
    setup()
    openComposer()
    expect(screen.queryByRole('button', { name: 'New post' })).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'New post' })).toBeVisible()
    expect(screen.getByRole('textbox', { name: 'Post title' })).toBeVisible()
  })

  it('collapses back to the trigger on Cancel and keeps the draft', () => {
    setup()
    openComposer()
    fireEvent.change(screen.getByRole('textbox', { name: 'New post' }), {
      target: { value: 'Half-typed' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('textbox', { name: 'New post' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New post' })).toBeVisible()
    openComposer()
    expect(screen.getByRole('textbox', { name: 'New post' })).toHaveValue('Half-typed')
  })

  it('disables Post until there is content', () => {
    setup()
    openComposer()
    expect(screen.getByRole('button', { name: 'Post' })).toBeDisabled()
  })

  it('posts text content through the create mutation', async () => {
    setup()
    openComposer()
    fireEvent.change(screen.getByRole('textbox', { name: 'New post' }), {
      target: { value: 'Check this out' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Post' }))
    await waitFor(() =>
      expect(createMutate).toHaveBeenCalledWith({
        content: 'Check this out',
        imageUrl: undefined,
        gifUrl: undefined,
        title: null,
      }),
    )
  })

  it('posts an optional title', async () => {
    setup()
    openComposer()
    fireEvent.change(screen.getByRole('textbox', { name: 'Post title' }), {
      target: { value: 'My heading' },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'New post' }), {
      target: { value: 'Body text' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Post' }))
    await waitFor(() =>
      expect(createMutate).toHaveBeenCalledWith(expect.objectContaining({ title: 'My heading' })),
    )
  })
})

function renderComposer(isPending = false, onPosted?: () => void) {
  vi.mocked(useCreatePost).mockReturnValue({
    mutateAsync: createMutate,
    isPending,
  } as never)
  return render(<PostComposer clusterId="c1" onPosted={onPosted} />)
}

function selectFile(container: HTMLElement, file: File) {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement
  Object.defineProperty(input, 'files', { value: [file], configurable: true })
  fireEvent.change(input)
}

function imageFile(name: string, type = 'image/png') {
  return new File(['pixels'], name, { type })
}

describe('PostComposer validation', () => {
  beforeEach(() => {
    createMutate.mockClear()
    vi.mocked(uploadPostImage).mockReset()
    vi.mocked(uploadPostImage).mockResolvedValue('c1/uploaded.png')
  })

  it('caps the title and body with the published limits', () => {
    renderComposer()
    openComposer()

    expect(screen.getByRole('textbox', { name: 'Post title' })).toHaveAttribute('maxlength', '200')
    expect(screen.getByRole('textbox', { name: 'New post' })).toHaveAttribute('maxlength', '2000')
  })

  it('rejects a file that is not an allowed image type', () => {
    const { container } = renderComposer()
    openComposer()
    selectFile(container, new File(['notes'], 'notes.txt', { type: 'text/plain' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Only JPG, PNG, WebP and GIF images are supported.',
    )
    expect(screen.queryByRole('button', { name: 'Remove media' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Post' })).toBeDisabled()
  })

  it('rejects an image larger than 5 MB', () => {
    const { container } = renderComposer()
    openComposer()
    const big = imageFile('huge.png')
    Object.defineProperty(big, 'size', { value: 6 * 1024 * 1024 })
    selectFile(container, big)

    expect(screen.getByRole('alert')).toHaveTextContent('Images must be 5 MB or smaller.')
    expect(screen.queryByRole('button', { name: 'Remove media' })).not.toBeInTheDocument()
  })

  it('attaches and removes an image without posting', () => {
    const { container } = renderComposer()
    openComposer()
    selectFile(container, imageFile('photo.png'))

    expect(screen.getByText('photo.png')).toBeVisible()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Post' })).toBeEnabled()

    fireEvent.click(screen.getByRole('button', { name: 'Remove media' }))
    expect(screen.queryByText('photo.png')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Post' })).toBeDisabled()
    expect(createMutate).not.toHaveBeenCalled()
  })

  it('uploads the image and then creates the post with its path', async () => {
    const onPosted = vi.fn()
    const { container } = renderComposer(false, onPosted)
    openComposer()
    const file = imageFile('photo.png')
    selectFile(container, file)

    fireEvent.click(screen.getByRole('button', { name: 'Post' }))

    await waitFor(() =>
      expect(createMutate).toHaveBeenCalledWith({
        content: null,
        imageUrl: 'c1/uploaded.png',
        title: null,
      }),
    )
    expect(uploadPostImage).toHaveBeenCalledWith('c1', file)
    expect(onPosted).toHaveBeenCalledTimes(1)
    // Success collapses the composer and clears the attachment.
    expect(screen.getByRole('button', { name: 'New post' })).toBeVisible()
  })

  it('shows the failure when the image upload fails before creating', async () => {
    vi.mocked(uploadPostImage).mockRejectedValueOnce(new Error('Upload failed'))
    const { container } = renderComposer()
    openComposer()
    selectFile(container, imageFile('photo.png'))
    fireEvent.click(screen.getByRole('button', { name: 'Post' }))

    // "Upload failed" is an application error, not Safari's "Load failed"; the
    // composer surfaces it instead of masking it with the generic network copy.
    expect(await screen.findByRole('alert')).toHaveTextContent('Upload failed')
    expect(createMutate).not.toHaveBeenCalled()
    expect(screen.getByText('photo.png')).toBeVisible()
  })

  it('keeps the draft and shows the failure message when posting fails', async () => {
    createMutate.mockRejectedValueOnce(new Error('Rate limited'))
    renderComposer()
    openComposer()
    fireEvent.change(screen.getByRole('textbox', { name: 'New post' }), {
      target: { value: 'Still typing' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Post' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Rate limited')
    expect(screen.getByRole('textbox', { name: 'New post' })).toHaveValue('Still typing')
    expect(screen.queryByRole('button', { name: 'New post' })).not.toBeInTheDocument()
  })

  it('disables posting and cancelling while the mutation is pending', () => {
    renderComposer(true)
    openComposer()
    fireEvent.change(screen.getByRole('textbox', { name: 'New post' }), {
      target: { value: 'Waiting' },
    })

    expect(screen.getByRole('button', { name: 'Posting...' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })

  it('toggles the GIF picker and dismisses it on an outside click', () => {
    renderComposer()
    openComposer()
    const gif = screen.getByRole('button', { name: 'Add a GIF' })

    fireEvent.click(gif)
    expect(gif).toHaveAttribute('aria-expanded', 'true')

    fireEvent.click(document.body)
    expect(gif).toHaveAttribute('aria-expanded', 'false')
  })
})
