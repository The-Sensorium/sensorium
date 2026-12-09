import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { PostCard } from './PostCard'
import type { Post } from '../features/posts'

vi.mock('../features/posts', () => ({
  useEditPost: vi.fn(),
  useDeletePost: vi.fn(),
  usePostImageUrl: vi.fn(),
}))
const avatarHook = vi.hoisted(() => vi.fn())
vi.mock('../features/avatars', () => ({
  useAvatarUrl: avatarHook,
  useAvatarThumbUrl: avatarHook,
  useAvatarFullUrl: avatarHook,
  avatarThumbFor: (s: string | null | undefined) => s ?? null,
  avatarFullFor: (s: string | null | undefined) => s ?? null,
}))
vi.mock('../app/auth-context', () => ({ useAuth: vi.fn() }))
vi.mock('./ReportModal', () => ({
  ReportModal: ({ open }: { open: boolean }) =>
    open ? <div data-testid="report-modal">Report</div> : null,
}))
vi.mock('./PostMedia', () => ({
  PostMedia: ({ compact }: { compact?: boolean }) => (
    <img data-testid="post-media" data-compact={compact ? 'true' : 'false'} alt="media" />
  ),
}))

import { useAuth } from '../app/auth-context'
import { useAvatarUrl } from '../features/avatars'
import { useDeletePost, useEditPost } from '../features/posts'

const editMutate = vi.fn().mockResolvedValue(undefined)
const deleteMutate = vi.fn().mockResolvedValue(undefined)

function fixture(overrides: Partial<Post> = {}): Post {
  return {
    id: 'p1',
    cluster_id: 'c1',
    author_id: 'u1',
    content: 'Hello world',
    image_url: null,
    gif_url: null,
    edited_at: null,
    deleted_at: null,
    moderation_status: 'approved',
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function setup(overrides: Partial<Post> = {}) {
  const post = fixture(overrides)
  vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
  vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
  vi.mocked(useEditPost).mockReturnValue({
    mutateAsync: editMutate,
    isPending: false,
  } as never)
  vi.mocked(useDeletePost).mockReturnValue({
    mutateAsync: deleteMutate,
    isPending: false,
  } as never)
  const onLike = vi.fn()
  render(
    <MemoryRouter>
      <PostCard
        post={post}
        clusterId="c1"
        author={{ id: post.author_id, display_name: 'Rio', avatar_url: null }}
        likeCount={3}
        likedByMe
        commentCount={2}
        onLike={onLike}
      />
    </MemoryRouter>,
  )
  return { onLike, post }
}

describe('PostCard', () => {
  beforeEach(() => {
    editMutate.mockClear()
    deleteMutate.mockClear()
  })

  it('renders the author, content and comment count', () => {
    setup()
    expect(screen.getByText('Rio')).toBeInTheDocument()
    expect(screen.getByText('Hello world')).toBeInTheDocument()
    expect(screen.getByText('Comment · 2')).toBeInTheDocument()
  })

  it('shows the cluster name when provided', () => {
    const post = fixture()
    vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
    vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
    vi.mocked(useEditPost).mockReturnValue({ mutateAsync: editMutate, isPending: false } as never)
    vi.mocked(useDeletePost).mockReturnValue({ mutateAsync: deleteMutate, isPending: false } as never)
    render(
      <MemoryRouter>
        <PostCard
          post={post}
          clusterId="c1"
          clusterName="Aurora"
          author={{ id: post.author_id, display_name: 'Rio', avatar_url: null }}
          likeCount={0}
          likedByMe={false}
          commentCount={0}
          onLike={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(screen.getByText(/Aurora/)).toBeInTheDocument()
  })

  it('renders a compact preview with constrained media and clamped content', () => {
    const post = fixture({ content: 'Hello world' })
    vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
    vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
    vi.mocked(useEditPost).mockReturnValue({ mutateAsync: editMutate, isPending: false } as never)
    vi.mocked(useDeletePost).mockReturnValue({ mutateAsync: deleteMutate, isPending: false } as never)
    render(
      <MemoryRouter>
        <PostCard
          post={post}
          clusterId="c1"
          clusterName="Aurora"
          compact
          author={{ id: post.author_id, display_name: 'Rio', avatar_url: null }}
          likeCount={3}
          likedByMe={false}
          commentCount={2}
          onLike={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(screen.getByText('Rio')).toBeInTheDocument()
    expect(screen.getByText('Aurora')).toBeInTheDocument()
    expect(screen.getByText('Hello world').closest('p')).toHaveClass('line-clamp-5')
    expect(screen.getByTestId('post-media')).toHaveAttribute('data-compact', 'true')
    expect(screen.getByRole('link', { name: /Rio/ }).getAttribute('href')).toBe('/posts/p1')
  })

  it('hides the body in compact mode when the post has an image', () => {
    const post = fixture({ title: 'Sunset', content: 'A long body that should be hidden', image_url: 'c1/p.png' })
    vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
    vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
    vi.mocked(useEditPost).mockReturnValue({ mutateAsync: editMutate, isPending: false } as never)
    vi.mocked(useDeletePost).mockReturnValue({ mutateAsync: deleteMutate, isPending: false } as never)
    render(
      <MemoryRouter>
        <PostCard
          post={post}
          clusterId="c1"
          compact
          author={{ id: post.author_id, display_name: 'Rio', avatar_url: null }}
          likeCount={0}
          likedByMe={false}
          commentCount={0}
          onLike={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(screen.getByText('Sunset')).toBeInTheDocument()
    expect(screen.queryByText('A long body that should be hidden')).not.toBeInTheDocument()
    expect(screen.queryByText('more')).not.toBeInTheDocument()
  })

  it('keeps the full body on the detail page when the post has an image', () => {
    setup({ title: 'Sunset', content: 'Full body stays visible', image_url: 'c1/p.png' })
    expect(screen.getByText('Full body stays visible')).toBeInTheDocument()
  })

  it('shows no more cue in compact mode when the body fits', () => {
    const post = fixture({ content: 'Short body' })
    vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
    vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
    vi.mocked(useEditPost).mockReturnValue({ mutateAsync: editMutate, isPending: false } as never)
    vi.mocked(useDeletePost).mockReturnValue({ mutateAsync: deleteMutate, isPending: false } as never)
    render(
      <MemoryRouter>
        <PostCard
          post={post}
          clusterId="c1"
          compact
          author={{ id: post.author_id, display_name: 'Rio', avatar_url: null }}
          likeCount={0}
          likedByMe={false}
          commentCount={0}
          onLike={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(screen.getByText('Short body').closest('p')).toHaveClass('line-clamp-5')
    expect(screen.queryByText('more')).not.toBeInTheDocument()
  })

  it('ends an overflowing compact body with an inline more cue', () => {
    const post = fixture({ content: 'A very long body that overflows' })
    vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
    vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
    vi.mocked(useEditPost).mockReturnValue({ mutateAsync: editMutate, isPending: false } as never)
    vi.mocked(useDeletePost).mockReturnValue({ mutateAsync: deleteMutate, isPending: false } as never)
    render(
      <MemoryRouter initialEntries={['/posts']}>
        <PostCard
          post={post}
          clusterId="c1"
          compact
          author={{ id: post.author_id, display_name: 'Rio', avatar_url: null }}
          likeCount={0}
          likedByMe={false}
          commentCount={0}
          onLike={vi.fn()}
        />
      </MemoryRouter>,
    )
    const body = screen.getByText('A very long body that overflows').closest('p')!
    Object.defineProperty(body, 'scrollHeight', { value: 200, configurable: true })
    Object.defineProperty(body, 'clientHeight', { value: 120, configurable: true })
    fireEvent(window, new Event('resize'))
    expect(screen.getByText('more')).toBeInTheDocument()
  })

  it('keeps natural height in compact mode without pinning the engagement row', () => {
    const post = fixture({ content: 'Hello world' })
    vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
    vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
    vi.mocked(useEditPost).mockReturnValue({ mutateAsync: editMutate, isPending: false } as never)
    vi.mocked(useDeletePost).mockReturnValue({ mutateAsync: deleteMutate, isPending: false } as never)
    const { container } = render(
      <MemoryRouter>
        <PostCard
          post={post}
          clusterId="c1"
          compact
          author={{ id: post.author_id, display_name: 'Rio', avatar_url: null }}
          likeCount={0}
          likedByMe={false}
          commentCount={0}
          onLike={vi.fn()}
        />
      </MemoryRouter>,
    )
    expect(container.querySelector('article')).not.toHaveClass('h-full')
    expect(screen.getByRole('button', { name: 'Like post, 0' }).parentElement).not.toHaveClass('mt-auto')
  })

  it('uses full media by default', () => {
    setup()
    expect(screen.getByTestId('post-media')).toHaveAttribute('data-compact', 'false')
  })

  it('shows the (you) marker for the author’s own post', () => {
    setup()
    expect(screen.getByText('(you)')).toBeInTheDocument()
  })

  it('shows the heart count and pressed state', () => {
    setup()
    expect(screen.getByText('Like · 3')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Like post, 3', pressed: true })).toBeInTheDocument()
  })

  it('invokes onLike when the heart is clicked', () => {
    const { onLike } = setup()
    fireEvent.click(screen.getByRole('button', { pressed: true }))
    expect(onLike).toHaveBeenCalledWith('p1')
  })

  it('offers Edit and Delete to the author and saves an edit', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Post actions' }))
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Delete' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))
    const input = await screen.findByRole('textbox', { name: 'Edit post' })
    fireEvent.change(input, { target: { value: 'Updated' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(editMutate).toHaveBeenCalledWith({ postId: 'p1', content: 'Updated', title: null }),
    )
  })

  it('asks for confirmation before deleting the post', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Post actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    const confirm = await screen.findByRole('dialog', { name: 'Delete post?' })
    expect(deleteMutate).not.toHaveBeenCalled()
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(deleteMutate).toHaveBeenCalledWith('p1'))
  })

  it('cancels the delete confirmation without deleting', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Post actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    const confirm = await screen.findByRole('dialog', { name: 'Delete post?' })
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Delete post?' })).not.toBeInTheDocument())
    expect(deleteMutate).not.toHaveBeenCalled()
  })

  it('offers Report (not Edit/Delete) for another author and opens the report modal', async () => {
    setup({ author_id: 'u9', content: 'other post' })
    fireEvent.click(screen.getByRole('button', { name: 'Post actions' }))
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Report' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Report' }))
    expect(screen.getByTestId('report-modal')).toBeInTheDocument()
  })
})

function prepare(overrides: Partial<Post> = {}) {
  const post = fixture(overrides)
  vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
  vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
  vi.mocked(useEditPost).mockReturnValue({ mutateAsync: editMutate, isPending: false } as never)
  vi.mocked(useDeletePost).mockReturnValue({ mutateAsync: deleteMutate, isPending: false } as never)
  return post
}

function LocationProbe() {
  const location = useLocation()
  return <div data-testid="path">{location.pathname}</div>
}

function renderInRouter(post: Post, extras: { onDeleted?: () => void; likeCount?: number } = {}) {
  return render(
    <MemoryRouter initialEntries={['/feed']}>
      <PostCard
        post={post}
        clusterId="c1"
        author={{ id: post.author_id, display_name: 'Rio', avatar_url: null }}
        likeCount={extras.likeCount ?? 0}
        likedByMe={false}
        commentCount={2}
        onLike={vi.fn()}
        onDeleted={extras.onDeleted}
      />
      <LocationProbe />
    </MemoryRouter>,
  )
}

describe('PostCard menus and errors', () => {
  beforeEach(() => {
    editMutate.mockReset()
    editMutate.mockResolvedValue(undefined)
    deleteMutate.mockReset()
    deleteMutate.mockResolvedValue(undefined)
  })

  it('copies the post link and confirms with a Copied label', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Post actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy link' }))

    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/posts/p1`),
    )
    expect(screen.getByRole('menuitem', { name: 'Copied!' })).toBeInTheDocument()
  })

  it('still confirms the copy when the clipboard API rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'))
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Post actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy link' }))

    expect(await screen.findByRole('menuitem', { name: 'Copied!' })).toBeInTheDocument()
  })

  it('surfaces a delete failure and keeps the confirmation open', async () => {
    deleteMutate.mockRejectedValueOnce(new Error('Cannot delete this post'))
    prepare()
    renderInRouter(fixture())
    fireEvent.click(screen.getByRole('button', { name: 'Post actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    const confirm = await screen.findByRole('dialog', { name: 'Delete post?' })
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }))

    expect(await within(confirm).findByRole('alert')).toHaveTextContent('Cannot delete this post')
    expect(screen.getByRole('dialog', { name: 'Delete post?' })).toBeInTheDocument()
  })

  it('calls onDeleted after a successful delete', async () => {
    const onDeleted = vi.fn()
    const post = prepare()
    renderInRouter(post, { onDeleted })
    fireEvent.click(screen.getByRole('button', { name: 'Post actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }))
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Delete post?' })).getByRole('button', {
        name: 'Delete',
      }),
    )

    await waitFor(() => expect(onDeleted).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('dialog', { name: 'Delete post?' })).not.toBeInTheDocument()
  })

  it('surfaces an edit failure and keeps the editor open', async () => {
    editMutate.mockRejectedValueOnce(new Error('Cannot edit right now'))
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Post actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))
    const editor = await screen.findByRole('dialog', { name: 'Edit post' })
    fireEvent.change(within(editor).getByRole('textbox', { name: 'Edit post' }), {
      target: { value: 'Changed' },
    })
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }))

    expect(await within(editor).findByRole('alert')).toHaveTextContent('Cannot edit right now')
    expect(screen.getByRole('dialog', { name: 'Edit post' })).toBeInTheDocument()
  })

  it('disables Save when the edited body is blank', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Post actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))
    const editor = await screen.findByRole('dialog', { name: 'Edit post' })
    fireEvent.change(within(editor).getByRole('textbox', { name: 'Edit post' }), {
      target: { value: '   ' },
    })

    expect(within(editor).getByRole('button', { name: 'Save' })).toBeDisabled()
    expect(editMutate).not.toHaveBeenCalled()
  })

  it('sends the trimmed body and title when saving an edit', async () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Post actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }))
    const editor = await screen.findByRole('dialog', { name: 'Edit post' })
    fireEvent.change(within(editor).getByRole('textbox', { name: 'Edit post title' }), {
      target: { value: '  New title  ' },
    })
    fireEvent.change(within(editor).getByRole('textbox', { name: 'Edit post' }), {
      target: { value: '  Updated body  ' },
    })
    fireEvent.click(within(editor).getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(editMutate).toHaveBeenCalledWith({
        postId: 'p1',
        content: 'Updated body',
        title: 'New title',
      }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Edit post' })).not.toBeInTheDocument(),
    )
  })

  it('opens the post when the card background is clicked', async () => {
    prepare()
    renderInRouter(fixture())
    fireEvent.click(screen.getByRole('article'))

    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/posts/p1'))
  })

  it('does not navigate when a control inside the card is clicked', async () => {
    prepare()
    renderInRouter(fixture())
    fireEvent.click(screen.getByRole('button', { name: 'Post actions' }))
    expect(screen.getByTestId('path')).toHaveTextContent('/feed')
  })

  it('labels the comment count for assistive tech and shows the edited marker', () => {
    prepare({ edited_at: '2026-01-02T00:00:00Z' })
    renderInRouter(fixture({ edited_at: '2026-01-02T00:00:00Z' }))

    expect(screen.getByLabelText('2 comments')).toBeVisible()
    expect(screen.getByText(/edited/)).toBeVisible()
  })

  it('exposes the exact creation time on the time element', () => {
    prepare()
    const { container } = renderInRouter(fixture())

    expect(container.querySelector('time')).toHaveAttribute('dateTime', '2026-01-01T00:00:00Z')
  })
})
