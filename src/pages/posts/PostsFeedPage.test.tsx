import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { PostsFeedPage } from './PostsFeedPage'

const hooks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useMyClusters: vi.fn(),
  useClusterMembers: vi.fn(),
  useClusterPosts: vi.fn(),
  usePostCounts: vi.fn(),
  useMyClusterPostLikes: vi.fn(),
  useTogglePostLike: vi.fn(),
  useLoadEarlierPosts: vi.fn(),
  useClusterChannel: vi.fn(),
  useMyMutes: vi.fn(),
}))

vi.mock('../../app/auth-context', () => ({ useAuth: hooks.useAuth }))
vi.mock('../../features/matching', () => ({
  useMyClusters: hooks.useMyClusters,
  useClusterMembers: hooks.useClusterMembers,
}))
vi.mock('../../features/posts', () => ({
  useClusterPosts: hooks.useClusterPosts,
  usePostCounts: hooks.usePostCounts,
  useMyClusterPostLikes: hooks.useMyClusterPostLikes,
  useTogglePostLike: hooks.useTogglePostLike,
  useLoadEarlierPosts: hooks.useLoadEarlierPosts,
  POSTS_PAGE_SIZE: 30,
  sortPostsForFeed: (posts: unknown[]) => posts,
}))
vi.mock('../../features/posts-badge', () => ({
  useNewPostsCounts: () => ({ data: new Map<string, number>() }),
  useMarkPostsSeen: () => () => {},
}))
vi.mock('../../features/realtime', () => ({ useClusterChannel: hooks.useClusterChannel }))
vi.mock('../../features/moderation', () => ({
  useMyMutes: hooks.useMyMutes,
  mutedIds: () => new Set<string>(),
  isMutedAuthor: () => false,
  toggleRevealedId: (prev: Set<string>) => prev,
}))
vi.mock('../../components/PostComposer', () => ({
  PostComposer: () => <div data-testid="post-composer" />,
}))

const locked = {
  cluster: { id: 'locked1', name: 'Drift', introductions_completed_at: null },
  joinedAt: '2026-01-01T00:00:00Z',
  memberCount: 8,
}
const unlocked = {
  cluster: { id: 'unlocked1', name: 'Aurora', introductions_completed_at: '2026-01-01T00:00:00Z' },
  joinedAt: '2026-01-01T00:00:00Z',
  memberCount: 8,
}

function queryStub(data: unknown) {
  return { data, isLoading: false, isError: false, refetch: vi.fn() }
}

function renderPage() {
  return render(
    <MemoryRouter>
      <PostsFeedPage />
    </MemoryRouter>,
  )
}

describe('PostsFeedPage composer availability', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'u1' })
    hooks.useMyClusters.mockReturnValue(queryStub([locked, unlocked]))
    hooks.useClusterMembers.mockReturnValue(queryStub([]))
    hooks.useClusterPosts.mockReturnValue(queryStub([]))
    hooks.usePostCounts.mockReturnValue(queryStub([]))
    hooks.useMyClusterPostLikes.mockReturnValue(queryStub([]))
    hooks.useTogglePostLike.mockReturnValue({ mutateAsync: vi.fn() })
    hooks.useLoadEarlierPosts.mockReturnValue({ mutate: vi.fn(), isPending: false, data: undefined })
    hooks.useMyMutes.mockReturnValue(queryStub([]))
  })

  it('shows the composer immediately even before introductions are done', () => {
    renderPage()
    expect(screen.getByTestId('post-composer')).toBeInTheDocument()
    expect(screen.queryByText(/Posts unlock after introductions/)).not.toBeInTheDocument()
    expect(screen.getByText('No posts in Drift yet. Share the first one.')).toBeInTheDocument()
  })

  it('shows the composer once another cluster is selected', () => {
    renderPage()
    fireEvent.click(screen.getByRole('tab', { name: 'Aurora' }))
    expect(screen.getByTestId('post-composer')).toBeInTheDocument()
    expect(screen.getByText('No posts in Aurora yet. Share the first one.')).toBeInTheDocument()
    expect(screen.queryByText(/Posts unlock after introductions/)).not.toBeInTheDocument()
  })
})

vi.mock('../../components/PostCard', () => ({
  PostCard: (props: {
    post: { id: string; content: string | null }
    likeCount: number
    likedByMe: boolean
    commentCount: number
    onLike: (postId: string) => void
  }) => (
    <div data-testid={`post-card-${props.post.id}`}>
      <span>{props.post.content}</span>
      <span data-testid={`likes-${props.post.id}`}>{props.likeCount}</span>
      <span data-testid={`liked-${props.post.id}`}>{String(props.likedByMe)}</span>
      <span data-testid={`comments-${props.post.id}`}>{props.commentCount}</span>
      <button type="button" onClick={() => props.onLike(props.post.id)}>
        like {props.post.id}
      </button>
    </div>
  ),
}))

function post(id: string, content = `Post ${id}`) {
  return {
    id,
    content,
    author_id: 'a1',
    cluster_id: 'locked1',
    created_at: '2026-01-01T00:00:00Z',
  }
}

function stub(overrides: Record<string, unknown> = {}) {
  return { data: undefined, isLoading: false, isError: false, isPending: false, refetch: vi.fn(), ...overrides }
}

describe('PostsFeedPage query states', () => {
  let toggle: ReturnType<typeof vi.fn>
  let loadEarlier: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    toggle = vi.fn().mockResolvedValue(undefined)
    loadEarlier = vi.fn()
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'u1' })
    hooks.useMyClusters.mockReturnValue(stub({ data: [locked] }))
    hooks.useClusterMembers.mockReturnValue(stub({ data: [] }))
    hooks.useClusterPosts.mockReturnValue(stub({ data: [] }))
    hooks.usePostCounts.mockReturnValue(stub({ data: [] }))
    hooks.useMyClusterPostLikes.mockReturnValue(stub({ data: [] }))
    hooks.useTogglePostLike.mockReturnValue({ mutateAsync: toggle })
    hooks.useLoadEarlierPosts.mockReturnValue({ mutate: loadEarlier, isPending: false, data: undefined })
    hooks.useMyMutes.mockReturnValue(stub({ data: [] }))
  })

  it('shows the cluster loading state', () => {
    hooks.useMyClusters.mockReturnValue(stub({ isLoading: true }))
    renderPage()

    expect(screen.getByRole('status')).toHaveTextContent(/Loading/)
    expect(screen.queryByTestId('post-composer')).not.toBeInTheDocument()
  })

  it('shows the cluster error and retries the cluster query', () => {
    const refetch = vi.fn()
    hooks.useMyClusters.mockReturnValue(stub({ isError: true, refetch }))
    renderPage()

    expect(screen.getByRole('alert')).toHaveTextContent(/Couldn.t load your clusters/)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('shows the no-cluster empty state', () => {
    hooks.useMyClusters.mockReturnValue(stub({ data: [] }))
    renderPage()

    expect(screen.getByText(/You aren.t in a cluster yet/)).toBeVisible()
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument()
  })

  it('shows the posts skeleton while feed queries are pending', () => {
    hooks.useClusterPosts.mockReturnValue(stub({ data: undefined, isPending: true }))
    renderPage()

    expect(screen.getByRole('status', { name: 'Loading posts' })).toBeInTheDocument()
    expect(screen.queryByTestId('post-card-p1')).not.toBeInTheDocument()
  })

  it('shows the posts error and refetches every feed query on retry', () => {
    const postsRefetch = vi.fn()
    const mutesRefetch = vi.fn()
    const membersRefetch = vi.fn()
    const likesRefetch = vi.fn()
    const countsRefetch = vi.fn()
    hooks.useClusterPosts.mockReturnValue(stub({ isError: true, refetch: postsRefetch }))
    hooks.useMyMutes.mockReturnValue(stub({ data: [], refetch: mutesRefetch }))
    hooks.useClusterMembers.mockReturnValue(stub({ data: [], refetch: membersRefetch }))
    hooks.useMyClusterPostLikes.mockReturnValue(stub({ data: [], refetch: likesRefetch }))
    hooks.usePostCounts.mockReturnValue(stub({ data: [], refetch: countsRefetch }))
    renderPage()

    expect(screen.getByRole('alert')).toHaveTextContent(/Couldn.t load posts/)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(postsRefetch).toHaveBeenCalledTimes(1)
    expect(mutesRefetch).toHaveBeenCalledTimes(1)
    expect(membersRefetch).toHaveBeenCalledTimes(1)
    expect(likesRefetch).toHaveBeenCalledTimes(1)
    expect(countsRefetch).toHaveBeenCalledTimes(1)
  })

  it('treats a mutes error as a posts error', () => {
    hooks.useMyMutes.mockReturnValue(stub({ data: [], isError: true }))
    renderPage()

    expect(screen.getByRole('alert')).toHaveTextContent(/Couldn.t load posts/)
  })
})

describe('PostsFeedPage populated feed', () => {
  let toggle: ReturnType<typeof vi.fn>
  let loadEarlier: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    toggle = vi.fn().mockResolvedValue(undefined)
    loadEarlier = vi.fn()
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'u1' })
    hooks.useMyClusters.mockReturnValue(stub({ data: [locked, unlocked] }))
    hooks.useClusterMembers.mockReturnValue(
      stub({ data: [{ id: 'a1', display_name: 'Rio', avatar_url: null }] }),
    )
    hooks.useClusterPosts.mockReturnValue(stub({ data: [post('p1', 'First post'), post('p2', 'Second post')] }))
    hooks.usePostCounts.mockReturnValue(
      stub({
        data: [
          { post_id: 'p1', likes_count: 4, comments_count: 2 },
          { post_id: 'p2', likes_count: 0, comments_count: 0 },
        ],
      }),
    )
    hooks.useMyClusterPostLikes.mockReturnValue(stub({ data: [{ post_id: 'p1', user_id: 'u1' }] }))
    hooks.useTogglePostLike.mockReturnValue({ mutateAsync: toggle })
    hooks.useLoadEarlierPosts.mockReturnValue({ mutate: loadEarlier, isPending: false, data: undefined })
    hooks.useMyMutes.mockReturnValue(stub({ data: [] }))
  })

  it('renders each post with its like and comment counts', () => {
    renderPage()

    expect(screen.getByText('First post')).toBeVisible()
    expect(screen.getByText('Second post')).toBeVisible()
    expect(screen.getByTestId('likes-p1')).toHaveTextContent('4')
    expect(screen.getByTestId('liked-p1')).toHaveTextContent('true')
    expect(screen.getByTestId('comments-p1')).toHaveTextContent('2')
    expect(screen.getByTestId('likes-p2')).toHaveTextContent('0')
    expect(screen.getByTestId('liked-p2')).toHaveTextContent('false')
  })

  it('forwards the like click to the toggle mutation with the post id', () => {
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'like p1' }))
    expect(toggle).toHaveBeenCalledWith('p1')
  })

  it('shows a liked post with zero counts when only the like row is loaded', () => {
    hooks.usePostCounts.mockReturnValue(stub({ data: [] }))
    hooks.useClusterPosts.mockReturnValue(stub({ data: [post('p9')] }))
    hooks.useMyClusterPostLikes.mockReturnValue(stub({ data: [{ post_id: 'p9', user_id: 'u1' }] }))
    renderPage()

    expect(screen.getByTestId('likes-p9')).toHaveTextContent('0')
    expect(screen.getByTestId('liked-p9')).toHaveTextContent('true')
  })

  it('switches the sort control between newest and top', () => {
    renderPage()

    const newest = screen.getByRole('button', { name: 'new' })
    const top = screen.getByRole('button', { name: 'top' })
    expect(newest).toHaveAttribute('aria-pressed', 'true')
    expect(top).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(top)
    expect(top).toHaveAttribute('aria-pressed', 'true')
    expect(newest).toHaveAttribute('aria-pressed', 'false')
  })

  it('moves the selected cluster tab and refetches the feed for it', () => {
    renderPage()

    const drift = screen.getByRole('tab', { name: 'Drift' })
    const aurora = screen.getByRole('tab', { name: 'Aurora' })
    expect(drift).toHaveAttribute('aria-selected', 'true')
    expect(aurora).toHaveAttribute('aria-selected', 'false')

    fireEvent.click(aurora)
    expect(aurora).toHaveAttribute('aria-selected', 'true')
    expect(hooks.useClusterPosts).toHaveBeenLastCalledWith('unlocked1')
  })

  it('hides Load earlier when the first page is not full', () => {
    renderPage()
    expect(screen.queryByRole('button', { name: 'Load earlier posts' })).not.toBeInTheDocument()
  })

  it('loads an earlier page when the first page is full', () => {
    hooks.useClusterPosts.mockReturnValue(
      stub({ data: Array.from({ length: 30 }, (_, i) => post(`p${i}`)) }),
    )
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Load earlier posts' }))
    expect(loadEarlier).toHaveBeenCalledTimes(1)
  })

  it('hides Load earlier when the server reports no more pages', () => {
    hooks.useClusterPosts.mockReturnValue(
      stub({ data: Array.from({ length: 30 }, (_, i) => post(`p${i}`)) }),
    )
    hooks.useLoadEarlierPosts.mockReturnValue({
      mutate: loadEarlier,
      isPending: false,
      data: { added: 0, hasMore: false },
    })
    renderPage()

    expect(screen.queryByRole('button', { name: 'Load earlier posts' })).not.toBeInTheDocument()
  })

  it('shows the pending label and disables the button while loading earlier', () => {
    hooks.useClusterPosts.mockReturnValue(
      stub({ data: Array.from({ length: 30 }, (_, i) => post(`p${i}`)) }),
    )
    hooks.useLoadEarlierPosts.mockReturnValue({
      mutate: loadEarlier,
      isPending: true,
      data: undefined,
    })
    renderPage()

    const button = screen.getByRole('button', { name: /Loading/ })
    expect(button).toBeDisabled()
    expect(button).toHaveTextContent('Loading')
  })
})
