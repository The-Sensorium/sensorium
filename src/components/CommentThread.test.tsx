import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { CommentThread } from './CommentThread'
import type { PostComment } from '../features/posts'

vi.mock('../app/auth-context', () => ({ useAuth: vi.fn() }))
const avatarHook = vi.hoisted(() => vi.fn())
vi.mock('../features/avatars', () => ({
  useAvatarUrl: avatarHook,
  useAvatarThumbUrl: avatarHook,
  useAvatarFullUrl: avatarHook,
  avatarThumbFor: (s: string | null | undefined) => s ?? null,
  avatarFullFor: (s: string | null | undefined) => s ?? null,
}))
vi.mock('../features/posts', () => ({
  usePostCommentLikes: vi.fn(),
  useCreateComment: vi.fn(),
  useToggleCommentLike: vi.fn(),
  useDeleteComment: vi.fn(),
  useEditComment: vi.fn(),
  uploadPostImage: vi.fn(),
  COMMENT_CONTENT_MAX: 500,
}))
vi.mock('../features/moderation', () => ({
  isMutedAuthor: () => false,
  mutedIds: () => new Set<string>(),
  toggleRevealedId: (prev: Set<string>, id: string) => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  },
  useMyMutes: vi.fn(),
}))
vi.mock('./ReportModal', () => ({
  ReportModal: () => null,
}))
vi.mock('./PostMedia', () => ({ PostMedia: () => null }))
vi.mock('../pages/cluster/room/GifPicker', () => ({ GifPicker: () => null }))

import { useAuth } from '../app/auth-context'
import { useAvatarUrl } from '../features/avatars'
import { usePostCommentLikes, useCreateComment, useDeleteComment, useEditComment, useToggleCommentLike } from '../features/posts'
import { useMyMutes } from '../features/moderation'

function commentFixture(overrides: Partial<PostComment> = {}): PostComment {
  return {
    id: 'c1',
    post_id: 'p1',
    author_id: 'u2',
    content: 'top comment',
    image_url: null,
    gif_url: null,
    parent_comment_id: null,
    deleted_at: null,
    moderation_status: 'approved',
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

const MENTION_MEMBERS = [
  { id: 'u1', display_name: 'Titan', avatar_url: null },
  { id: 'u2', display_name: 'Page', avatar_url: null },
]

function setup(comments: PostComment[], deepLinkCommentId?: string, onDeepLinkHandled?: (id: string) => void) {
  vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
  vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
  vi.mocked(useCreateComment).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never)
  vi.mocked(useToggleCommentLike).mockReturnValue({ mutateAsync: vi.fn() } as never)
  vi.mocked(useDeleteComment).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never)
  vi.mocked(useEditComment).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never)
  vi.mocked(usePostCommentLikes).mockReturnValue({ data: [] } as never)
  vi.mocked(useMyMutes).mockReturnValue({ data: [], isLoading: false } as never)
  const members = new Map([
    ['u1', { id: 'u1', display_name: 'Titan', avatar_url: null }],
    ['u2', { id: 'u2', display_name: 'Page', avatar_url: null }],
  ])
  return render(
    <MemoryRouter>
      <CommentThread
        clusterId="cl1"
        postId="p1"
        comments={comments}
        memberById={members as never}
        members={MENTION_MEMBERS}
        selfAvatar={{ display_name: 'Titan', avatar_url: null }}
        deepLinkCommentId={deepLinkCommentId}
        onDeepLinkHandled={onDeepLinkHandled}
      />
    </MemoryRouter>,
  )
}

describe('CommentThread reply placement', () => {
  it('renders the composer at the top when not replying', () => {
    setup([commentFixture()])
    const heading = screen.getByText(/Comments \(1\)/)
    const composer = screen.getByRole('combobox', { name: 'Add a comment' })
    expect(heading.compareDocumentPosition(composer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText(/Replying to/)).not.toBeInTheDocument()
  })

  it('moves the composer inline below the reply target when Reply is clicked', () => {
    const top = commentFixture({ id: 'c1', content: 'top comment' })
    const reply = commentFixture({ id: 'c2', content: 'nested reply', parent_comment_id: 'c1' })
    setup([top, reply])

    fireEvent.click(screen.getAllByRole('button', { name: 'Reply' })[0])
    expect(screen.getByText(/Replying to/)).toBeInTheDocument()

    const composer = screen.getByRole('combobox', { name: 'Add a comment' })
    const topContent = screen.getByText('top comment')
    const nestedContent = screen.getByText('nested reply')
    expect(topContent.compareDocumentPosition(composer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(composer.compareDocumentPosition(nestedContent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('places the composer directly below a nested reply when replying to it', () => {
    const top = commentFixture({ id: 'c1', content: 'top comment' })
    const r1 = commentFixture({ id: 'c2', content: 'first reply', parent_comment_id: 'c1' })
    const r2 = commentFixture({ id: 'c3', content: 'second reply', parent_comment_id: 'c1' })
    setup([top, r1, r2])

    const replyButtons = screen.getAllByRole('button', { name: 'Reply' })
    fireEvent.click(replyButtons[1])

    const composer = screen.getByRole('combobox', { name: 'Add a comment' })
    const first = screen.getByText('first reply')
    const second = screen.getByText('second reply')
    expect(first.compareDocumentPosition(composer) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(composer.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('CommentThread deep link', () => {
  it('anchors and highlights only the linked comment body', () => {
    const top = commentFixture({ id: 'c1', content: 'top comment' })
    const reply = commentFixture({ id: 'c2', content: 'nested reply', parent_comment_id: 'c1' })
    setup([top, reply], 'c2')
    const row = document.getElementById('comment-c2')
    expect(row).not.toBeNull()
    expect(row!.className).not.toContain('outline-primary')
    expect(row!.querySelector('.outline-primary')).not.toBeNull()
  })

  it('shows a fallback when the linked comment is missing', () => {
    setup([commentFixture({ id: 'c1' })], 'gone')
    expect(screen.getByText(/no longer available/)).toBeInTheDocument()
  })

  it('reports back once handled so the parent can clear the param', () => {
    const onHandled = vi.fn()
    setup([commentFixture({ id: 'c1' })], 'c1', onHandled)
    expect(onHandled).toHaveBeenCalledWith('c1')
  })

  it('fires again when a different comment is linked afterwards', () => {
    const top = commentFixture({ id: 'c1', content: 'top comment' })
    const reply = commentFixture({ id: 'c2', content: 'nested reply', parent_comment_id: 'c1' })
    const view = setup([top, reply], 'c1')
    expect(document.getElementById('comment-c1')!.querySelector('.outline-primary')).not.toBeNull()
    view.rerender(
      <MemoryRouter>
        <CommentThread
          clusterId="cl1"
          postId="p1"
          comments={[top, reply]}
          memberById={
            new Map([
              ['u1', { id: 'u1', display_name: 'Titan', avatar_url: null }],
              ['u2', { id: 'u2', display_name: 'Page', avatar_url: null }],
            ]) as never
          }
          members={MENTION_MEMBERS}
          selfAvatar={{ display_name: 'Titan', avatar_url: null }}
          deepLinkCommentId="c2"
        />
      </MemoryRouter>,
    )
    expect(document.getElementById('comment-c1')!.querySelector('.outline-primary')).toBeNull()
    expect(document.getElementById('comment-c2')!.querySelector('.outline-primary')).not.toBeNull()
  })
})

describe('CommentThread mentions', () => {
  it('shows the suggestion listbox while typing @ and inserts the picked member', async () => {
    setup([])
    const textarea = screen.getByRole('combobox', { name: 'Add a comment' })

    await userEvent.type(textarea, 'hey @Pa')
    expect(screen.getByRole('listbox', { name: 'Mention a member' })).toBeInTheDocument()

    await userEvent.click(screen.getByRole('option', { name: 'Page' }))
    await waitFor(() => expect(textarea).toHaveValue('hey @Page '))
    expect(screen.queryByRole('listbox', { name: 'Mention a member' })).not.toBeInTheDocument()
  })

  it('renders a mentioned name in a comment body as a profile link', () => {
    setup([commentFixture({ content: 'hey @Page, look' })])
    const link = screen.getByRole('link', { name: '@Page' })
    expect(link).toHaveAttribute('href', '/profile/u2?cluster=cl1')
  })
})

type CreateArgs = {
  postId: string
  content: string | null
  imageUrl?: string
  gifUrl?: string
  parentCommentId?: string
}

const MEMBER_MAP = new Map([
  ['u1', { id: 'u1', display_name: 'Titan', avatar_url: null }],
  ['u2', { id: 'u2', display_name: 'Page', avatar_url: null }],
])

function threadElement(
  comments: PostComment[],
  opts: { deepLinkCommentId?: string | null; onDeepLinkHandled?: (id: string) => void } = {},
) {
  return (
    <MemoryRouter>
      <CommentThread
        clusterId="cl1"
        postId="p1"
        comments={comments}
        memberById={MEMBER_MAP as never}
        members={MENTION_MEMBERS}
        selfAvatar={{ display_name: 'Titan', avatar_url: null }}
        deepLinkCommentId={opts.deepLinkCommentId}
        onDeepLinkHandled={opts.onDeepLinkHandled}
      />
    </MemoryRouter>
  )
}

function renderThread(
  comments: PostComment[],
  opts: {
    create?: { mutateAsync: (vars: CreateArgs) => Promise<unknown>; isPending?: boolean }
    likes?: { data: { comment_id: string; user_id: string }[]; refetch?: () => void }
    mutesLoading?: boolean
    toggleLike?: (commentId: string) => Promise<void>
  } = {},
) {
  const create = opts.create ?? {
    mutateAsync: vi.fn<(vars: CreateArgs) => Promise<unknown>>().mockResolvedValue('new-id'),
    isPending: false,
  }
  const toggleLike = {
    mutateAsync: opts.toggleLike ?? vi.fn<(id: string) => Promise<void>>().mockResolvedValue(undefined),
  }
  const likes = opts.likes ?? { data: [], refetch: vi.fn() }
  vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
  vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
  vi.mocked(useCreateComment).mockReturnValue(create as never)
  vi.mocked(useToggleCommentLike).mockReturnValue(toggleLike as never)
  vi.mocked(useDeleteComment).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never)
  vi.mocked(useEditComment).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never)
  vi.mocked(usePostCommentLikes).mockReturnValue(likes as never)
  vi.mocked(useMyMutes).mockReturnValue({
    data: [],
    isLoading: opts.mutesLoading ?? false,
  } as never)
  const view = render(threadElement(comments))
  return { ...view, create, toggleLike, likes }
}

const commentInput = () => screen.getByRole('combobox', { name: 'Add a comment' })

describe('CommentThread compose', () => {
  it('posts a trimmed comment and clears the composer', async () => {
    const { create } = renderThread([])
    await userEvent.type(commentInput(), '  hello there  ')
    await userEvent.click(screen.getByRole('button', { name: 'Comment' }))

    await waitFor(() =>
      expect(create.mutateAsync).toHaveBeenCalledWith({
        postId: 'p1',
        content: 'hello there',
        parentCommentId: undefined,
      }),
    )
    expect(commentInput()).toHaveValue('')
  })

  it('keeps the Comment button disabled for whitespace and does not submit on Enter-less form submit', () => {
    const { create } = renderThread([])
    fireEvent.change(commentInput(), { target: { value: '   ' } })
    expect(screen.getByRole('button', { name: 'Comment' })).toBeDisabled()
    fireEvent.submit(commentInput().closest('form') as HTMLFormElement)
    expect(create.mutateAsync).not.toHaveBeenCalled()
  })

  it('does not submit while a comment is already pending', async () => {
    const create = {
      mutateAsync: vi.fn<(vars: CreateArgs) => Promise<unknown>>().mockResolvedValue('id'),
      isPending: true,
    }
    renderThread([], { create })
    fireEvent.change(commentInput(), { target: { value: 'hello' } })
    expect(screen.getByRole('button', { name: 'Comment' })).toBeDisabled()
    fireEvent.submit(commentInput().closest('form') as HTMLFormElement)
    expect(create.mutateAsync).not.toHaveBeenCalled()
  })

  it('keeps the draft and shows the failure message when posting fails', async () => {
    const create = {
      mutateAsync: vi.fn<(vars: CreateArgs) => Promise<unknown>>().mockRejectedValue(new Error('comment failed')),
      isPending: false,
    }
    renderThread([], { create })
    await userEvent.type(commentInput(), 'please keep me')
    await userEvent.click(screen.getByRole('button', { name: 'Comment' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('comment failed')
    expect(commentInput()).toHaveValue('please keep me')
  })

  it('posts a reply against the selected comment', async () => {
    const { create } = renderThread([
      commentFixture({ id: 'c1', content: 'top comment' }),
      commentFixture({ id: 'c2', content: 'other comment' }),
    ])
    fireEvent.click(screen.getAllByRole('button', { name: 'Reply' })[1])
    expect(screen.getByText(/Replying to/)).toHaveTextContent('Page')

    await userEvent.type(commentInput(), 'replying now')
    await userEvent.click(screen.getByRole('button', { name: 'Comment' }))
    await waitFor(() =>
      expect(create.mutateAsync).toHaveBeenCalledWith({
        postId: 'p1',
        content: 'replying now',
        parentCommentId: 'c2',
      }),
    )
    expect(screen.queryByText(/Replying to/)).not.toBeInTheDocument()
  })

  it('cancels a reply and returns to the top composer', async () => {
    renderThread([commentFixture({ id: 'c1' })])
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cancel reply' }))
    expect(screen.queryByText(/Replying to/)).not.toBeInTheDocument()
    expect(commentInput()).toBeInTheDocument()
  })

  it('falls back to a top-level comment when the reply target vanishes', async () => {
    const c1 = commentFixture({ id: 'c1', content: 'top comment' })
    const c2 = commentFixture({ id: 'c2', content: 'goes away' })
    const { create, rerender } = renderThread([c1, c2])

    fireEvent.click(screen.getAllByRole('button', { name: 'Reply' })[1])
    expect(screen.getByText(/Replying to/)).toHaveTextContent('Page')

    rerender(threadElement([c1]))
    expect(await screen.findByRole('alert')).toHaveTextContent(/no longer available/)

    await userEvent.type(commentInput(), 'fallback')
    await userEvent.click(screen.getByRole('button', { name: 'Comment' }))
    await waitFor(() =>
      expect(create.mutateAsync).toHaveBeenCalledWith({
        postId: 'p1',
        content: 'fallback',
        parentCommentId: undefined,
      }),
    )
  })
})

describe('CommentThread media', () => {
  it('rejects an unsupported file type', async () => {
    const { container } = renderThread([])
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['x'], 'notes.txt', { type: 'text/plain' })] } })
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Only JPG, PNG, WebP and GIF images are supported.',
    )
  })

  it('rejects an image larger than 5 MB', async () => {
    const { container } = renderThread([])
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    const file = new File(['x'], 'big.png', { type: 'image/png' })
    Object.defineProperty(file, 'size', { value: 5 * 1024 * 1024 + 1 })
    fireEvent.change(input, { target: { files: [file] } })
    expect(await screen.findByRole('alert')).toHaveTextContent('Images must be 5 MB or smaller.')
  })

  it('uploads a valid image and posts its storage path', async () => {
    const posts = await import('../features/posts')
    const upload = vi.mocked(posts.uploadPostImage)
    upload.mockResolvedValue('cl1/photo.png')
    const { container, create } = renderThread([])
    const file = new File(['x'], 'photo.png', { type: 'image/png' })
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [file] },
    })

    expect(screen.getByText('photo.png')).toBeInTheDocument()
    await userEvent.type(commentInput(), 'with a photo')
    await userEvent.click(screen.getByRole('button', { name: 'Comment' }))

    await waitFor(() => expect(upload).toHaveBeenCalledWith('cl1', file))
    expect(create.mutateAsync).toHaveBeenCalledWith({
      postId: 'p1',
      content: 'with a photo',
      imageUrl: 'cl1/photo.png',
      parentCommentId: undefined,
    })
    await waitFor(() => expect(screen.queryByText('photo.png')).not.toBeInTheDocument())
  })

  it('removes attached media before posting', async () => {
    const { container } = renderThread([])
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: [new File(['x'], 'photo.png', { type: 'image/png' })] },
    })
    expect(screen.getByText('photo.png')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Remove media' }))
    expect(screen.queryByText('photo.png')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Comment' })).toBeDisabled()
  })

  it('toggles the GIF affordance open and closed', async () => {
    renderThread([])
    const gifButton = screen.getByRole('button', { name: 'Add a GIF' })
    expect(gifButton).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(gifButton)
    expect(gifButton).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(document.body)
    await waitFor(() => expect(gifButton).toHaveAttribute('aria-expanded', 'false'))
  })
})

describe('CommentThread mentions by keyboard', () => {
  it('moves through suggestions with the arrow keys and inserts with Enter', async () => {
    renderThread([])
    await userEvent.type(commentInput(), '@')
    const options = screen.getAllByRole('option')
    expect(options[0]).toHaveTextContent('everyone')
    expect(options[0]).toHaveAttribute('aria-selected', 'true')

    await userEvent.keyboard('{ArrowDown}')
    expect(screen.getAllByRole('option')[1]).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Enter}')
    expect(commentInput()).toHaveValue('@Page ')
  })

  it('places the caret after an inserted mention before the next keystroke', async () => {
    renderThread([])
    const box = commentInput() as HTMLTextAreaElement
    fireEvent.change(box, { target: { value: 'hi  there' } })
    box.setSelectionRange(3, 3)
    await userEvent.type(box, '@Pa', { initialSelectionStart: 3, initialSelectionEnd: 3 })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(box).toHaveValue('hi @Page  there')
    // Asserted synchronously: a caret moved in a later frame would land behind
    // anything typed before that frame.
    expect(box.selectionStart).toBe('hi @Page '.length)
    expect(box).toHaveFocus()
  })

  it('inserts the highlighted member on Tab', async () => {
    renderThread([])
    await userEvent.type(commentInput(), 'hi @Pa')
    await userEvent.keyboard('{Tab}')
    expect(commentInput()).toHaveValue('hi @Page ')
  })

  it('closes the suggestion listbox on Escape without inserting', async () => {
    renderThread([])
    await userEvent.type(commentInput(), 'hi @Pa')
    expect(screen.getByRole('listbox', { name: 'Mention a member' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('listbox', { name: 'Mention a member' })).not.toBeInTheDocument()
    expect(commentInput()).toHaveValue('hi @Pa')
  })
})

describe('CommentThread state', () => {
  it('shows a loading row while mutes resolve', () => {
    renderThread([commentFixture()], { mutesLoading: true })
    expect(screen.getByText(/Loading/)).toBeInTheDocument()
    expect(screen.queryByText('top comment')).not.toBeInTheDocument()
  })

  it('toggles a comment like with its id', async () => {
    const toggleLike = vi.fn<(id: string) => Promise<void>>().mockResolvedValue(undefined)
    renderThread([commentFixture({ id: 'c1' })], {
      likes: { data: [{ comment_id: 'c1', user_id: 'u1' }], refetch: vi.fn() },
      toggleLike,
    })
    const heart = screen.getByRole('button', { pressed: true })
    expect(heart).toHaveTextContent('1')
    await userEvent.click(heart)
    await waitFor(() => expect(toggleLike).toHaveBeenCalledWith('c1'))
  })

  it('prefixes a reply to a reply with its author', () => {
    renderThread([
      commentFixture({ id: 'c1', content: 'top comment' }),
      commentFixture({ id: 'c2', content: 'first reply', parent_comment_id: 'c1' }),
      commentFixture({ id: 'c3', content: 'nested reply', parent_comment_id: 'c2' }),
    ])
    expect(screen.getByText('@Page')).toBeInTheDocument()
    expect(screen.getByText(/Comments \(3\)/)).toBeInTheDocument()
  })

  it('renders an orphan reply at top level when its parent is gone', () => {
    renderThread([
      commentFixture({ id: 'c9', content: 'orphan reply', parent_comment_id: 'missing' }),
    ])
    expect(screen.getByText('orphan reply')).toBeInTheDocument()
    expect(screen.getByText('@Member')).toBeInTheDocument()
  })
})
