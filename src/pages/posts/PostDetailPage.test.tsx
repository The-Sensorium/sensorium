import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { PostDetailPage } from './PostDetailPage'
import type { Post, PostComment, PostLike } from '../../features/posts'

interface MemberRow {
  id: string
  display_name: string | null
  avatar_url: string | null
  avatar_thumb_url?: string | null
}

interface MuteRow {
  muted_user_id: string
}

const hooks = vi.hoisted(() => ({
  auth: { state: 'signedIn', userId: 'u1' } as { state: string; userId?: string },
  post: { data: null as unknown, isLoading: false, isError: false },
  likes: { data: [] as unknown[] },
  comments: { data: [] as unknown[] },
  members: { data: [] as unknown[] },
  toggle: { mutateAsync: vi.fn() },
  mutes: { data: [] as unknown[], isLoading: false },
  goBack: vi.fn(),
  setSearchParams: vi.fn(),
  searchParams: new URLSearchParams(),
  channel: vi.fn(),
}))

vi.mock('react-router', () => ({
  useParams: () => ({ postId: 'p1' }),
  useSearchParams: () => [hooks.searchParams, hooks.setSearchParams],
}))
vi.mock('../../lib/use-back-or', () => ({ useBackOr: () => hooks.goBack }))
vi.mock('../../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../../app/auth-context', () => ({ useAuth: () => hooks.auth }))
vi.mock('../../features/matching', () => ({
  useClusterMembers: () => hooks.members,
}))
vi.mock('../../features/posts', () => ({
  usePost: () => hooks.post,
  usePostLikes: () => hooks.likes,
  usePostComments: () => hooks.comments,
  useTogglePostLike: () => hooks.toggle,
}))
vi.mock('../../features/realtime', () => ({ useClusterChannel: hooks.channel }))
vi.mock('../../features/moderation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../features/moderation')>()
  return { ...actual, useMyMutes: () => hooks.mutes }
})
vi.mock('../../components/PostCard', () => ({
  PostCard: (props: {
    post: Post
    clusterId: string
    author: MemberRow | undefined
    likeCount: number
    likedByMe: boolean
    commentCount: number
    onLike: (postId: string) => void
    onDeleted?: () => void
  }) => (
    <div data-testid="post-card">
      <span data-testid="card-content">{props.post.content}</span>
      <span data-testid="card-author">{props.author?.display_name ?? 'Member'}</span>
      <span data-testid="card-cluster">{props.clusterId}</span>
      <span data-testid="card-likes">{props.likeCount}</span>
      <span data-testid="card-liked">{String(props.likedByMe)}</span>
      <span data-testid="card-comments">{props.commentCount}</span>
      <button type="button" onClick={() => props.onLike(props.post.id)}>
        like
      </button>
      {props.onDeleted && (
        <button type="button" onClick={props.onDeleted}>
          deleted
        </button>
      )}
    </div>
  ),
}))
vi.mock('../../components/CommentThread', () => ({
  CommentThread: (props: {
    clusterId: string
    postId: string
    members: MemberRow[]
    comments: PostComment[]
    selfAvatar: { display_name: string }
    deepLinkCommentId?: string | null
    onDeepLinkHandled?: (commentId: string) => void
  }) => (
    <div data-testid="comment-thread" data-deep-link={props.deepLinkCommentId ?? ''}>
      <span data-testid="thread-cluster">{props.clusterId}</span>
      <span data-testid="thread-post">{props.postId}</span>
      <span data-testid="thread-self">{props.selfAvatar.display_name}</span>
      <span data-testid="thread-members">{props.members.length}</span>
      <span data-testid="thread-comments">{props.comments.length}</span>
      <button type="button" onClick={() => props.onDeepLinkHandled?.('cm1')}>
        handle deep link
      </button>
    </div>
  ),
}))

function makePost(overrides: Partial<Post> = {}): Post {
  return {
    id: 'p1',
    cluster_id: 'c1',
    author_id: 'u1',
    content: 'Hello from the detail page',
    title: null,
    image_url: null,
    gif_url: null,
    edited_at: null,
    deleted_at: null,
    moderation_status: 'approved',
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  }
}

function makeLike(overrides: Partial<PostLike>): PostLike {
  return {
    cluster_id: 'c1',
    liked_at: '2026-01-01T00:00:00Z',
    post_id: 'p1',
    user_id: 'u1',
    ...overrides,
  }
}

function makeComment(overrides: Partial<PostComment>): PostComment {
  return {
    id: 'cm1',
    cluster_id: 'c1',
    post_id: 'p1',
    author_id: 'u2',
    content: 'A comment',
    title: null,
    image_url: null,
    gif_url: null,
    edited_at: null,
    deleted_at: null,
    moderation_status: 'approved',
    parent_comment_id: null,
    created_at: '2026-01-01T00:00:00Z',
    ...overrides,
  } as PostComment
}

const members: MemberRow[] = [
  { id: 'u1', display_name: 'Rio', avatar_url: null, avatar_thumb_url: null },
  { id: 'u2', display_name: 'Sam', avatar_url: null, avatar_thumb_url: null },
]

beforeEach(() => {
  hooks.auth = { state: 'signedIn', userId: 'u1' }
  hooks.post.data = makePost()
  hooks.post.isLoading = false
  hooks.post.isError = false
  hooks.likes.data = []
  hooks.comments.data = []
  hooks.members.data = members
  hooks.toggle.mutateAsync.mockReset()
  hooks.toggle.mutateAsync.mockResolvedValue(undefined)
  hooks.mutes.data = []
  hooks.mutes.isLoading = false
  hooks.goBack.mockClear()
  hooks.setSearchParams.mockClear()
  hooks.searchParams = new URLSearchParams()
  hooks.channel.mockClear()
})

describe('PostDetailPage states', () => {
  it('shows a local Back control while the post loads', () => {
    hooks.post.data = null
    hooks.post.isLoading = true
    render(<PostDetailPage />)

    expect(screen.getByText(/Loading/)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: /Back/ }))
    expect(hooks.goBack).toHaveBeenCalledTimes(1)
  })

  it('shows the loading state while mutes resolve', () => {
    hooks.mutes.isLoading = true
    render(<PostDetailPage />)

    expect(screen.getByText(/Loading/)).toBeVisible()
    expect(screen.queryByTestId('post-card')).not.toBeInTheDocument()
  })

  it('shows the unavailable notice when the post is missing or hidden', () => {
    hooks.post.data = null
    render(<PostDetailPage />)

    expect(screen.getByText(/isn.t available to you/)).toBeVisible()
    expect(screen.queryByTestId('post-card')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Back/ }))
    expect(hooks.goBack).toHaveBeenCalledTimes(1)
  })

  it('renders the card with filtered like and comment counts', () => {
    hooks.likes.data = [
      makeLike({ post_id: 'p1', user_id: 'u1' }),
      makeLike({ post_id: 'p1', user_id: 'u2' }),
      makeLike({ post_id: 'p2', user_id: 'u1' }),
    ]
    hooks.comments.data = [makeComment({ id: 'cm1' }), makeComment({ id: 'cm2' })]
    render(<PostDetailPage />)

    expect(screen.getByTestId('card-content')).toHaveTextContent('Hello from the detail page')
    expect(screen.getByTestId('card-author')).toHaveTextContent('Rio')
    expect(screen.getByTestId('card-cluster')).toHaveTextContent('c1')
    expect(screen.getByTestId('card-likes')).toHaveTextContent('2')
    expect(screen.getByTestId('card-liked')).toHaveTextContent('true')
    expect(screen.getByTestId('card-comments')).toHaveTextContent('2')
    expect(hooks.channel).toHaveBeenCalledWith('c1')
  })

  it('passes the post, cluster and member list to the comment thread', () => {
    hooks.comments.data = [makeComment({ id: 'cm1' })]
    render(<PostDetailPage />)

    expect(screen.getByTestId('thread-post')).toHaveTextContent('p1')
    expect(screen.getByTestId('thread-cluster')).toHaveTextContent('c1')
    expect(screen.getByTestId('thread-self')).toHaveTextContent('Rio')
    expect(screen.getByTestId('thread-members')).toHaveTextContent('2')
    expect(screen.getByTestId('thread-comments')).toHaveTextContent('1')
  })

  it('falls back to Member when the signed-in user is not in the member list', () => {
    hooks.members.data = []
    render(<PostDetailPage />)

    expect(screen.getByTestId('card-author')).toHaveTextContent('Member')
    expect(screen.getByTestId('thread-self')).toHaveTextContent('Member')
  })

  it('never marks the post as liked for a signed-out viewer', () => {
    hooks.auth = { state: 'signedOut' }
    hooks.likes.data = [makeLike({ post_id: 'p1', user_id: 'u1' })]
    render(<PostDetailPage />)

    expect(screen.getByTestId('card-likes')).toHaveTextContent('1')
    expect(screen.getByTestId('card-liked')).toHaveTextContent('false')
  })

  it('toggles the like through the mutation with the post id', () => {
    render(<PostDetailPage />)

    fireEvent.click(screen.getByRole('button', { name: 'like' }))
    expect(hooks.toggle.mutateAsync).toHaveBeenCalledWith('p1')
  })

  it('routes a deleted post back through the back handler', () => {
    render(<PostDetailPage />)

    fireEvent.click(screen.getByRole('button', { name: 'deleted' }))
    expect(hooks.goBack).toHaveBeenCalledTimes(1)
  })
})

describe('PostDetailPage muted author', () => {
  it('hides the card behind a placeholder and reveals it on Show', () => {
    hooks.mutes.data = [{ muted_user_id: 'u1' } satisfies MuteRow]
    render(<PostDetailPage />)

    expect(screen.getByText(/Muted post from Rio/)).toBeVisible()
    expect(screen.queryByTestId('post-card')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Show muted post' }))
    expect(screen.getByTestId('post-card')).toBeVisible()
    expect(screen.getByText(/Showing muted post from Rio/)).toBeVisible()
  })

  it('hides the revealed card again from the hide bar', () => {
    hooks.mutes.data = [{ muted_user_id: 'u1' } satisfies MuteRow]
    render(<PostDetailPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Show muted post' }))
    expect(screen.getByTestId('post-card')).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Hide muted post' }))
    expect(screen.queryByTestId('post-card')).not.toBeInTheDocument()
    expect(screen.getByText(/Muted post from Rio/)).toBeVisible()
  })
})

describe('PostDetailPage comment deep link', () => {
  it('passes the comment param to the thread and clears it once handled', () => {
    hooks.searchParams = new URLSearchParams('comment=cm9')
    render(<PostDetailPage />)

    expect(screen.getByTestId('comment-thread')).toHaveAttribute('data-deep-link', 'cm9')

    fireEvent.click(screen.getByRole('button', { name: 'handle deep link' }))
    expect(hooks.setSearchParams).toHaveBeenCalledTimes(1)

    const [updater, options] = hooks.setSearchParams.mock.calls[0] as [
      (prev: URLSearchParams) => URLSearchParams,
      { replace: boolean },
    ]
    expect(options).toEqual({ replace: true })
    const next = updater(new URLSearchParams('comment=cm9&other=1'))
    expect(next.get('comment')).toBeNull()
    expect(next.get('other')).toBe('1')
  })
})
