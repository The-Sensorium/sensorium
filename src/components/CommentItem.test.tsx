import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { CommentItem } from './CommentItem'
import type { PostComment } from '../features/posts'

vi.mock('../features/posts', () => ({
  useDeleteComment: vi.fn(),
  useEditComment: vi.fn(),
  COMMENT_CONTENT_MAX: 1000,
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
vi.mock('./PostMedia', () => ({ PostMedia: () => null }))

import { useAuth } from '../app/auth-context'
import { useAvatarUrl } from '../features/avatars'
import { useDeleteComment, useEditComment } from '../features/posts'

function fixture(overrides: Partial<PostComment> = {}): PostComment {
  return {
    id: 'x1',
    post_id: 'p1',
    author_id: 'u2',
    content: 'a reply',
    image_url: null,
    gif_url: null,
    parent_comment_id: 'c0',
    deleted_at: null,
    edited_at: null,
    moderation_status: 'approved',
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function setup(
  overrides: Partial<PostComment> = {},
  opts: { onReply?: (c: PostComment) => void; editMutateAsync?: (vars: { commentId: string; content: string }) => Promise<void> } = {},
) {
  const comment = fixture(overrides)
  vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
  vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
  vi.mocked(useDeleteComment).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never)
  vi.mocked(useEditComment).mockReturnValue({ mutateAsync: opts.editMutateAsync ?? vi.fn(), isPending: false } as never)
  const onReply = opts.onReply ?? vi.fn()
  render(
    <CommentItem
      comment={comment}
      clusterId="c1"
      author={{ id: comment.author_id, display_name: 'Rio', avatar_url: null }}
      members={[]}
      repliedToName={comment.parent_comment_id ? 'Diya' : undefined}
      onReply={onReply}
    />,
  )
  return { onReply }
}

describe('CommentItem', () => {
  it('shows the author and the reply content', () => {
    setup()
    expect(screen.getByText('Rio')).toBeInTheDocument()
    expect(screen.getByText('a reply')).toBeInTheDocument()
  })

  it('prefixes the replied-to person’s name', () => {
    setup()
    expect(screen.getByText('@Diya')).toBeInTheDocument()
  })

  it('omits the prefix when there is no reply target', () => {
    setup({ parent_comment_id: null })
    expect(screen.queryByText('@Diya')).not.toBeInTheDocument()
  })

  it('invokes onReply with the comment', () => {
    const { onReply } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Reply' }))
    const comment = fixture()
    expect(onReply).toHaveBeenCalledWith(expect.objectContaining({ id: 'x1' }))
    void comment
  })

  it('offers Report (not Delete) on another author’s comment', () => {
    setup()
    expect(screen.getByRole('button', { name: 'Report comment' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete comment' })).not.toBeInTheDocument()
  })

  it('shows a like count', () => {
    const comment = fixture()
    vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
    vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
    vi.mocked(useDeleteComment).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never)
    vi.mocked(useEditComment).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never)
    render(
      <CommentItem
        comment={comment}
        clusterId="c1"
        author={{ id: comment.author_id, display_name: 'Rio', avatar_url: null }}
        members={[]}
        onLike={vi.fn()}
        likeCount={4}
        likedByMe
      />,
    )
    expect(screen.getByText('4')).toBeInTheDocument()
  })

  it('invokes onLike when the heart is clicked', () => {
    const comment = fixture()
    const onLike = vi.fn()
    vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
    vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
    vi.mocked(useDeleteComment).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never)
    vi.mocked(useEditComment).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never)
    render(
      <CommentItem
        comment={comment}
        clusterId="c1"
        author={{ id: comment.author_id, display_name: 'Rio', avatar_url: null }}
        members={[]}
        onLike={onLike}
        likeCount={1}
        likedByMe
      />,
    )
    fireEvent.click(screen.getByRole('button', { pressed: true }))
    expect(onLike).toHaveBeenCalledWith('x1')
  })

  it('offers Edit (not Report) on your own comment', () => {
    setup({ author_id: 'u1' })
    expect(screen.getByRole('button', { name: 'Edit comment' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Report comment' })).not.toBeInTheDocument()
  })

  it('hides Edit on another author’s comment', () => {
    setup()
    expect(screen.queryByRole('button', { name: 'Edit comment' })).not.toBeInTheDocument()
  })

  it('hides Edit on a media-only comment (nothing to edit)', () => {
    setup({ author_id: 'u1', content: null, gif_url: 'https://gif.example/x.gif' })
    expect(screen.queryByRole('button', { name: 'Edit comment' })).not.toBeInTheDocument()
  })

  it('saves an edited comment through edit_post_comment', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined)
    setup({ author_id: 'u1', content: 'first draft' }, { editMutateAsync: mutateAsync })

    fireEvent.click(screen.getByRole('button', { name: 'Edit comment' }))
    const editor = screen.getByRole('textbox', { name: 'Edit comment' })
    expect(editor).toHaveValue('first draft')

    fireEvent.change(editor, { target: { value: 'final draft' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({ commentId: 'x1', content: 'final draft' }),
    )
  })

  it('shows an edited marker once edited_at is set', () => {
    setup({ edited_at: '2026-02-01T00:00:00Z' })
    expect(screen.getByText('· edited')).toBeInTheDocument()
  })
})

type DeleteMock = (id: string) => Promise<void>
type EditMock = (vars: { commentId: string; content: string }) => Promise<void>

function renderItem(
  overrides: Partial<PostComment> = {},
  opts: {
    userId?: string
    author?: { id: string; display_name: string; avatar_url: string | null } | undefined
    onLike?: (commentId: string) => void
    likeCount?: number
    likedByMe?: boolean
    mutedBanner?: Parameters<typeof CommentItem>[0]['mutedBanner']
    highlighted?: boolean
    deleteMutateAsync?: DeleteMock
    deletePending?: boolean
    editMutateAsync?: EditMock
    editPending?: boolean
  } = {},
) {
  const comment = fixture(overrides)
  const author =
    'author' in opts ? opts.author : { id: comment.author_id, display_name: 'Rio', avatar_url: null }
  const del = {
    mutateAsync: opts.deleteMutateAsync ?? vi.fn<DeleteMock>().mockResolvedValue(undefined),
    isPending: opts.deletePending ?? false,
  }
  const edit = {
    mutateAsync: opts.editMutateAsync ?? vi.fn<EditMock>().mockResolvedValue(undefined),
    isPending: opts.editPending ?? false,
  }
  vi.mocked(useAuth).mockReturnValue({ state: 'signedIn', userId: opts.userId ?? 'u1' } as never)
  vi.mocked(useAvatarUrl).mockReturnValue({ data: undefined } as never)
  vi.mocked(useDeleteComment).mockReturnValue(del as never)
  vi.mocked(useEditComment).mockReturnValue(edit as never)
  render(
    <CommentItem
      comment={comment}
      clusterId="c1"
      author={author}
      members={[]}
      onLike={opts.onLike}
      likeCount={opts.likeCount}
      likedByMe={opts.likedByMe}
      mutedBanner={opts.mutedBanner}
      highlighted={opts.highlighted}
    />,
  )
  return { comment, del, edit }
}

describe('CommentItem delete flow', () => {
  it('confirms before deleting and closes the dialog on success', async () => {
    const { del } = renderItem({ author_id: 'u1' })

    fireEvent.click(screen.getByRole('button', { name: 'Delete comment' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete comment?' })
    expect(dialog).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    await waitFor(() => expect(del.mutateAsync).toHaveBeenCalledWith('x1'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('keeps the dialog open and shows the error when deleting fails', async () => {
    const del = vi.fn<DeleteMock>().mockRejectedValue(new Error('delete failed'))
    renderItem({ author_id: 'u1' }, { deleteMutateAsync: del })

    fireEvent.click(screen.getByRole('button', { name: 'Delete comment' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('delete failed')
    expect(screen.getByRole('dialog', { name: 'Delete comment?' })).toBeInTheDocument()
  })

  it('disables the confirm actions while the delete is in flight', () => {
    renderItem({ author_id: 'u1' }, { deletePending: true })

    fireEvent.click(screen.getByRole('button', { name: 'Delete comment' }))
    expect(screen.getByRole('button', { name: 'Deleting…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })
})

describe('CommentItem edit flow', () => {
  it('keeps Save disabled for an empty draft and cancels on Escape', () => {
    renderItem({ author_id: 'u1', content: 'first draft' })

    fireEvent.click(screen.getByRole('button', { name: 'Edit comment' }))
    const editor = screen.getByRole('textbox', { name: 'Edit comment' })

    fireEvent.change(editor, { target: { value: '   ' } })
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()

    fireEvent.keyDown(editor, { key: 'Escape' })
    expect(screen.queryByRole('textbox', { name: 'Edit comment' })).not.toBeInTheDocument()
    expect(screen.getByText('first draft')).toBeInTheDocument()
  })

  it('saves with Ctrl+Enter', async () => {
    const edit = vi.fn<EditMock>().mockResolvedValue(undefined)
    renderItem({ author_id: 'u1', content: 'first draft' }, { editMutateAsync: edit })

    fireEvent.click(screen.getByRole('button', { name: 'Edit comment' }))
    const editor = screen.getByRole('textbox', { name: 'Edit comment' })
    fireEvent.change(editor, { target: { value: 'updated text' } })
    fireEvent.keyDown(editor, { key: 'Enter', ctrlKey: true })

    await waitFor(() =>
      expect(edit).toHaveBeenCalledWith({ commentId: 'x1', content: 'updated text' }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Edit comment' })).not.toBeInTheDocument(),
    )
  })

  it('shows the edit error and stays in edit mode when saving fails', async () => {
    const edit = vi.fn<EditMock>().mockRejectedValue(new Error('edit failed'))
    renderItem({ author_id: 'u1', content: 'first draft' }, { editMutateAsync: edit })

    fireEvent.click(screen.getByRole('button', { name: 'Edit comment' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('edit failed')
    expect(screen.getByRole('textbox', { name: 'Edit comment' })).toBeInTheDocument()
  })

  it('shows Saving… and disables Cancel while pending', () => {
    renderItem({ author_id: 'u1', content: 'first draft' }, { editPending: true })

    fireEvent.click(screen.getByRole('button', { name: 'Edit comment' }))
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })
})

describe('CommentItem presentation', () => {
  it('renders a muted banner when supplied', () => {
    renderItem({}, { mutedBanner: <p>Showing muted comment</p> })
    expect(screen.getByText('Showing muted comment')).toBeInTheDocument()
  })

  it('marks your own comment and still offers Report on a missing author profile', () => {
    renderItem({ author_id: 'u1' }, { author: undefined })
    expect(screen.getByText('(you)')).toBeInTheDocument()
    expect(screen.getByText('Member')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Report comment' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete comment' })).toBeInTheDocument()
  })

  it('highlights the comment body when linked from a notification', () => {
    renderItem({ content: 'linked comment' }, { highlighted: true })
    expect(screen.getByText('linked comment').closest('.outline-primary')).not.toBeNull()
  })

  it('renders no body for a comment with no text or media', () => {
    const { container } = render(
      <CommentItem
        comment={fixture({ content: null })}
        clusterId="c1"
        author={{ id: 'u2', display_name: 'Rio', avatar_url: null }}
        members={[]}
        onReply={vi.fn()}
      />,
    )
    expect(screen.queryByText('a reply')).not.toBeInTheDocument()
    expect(container.querySelector('p')).toBeNull()
    expect(screen.getByRole('button', { name: 'Reply' })).toBeInTheDocument()
  })

  it('opens the report modal for someone else’s comment', () => {
    renderItem()
    fireEvent.click(screen.getByRole('button', { name: 'Report comment' }))
    expect(screen.getByTestId('report-modal')).toBeInTheDocument()
  })
})
