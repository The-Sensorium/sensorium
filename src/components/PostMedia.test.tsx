import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { PostMedia } from './PostMedia'

vi.mock('../features/posts', () => ({ usePostImageUrl: vi.fn() }))

import { usePostImageUrl } from '../features/posts'

describe('PostMedia', () => {
  it('renders nothing without media by default', () => {
    vi.mocked(usePostImageUrl).mockReturnValue({ data: undefined } as never)
    const { container } = render(<PostMedia imageUrl={null} gifUrl={null} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing without media in compact mode', () => {
    vi.mocked(usePostImageUrl).mockReturnValue({ data: undefined } as never)
    const { container } = render(<PostMedia imageUrl={null} gifUrl={null} compact />)
    expect(container).toBeEmptyDOMElement()
  })

  it('renders the image instead of the placeholder when media exists', () => {
    vi.mocked(usePostImageUrl).mockReturnValue({ data: undefined } as never)
    render(<PostMedia gifUrl="https://cdn/g.gif" alt="Shared media" compact />)
    expect(screen.getByAltText('Shared media')).toBeInTheDocument()
    expect(screen.queryByText('No image')).not.toBeInTheDocument()
  })

  it('holds the feed frame while the signed URL loads', () => {
    vi.mocked(usePostImageUrl).mockReturnValue({ data: undefined, isFetched: false, isPaused: false } as never)
    render(<PostMedia imageUrl="c1/a.png" compact />)
    expect(screen.getByTestId('post-media-placeholder')).toBeInTheDocument()
  })

  it('drops the placeholder once the URL lookup settles without a result', () => {
    vi.mocked(usePostImageUrl).mockReturnValue({ data: undefined, isFetched: true, isPaused: false } as never)
    const { container } = render(<PostMedia imageUrl="c1/a.png" compact />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows feed media whole inside a fixed 16:9 frame', () => {
    vi.mocked(usePostImageUrl).mockReturnValue({ data: 'https://cdn/a.png' } as never)
    render(<PostMedia imageUrl="c1/a.png" alt="Shared media" compact />)
    const img = screen.getByAltText('Shared media')
    expect(img.className).toContain('object-contain')
    expect(img.parentElement?.className).toContain('aspect-video')
    expect(screen.queryByText('Full image')).not.toBeInTheDocument()
  })

  it('offers the full image when the post page crops a tall source', () => {
    vi.mocked(usePostImageUrl).mockReturnValue({ data: 'https://cdn/a.png' } as never)
    render(<PostMedia imageUrl="c1/a.png" alt="Shared media" />)
    const img = screen.getByAltText('Shared media')
    Object.defineProperty(img, 'naturalWidth', { value: 900 })
    Object.defineProperty(img, 'naturalHeight', { value: 2000 })
    fireEvent.load(img)
    expect(screen.getByText('Full image')).toBeInTheDocument()
  })
})
