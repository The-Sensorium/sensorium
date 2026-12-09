import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { EvidencePanel } from './EvidencePanel'
import type {
  ModeratedMessageRow,
  ModerationCaseV2Row,
} from '../../../features/admin-moderation'

const hooks = vi.hoisted(() => ({
  hidePost: { mutateAsync: vi.fn(), isPending: false },
  restorePost: { mutateAsync: vi.fn(), isPending: false },
  hideComment: { mutateAsync: vi.fn(), isPending: false },
  restoreComment: { mutateAsync: vi.fn(), isPending: false },
}))

vi.mock('../../../features/posts', () => ({
  usePostImageUrl: () => ({ data: null }),
}))
vi.mock('../../../features/admin-moderation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../features/admin-moderation')>()
  return {
    ...actual,
    useHidePost: () => hooks.hidePost,
    useRestorePost: () => hooks.restorePost,
    useHidePostComment: () => hooks.hideComment,
    useRestorePostComment: () => hooks.restoreComment,
  }
})

function caseRow(overrides: Record<string, unknown> = {}): ModerationCaseV2Row {
  return {
    id: 'r-1',
    reason: 'harassment',
    details: 'Reported details',
    target_kind: 'message',
    status: 'reviewing',
    reporter: { display_name: 'Dana' },
    target_user_id: 'u-1',
    post: null,
    comment: null,
    ...overrides,
  } as unknown as ModerationCaseV2Row
}

function messageRow(overrides: Record<string, unknown> = {}): ModeratedMessageRow {
  return {
    message_id: 'm-1',
    author_id: 'u-1',
    content: 'Reported text',
    image_url: '',
    created_at: '2026-08-01T00:00:00Z',
    ...overrides,
  } as unknown as ModeratedMessageRow
}

function renderPanel(overrides: Partial<Parameters<typeof EvidencePanel>[0]> = {}) {
  const props: Parameters<typeof EvidencePanel>[0] = {
    data: caseRow(),
    msg: null,
    canAct: true,
    canRestore: true,
    busy: false,
    hidePending: false,
    restorePending: false,
    onHide: vi.fn(),
    onRestore: vi.fn(),
    lockedHint: null,
    ...overrides,
  }
  return { ...render(<EvidencePanel {...props} />), props }
}

beforeEach(() => {
  for (const hook of Object.values(hooks)) {
    hook.mutateAsync.mockReset()
    hook.mutateAsync.mockResolvedValue(undefined)
    hook.isPending = false
  }
})

describe('EvidencePanel report context', () => {
  it('renders the reporter words when details exist', () => {
    renderPanel({ data: caseRow({ details: 'A heated exchange' }) })
    expect(screen.getByText('What Dana said')).toBeInTheDocument()
    expect(screen.getByText('A heated exchange')).toBeInTheDocument()
  })

  it('explains a report with no details using the target kind', () => {
    renderPanel({ data: caseRow({ details: null, target_kind: 'post' }) })
    expect(screen.getByText('What was reported')).toBeInTheDocument()
    expect(screen.getByText('Dana reported this post without adding details.')).toBeInTheDocument()
  })

  it('falls back to generic reporter and target labels', () => {
    renderPanel({ data: caseRow({ details: null, target_kind: null, reporter: null }) })
    expect(screen.getByText('The reporter reported this member without adding details.')).toBeInTheDocument()
  })

  it('shows the locked hint only when there is content to moderate', () => {
    const { unmount } = renderPanel({ data: caseRow(), lockedHint: 'Claim the case to hide this content.' })
    expect(screen.queryByText('Claim the case to hide this content.')).not.toBeInTheDocument()
    unmount()

    renderPanel({ data: caseRow(), msg: messageRow(), lockedHint: 'Claim the case to hide this content.' })
    expect(screen.getByText('Claim the case to hide this content.')).toBeInTheDocument()
  })
})

describe('EvidencePanel message', () => {
  it('renders a private chat message and calls hide and restore', () => {
    const { props } = renderPanel({ data: caseRow(), msg: messageRow() })
    expect(screen.getByText('Reported message')).toBeInTheDocument()
    expect(screen.getByText('private chat message')).toBeInTheDocument()
    expect(screen.getByText('Reported text')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Hide message' }))
    expect(props.onHide).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Restore message' }))
    expect(props.onRestore).toHaveBeenCalledTimes(1)
  })

  it('labels a media-only message and hides actions the viewer cannot take', () => {
    renderPanel({ data: caseRow(), msg: messageRow({ content: '' }), canAct: false, canRestore: false })
    expect(screen.getByText('media attachment')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hide message' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore message' })).not.toBeInTheDocument()
  })

  it('shows only restore when the viewer can restore but not act', () => {
    renderPanel({ data: caseRow(), msg: messageRow(), canAct: false, canRestore: true })
    expect(screen.queryByRole('button', { name: 'Hide message' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Restore message' })).toBeInTheDocument()
  })

  it('disables content actions while busy or pending', () => {
    renderPanel({ data: caseRow(), msg: messageRow(), busy: true, hidePending: true, restorePending: true })
    expect(screen.getByRole('button', { name: 'Hide message' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Restore message' })).toBeDisabled()
  })
})

describe('EvidencePanel posts', () => {
  const post = {
    id: 'p-1',
    title: 'A post title',
    content: 'Post body',
    image_path: null,
    gif_url: 'https://example.test/gif.gif',
    author_display_name: 'Rio',
    cluster_name: 'Aurora',
    moderation_status: 'approved',
    deleted_at: null,
  }

  it('renders a reported post and hides it', async () => {
    renderPanel({ data: caseRow({ post }) })
    expect(screen.getByText('Reported post')).toBeInTheDocument()
    expect(screen.getByText('A post title')).toBeInTheDocument()
    expect(screen.getByText('Post body')).toBeInTheDocument()
    expect(screen.getByText('by Rio · Aurora')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Reported post media' })).toHaveAttribute('src', 'https://example.test/gif.gif')

    fireEvent.click(screen.getByRole('button', { name: 'Hide post' }))
    await waitFor(() =>
      expect(hooks.hidePost.mutateAsync).toHaveBeenCalledWith({
        p_post_id: 'p-1',
        p_reason: 'reported content',
        p_report_id: 'r-1',
      }),
    )
  })

  it('offers restore on a hidden post', async () => {
    renderPanel({ data: caseRow({ post: { ...post, moderation_status: 'rejected' } }), canAct: true, canRestore: true })
    expect(screen.getByText('Hidden')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hide post' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Restore post' }))
    await waitFor(() =>
      expect(hooks.restorePost.mutateAsync).toHaveBeenCalledWith({
        p_post_id: 'p-1',
        p_reason: 'false positive review',
        p_report_id: 'r-1',
      }),
    )
  })

  it('flags a deleted post and explains the snapshot', () => {
    renderPanel({ data: caseRow({ post: { ...post, deleted_at: '2026-08-02T00:00:00Z' } }) })
    expect(screen.getByText('Deleted')).toBeInTheDocument()
    expect(screen.getByText(/The author deleted this post/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hide post' })).not.toBeInTheDocument()
  })

  it('surfaces a post action failure', async () => {
    hooks.hidePost.mutateAsync.mockRejectedValue(new Error('report_post_mismatch'))
    renderPanel({ data: caseRow({ post }) })
    fireEvent.click(screen.getByRole('button', { name: 'Hide post' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That action does not match the post reported in this case.',
    )
  })

  it('disables post actions while another content mutation runs', () => {
    hooks.hidePost.isPending = true
    renderPanel({ data: caseRow({ post }) })
    expect(screen.getByRole('button', { name: 'Hide post' })).toBeDisabled()
  })

  it('shows non-standard moderation statuses as written', () => {
    renderPanel({ data: caseRow({ post: { ...post, moderation_status: 'flagged' } }) })
    expect(screen.getByText('flagged')).toBeInTheDocument()
  })
})

describe('EvidencePanel comments', () => {
  const comment = {
    id: 'c-1',
    content: 'Comment body',
    image_path: null,
    gif_url: null,
    author_display_name: 'Nia',
    post_id: 'p-1',
    post_title: 'Parent post',
    post_snippet: null,
    moderation_status: 'approved',
    deleted_at: null,
  }

  it('renders a reported comment with its parent post and hides it', async () => {
    renderPanel({ data: caseRow({ comment }) })
    expect(screen.getByText('Reported comment')).toBeInTheDocument()
    expect(screen.getByText('On post: Parent post')).toBeInTheDocument()
    expect(screen.getByText('Comment body')).toBeInTheDocument()
    expect(screen.getByText('by Nia')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Hide comment' }))
    await waitFor(() =>
      expect(hooks.hideComment.mutateAsync).toHaveBeenCalledWith({
        p_comment_id: 'c-1',
        p_reason: 'reported content',
        p_report_id: 'r-1',
      }),
    )
  })

  it('uses the parent snippet when there is no title', () => {
    renderPanel({ data: caseRow({ comment: { ...comment, post_title: null, post_snippet: 'Snippet text' } }) })
    expect(screen.getByText('On post: Snippet text')).toBeInTheDocument()
  })

  it('offers restore on a hidden comment', async () => {
    renderPanel({ data: caseRow({ comment: { ...comment, moderation_status: 'rejected' } }) })
    expect(screen.getByText('Hidden')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Restore comment' }))
    await waitFor(() =>
      expect(hooks.restoreComment.mutateAsync).toHaveBeenCalledWith({
        p_comment_id: 'c-1',
        p_reason: 'false positive review',
        p_report_id: 'r-1',
      }),
    )
  })

  it('flags a deleted comment without actions', () => {
    renderPanel({ data: caseRow({ comment: { ...comment, deleted_at: '2026-08-02T00:00:00Z' } }) })
    expect(screen.getByText('Deleted')).toBeInTheDocument()
    expect(screen.getByText(/The author deleted this comment/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hide comment' })).not.toBeInTheDocument()
  })
})
