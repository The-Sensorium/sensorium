import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor, act } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useAuth } from '../app/auth-context'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import {
  COMMENT_CONTENT_MAX,
  deletePostImage,
  findListedPost,
  POST_CONTENT_MAX,
  POST_TITLE_MAX,
  POSTS_PAGE_SIZE,
  postImageStoragePath,
  uploadPostImage,
  sortPostsForFeed,
  useClusterPostComments,
  useClusterPostLikes,
  useClusterPosts,
  useCreateComment,
  useCreatePost,
  useDeleteComment,
  useDeletePost,
  useEditComment,
  useEditPost,
  useLoadEarlierPosts,
  useMyClusterPostLikes,
  usePost,
  usePostCommentLikes,
  usePostComments,
  usePostCommentsForPosts,
  usePostCounts,
  usePostCountsForClusters,
  usePostLikes,
  usePostLikesForPosts,
  useRecentClusterPosts,
  usePostImageUrl,
  useReportComment,
  useReportPost,
  useToggleCommentLike,
  useTogglePostLike,
  useTogglePostLikeForPost,
  useUserPosts,
  type Post,
} from './posts'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))
vi.mock('../app/auth-context', () => ({ useAuth: vi.fn() }))
vi.mock('../lib/image', () => ({ prepareImage: vi.fn(async (file: File) => file) }))

const requireSupabaseMock = vi.mocked(requireSupabase)
const useAuthMock = vi.mocked(useAuth)

let mockResult: { value: MockSupabaseResult }
let queryClient: QueryClient

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
}

function wrapper({ children }: { children?: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

describe('posts', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    useAuthMock.mockReset()
    useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1' } as never)
  })

  it('exports pagination and length constants', () => {
    expect(POSTS_PAGE_SIZE).toBe(30)
    expect(COMMENT_CONTENT_MAX).toBe(1000)
  })

  it('sortPostsForFeed keeps the original order for "new"', () => {
    const posts = [
      { id: 'b', created_at: '2026-01-02Z' },
      { id: 'a', created_at: '2026-01-01Z' },
    ] as Post[]
    expect(sortPostsForFeed(posts, 'new', () => ({ likes: 0, comments: 0 }))).toBe(posts)
  })

  it('sortPostsForFeed ranks "top" by likes + comments, newest on ties', () => {
    const posts = [
      { id: 'low', created_at: '2026-01-01Z' },
      { id: 'mid', created_at: '2026-01-02Z' },
      { id: 'high', created_at: '2026-01-03Z' },
      { id: 'tie1', created_at: '2026-01-04Z' },
      { id: 'tie2', created_at: '2026-01-05Z' },
    ] as Post[]
    const engagement = (p: { id: string }) => ({
      likes: p.id === 'high' ? 10 : 0,
      comments: p.id === 'mid' ? 1 : 0,
    })
    const result = sortPostsForFeed(posts, 'top', engagement)
    expect(result.map((p) => p.id)).toEqual(['high', 'mid', 'tie2', 'tie1', 'low'])
  })

  it('useClusterPosts fetches a cluster’s posts newest-first', async () => {
    mockResult.value = {
      data: [
        { id: 'p2', created_at: '2026-01-02T00:00:00Z' },
        { id: 'p1', created_at: '2026-01-01T00:00:00Z' },
      ],
      error: null,
    }
    const { result } = renderHook(() => useClusterPosts('c1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('posts').eq).toHaveBeenCalledWith('cluster_id', 'c1')
    expect(c.from('posts').order).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(result.current.data?.map((p) => p.id)).toEqual(['p2', 'p1'])
  })

  it('useClusterPosts prunes removed posts but keeps earlier-page ones', async () => {
    const mk = (id: string, created_at: string) => ({ id, created_at })
    const olderPage = mk('old', '2026-01-01T00:00:00Z')
    const removed = mk('removed', '2026-02-15T00:00:00Z')
    const cutoff = mk('cut', '2026-01-31T00:00:00Z')
    const newer = Array.from({ length: POSTS_PAGE_SIZE - 1 }, (_, i) =>
      mk(`n${i}`, `2026-03-${String(i + 1).padStart(2, '0')}T00:00:00Z`),
    )
    const fresh = [cutoff, ...newer]
    queryClient.setQueryData(['cluster-posts', 'c1'], [olderPage, removed, ...fresh])
    mockResult.value = { data: fresh, error: null }

    const { result } = renderHook(() => useClusterPosts('c1'), { wrapper })
    await waitFor(() => expect(result.current.data?.some((p) => p.id === removed.id)).toBe(false))
    const ids = result.current.data?.map((p) => p.id) ?? []
    expect(ids).toContain(olderPage.id)
    expect(ids).not.toContain(removed.id)
    expect(ids).toHaveLength(fresh.length + 1)
  })

  it('useClusterPosts is disabled without a cluster', async () => {
    const { result } = renderHook(() => useClusterPosts(null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('useRecentClusterPosts queries across cluster ids newest-first', async () => {
    mockResult.value = {
      data: [
        { id: 'p2', cluster_id: 'c2', created_at: '2026-01-02T00:00:00Z' },
        { id: 'p1', cluster_id: 'c1', created_at: '2026-01-01T00:00:00Z' },
      ],
      error: null,
    }
    const { result } = renderHook(() => useRecentClusterPosts(['c1', 'c2']), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('posts').in).toHaveBeenCalledWith('cluster_id', ['c1', 'c2'])
    expect(result.current.data?.map((p) => p.id)).toEqual(['p2', 'p1'])
  })

  it('useRecentClusterPosts is disabled without clusters', async () => {
    const { result } = renderHook(() => useRecentClusterPosts([]), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('useUserPosts queries by author id', async () => {
    const { result } = renderHook(() => useUserPosts('u1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('posts').eq).toHaveBeenCalledWith('author_id', 'u1')
  })

  it('usePost fetches a single post by id', async () => {
    mockResult.value = { data: { id: 'p1', content: 'x' }, error: null }
    const { result } = renderHook(() => usePost('p1'), { wrapper })
    await waitFor(() => expect(result.current.data?.id).toBe('p1'))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('posts').eq).toHaveBeenCalledWith('id', 'p1')
  })

  it('useClusterPostLikes queries the whole cluster in one filtered read', async () => {
    mockResult.value = { data: [{ post_id: 'p1', user_id: 'u1' }], error: null }
    const { result } = renderHook(() => useClusterPostLikes('c1'), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([{ post_id: 'p1', user_id: 'u1' }]))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('post_likes').eq).toHaveBeenCalledWith('cluster_id', 'c1')
  })

  it('useMyClusterPostLikes reads only the caller’s likes in the cluster', async () => {
    mockResult.value = { data: [{ post_id: 'p1', user_id: 'u1' }], error: null }
    const { result } = renderHook(() => useMyClusterPostLikes('c1'), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([{ post_id: 'p1', user_id: 'u1' }]))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('post_likes').eq).toHaveBeenCalledWith('cluster_id', 'c1')
    expect(c.from('post_likes').eq).toHaveBeenCalledWith('user_id', 'u1')
  })

  it('useMyClusterPostLikes is disabled without a cluster or a user', async () => {
    const { result } = renderHook(() => useMyClusterPostLikes(null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    useAuthMock.mockReturnValue({ state: 'signedOut' } as never)
    const { result: signedOut } = renderHook(() => useMyClusterPostLikes('c1'), { wrapper })
    expect(signedOut.current.fetchStatus).toBe('idle')
  })

  it('useTogglePostLike patches the caller-likes cache optimistically', async () => {
    const pending = new Promise<never>(() => {})
    requireSupabaseMock.mockReturnValue({ rpc: vi.fn(() => pending) } as never)
    queryClient.setQueryData(['post-likes', 'c1', 'mine'], [])
    const { result } = renderHook(() => useTogglePostLike('c1'), { wrapper })
    result.current.mutate('p1')
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(queryClient.getQueryData(['post-likes', 'c1', 'mine'])).toEqual(
      expect.arrayContaining([expect.objectContaining({ post_id: 'p1', user_id: 'u1' })]),
    )
  })

  it('usePostLikes queries a single post’s likes', async () => {
    mockResult.value = { data: [{ post_id: 'p1', user_id: 'u1' }], error: null }
    const { result } = renderHook(() => usePostLikes('p1'), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([{ post_id: 'p1', user_id: 'u1' }]))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('post_likes').eq).toHaveBeenCalledWith('post_id', 'p1')
  })

  it('usePostLikes is disabled without a post', async () => {
    const { result } = renderHook(() => usePostLikes(null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('usePostCounts calls get_post_counts for the cluster', async () => {
    mockResult.value = { data: [{ post_id: 'p1', likes_count: 2, comments_count: 1 }], error: null }
    const { result } = renderHook(() => usePostCounts('c1'), { wrapper })
    await waitFor(() =>
      expect(result.current.data).toEqual([{ post_id: 'p1', likes_count: 2, comments_count: 1 }]),
    )
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('get_post_counts', { p_cluster_id: 'c1' })
  })

  it('usePostCounts is disabled without a cluster', async () => {
    const { result } = renderHook(() => usePostCounts(null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('usePostCountsForClusters merges counts across clusters', async () => {
    requireSupabaseMock.mockReturnValue({
      rpc: vi.fn(() =>
        Promise.resolve({
          data: [
            { post_id: 'p1', likes_count: 1, comments_count: 2 },
            { post_id: 'p2', likes_count: 3, comments_count: 0 },
          ],
          error: null,
        }),
      ),
    } as never)
    const { result } = renderHook(() => usePostCountsForClusters(['c1', 'c2']), { wrapper })
    await waitFor(() =>
      expect(result.current.data).toEqual([
        { post_id: 'p1', likes_count: 1, comments_count: 2 },
        { post_id: 'p2', likes_count: 3, comments_count: 0 },
      ]),
    )
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('get_post_counts_many', { p_cluster_ids: ['c1', 'c2'] })
  })

  it('usePostCountsForClusters dedupes clusters and stays idle when empty', async () => {
    requireSupabaseMock.mockReturnValue({
      rpc: vi.fn(() => Promise.resolve({ data: [], error: null })),
    } as never)
    const { result } = renderHook(() => usePostCountsForClusters(['c1', 'c1']), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([]))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledTimes(1)
    const { result: idle } = renderHook(() => usePostCountsForClusters([]), { wrapper })
    expect(idle.current.fetchStatus).toBe('idle')
  })

  it('usePostLikesForPosts queries exactly the given posts', async () => {
    mockResult.value = { data: [{ post_id: 'p1', user_id: 'u2' }], error: null }
    const { result } = renderHook(() => usePostLikesForPosts(['p1', 'p2']), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([{ post_id: 'p1', user_id: 'u2' }]))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from).toHaveBeenCalledWith('post_likes')
    expect(c.from('post_likes').in).toHaveBeenCalledWith('post_id', ['p1', 'p2'])
  })

  it('usePostLikesForPosts stays idle without posts', async () => {
    const { result } = renderHook(() => usePostLikesForPosts([]), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('usePostCommentsForPosts queries exactly the given posts', async () => {
    mockResult.value = { data: [{ id: 'x1', post_id: 'p2', created_at: 'T1' }], error: null }
    const { result } = renderHook(() => usePostCommentsForPosts(['p1', 'p2']), { wrapper })
    await waitFor(() =>
      expect(result.current.data).toEqual([{ id: 'x1', post_id: 'p2', created_at: 'T1' }]),
    )
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from).toHaveBeenCalledWith('post_comments')
    expect(c.from('post_comments').in).toHaveBeenCalledWith('post_id', ['p1', 'p2'])
  })

  it('useTogglePostLikeForPost routes the toggle to the post’s cluster', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useTogglePostLikeForPost(), { wrapper })
    result.current.mutate({ postId: 'p1', clusterId: 'c2' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('toggle_post_like', { p_post_id: 'p1' })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['post-likes', 'c2'] })
  })

  it('useTogglePostLikeForPost revalidates only matching post-counts many caches', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    queryClient.setQueryData(['post-counts', 'many', 'c1,c2'], [])
    queryClient.setQueryData(['post-counts', 'many', 'c9'], [])
    const { result } = renderHook(() => useTogglePostLikeForPost(), { wrapper })
    result.current.mutate({ postId: 'p1', clusterId: 'c2' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['post-counts', 'many', 'c1,c2'] })
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['post-counts', 'many', 'c9'] })
  })

  it('useTogglePostLikeForPost patches only matching many-caches optimistically', async () => {
    const pending = new Promise<never>(() => {})
    requireSupabaseMock.mockReturnValue({ rpc: vi.fn(() => pending) } as never)
    queryClient.setQueryData(['post-likes', 'many', 'p1,p2'], [
      { post_id: 'p1', user_id: 'u2', cluster_id: 'c2', liked_at: 'T0' },
    ])
    queryClient.setQueryData(['post-likes', 'many', 'p9'], [
      { post_id: 'p9', user_id: 'u2', cluster_id: 'c9', liked_at: 'T0' },
    ])
    const { result } = renderHook(() => useTogglePostLikeForPost(), { wrapper })
    result.current.mutate({ postId: 'p1', clusterId: 'c2' })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    const matching = queryClient.getQueryData<{ post_id: string; user_id: string }[]>([
      'post-likes',
      'many',
      'p1,p2',
    ])
    expect(matching).toEqual(
      expect.arrayContaining([expect.objectContaining({ post_id: 'p1', user_id: 'u1' })]),
    )
    expect(queryClient.getQueryData(['post-likes', 'many', 'p9'])).toEqual([
      { post_id: 'p9', user_id: 'u2', cluster_id: 'c9', liked_at: 'T0' },
    ])
  })

  it('useToggleCommentLike calls toggle_comment_like and invalidates', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useToggleCommentLike('c1'), { wrapper })
    result.current.mutate('x1')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('toggle_comment_like', { p_comment_id: 'x1' })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['comment-likes', 'c1'] })
  })

  it('useToggleCommentLike writes the caller’s like optimistically before the round-trip', async () => {
    const pending = new Promise<never>(() => {})
    requireSupabaseMock.mockReturnValue({ rpc: vi.fn(() => pending) } as never)
    queryClient.setQueryData(['comment-likes', 'c1', 'post', 'p1'], [])
    const { result } = renderHook(() => useToggleCommentLike('c1'), { wrapper })
    result.current.mutate('x1')
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    const cached = queryClient.getQueryData<{ comment_id: string; user_id: string }[]>([
      'comment-likes',
      'c1',
      'post',
      'p1',
    ])
    expect(cached).toEqual(
      expect.arrayContaining([expect.objectContaining({ comment_id: 'x1', user_id: 'u1' })]),
    )
  })

  it('usePostCommentLikes reads only the post’s comment likes through the comment', async () => {
    mockResult.value = {
      data: [{ comment_id: 'x1', user_id: 'u2', post_comments: { post_id: 'p1' } }],
      error: null,
    }
    const { result } = renderHook(() => usePostCommentLikes('c1', 'p1'), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([{ comment_id: 'x1', user_id: 'u2' }]))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('comment_likes').select).toHaveBeenCalledWith('comment_id,user_id,post_comments!inner(post_id)')
    expect(c.from('comment_likes').eq).toHaveBeenCalledWith('cluster_id', 'c1')
    expect(c.from('comment_likes').eq).toHaveBeenCalledWith('post_comments.post_id', 'p1')
  })

  it('usePostCommentLikes waits for both cluster and post', async () => {
    const { result } = renderHook(() => usePostCommentLikes(null, 'p1'), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('useToggleCommentLike patches the per-post cache and rolls it back on failure', async () => {
    mockResult.value = { data: null, error: asError('boom') }
    const other = { comment_id: 'x2', user_id: 'u2' }
    queryClient.setQueryData(['comment-likes', 'c1', 'post', 'p1'], [other])
    const setData = vi.spyOn(queryClient, 'setQueriesData')
    const { result } = renderHook(() => useToggleCommentLike('c1'), { wrapper })
    result.current.mutate('x1')
    await waitFor(() => expect(result.current.isError).toBe(true))
    const optimistic = setData.mock.calls[0]?.[1] as (cur: unknown) => unknown
    expect(optimistic([other])).toEqual([
      other,
      expect.objectContaining({ comment_id: 'x1', user_id: 'u1' }),
    ])
    expect(queryClient.getQueryData(['comment-likes', 'c1', 'post', 'p1'])).toEqual([other])
  })

  it('usePost renders a post already loaded by a feed, then refetches it', async () => {
    const listed = { id: 'p1', cluster_id: 'c1', content: 'from feed', created_at: '2026-01-01T00:00:00Z' }
    queryClient.setQueryData(['cluster-posts', 'c1'], [listed])
    mockResult.value = { data: { ...listed, content: 'fresh' }, error: null }
    const { result } = renderHook(() => usePost('p1'), { wrapper })
    expect(result.current.data).toEqual(listed)
    await waitFor(() => expect(result.current.data?.content).toBe('fresh'))
  })

  it('findListedPost prefers the most recently fetched list', () => {
    const older = { id: 'p1', content: 'old' } as Post
    const newer = { id: 'p1', content: 'new' } as Post
    queryClient.setQueryData(['user-posts', 'u1'], [older], { updatedAt: 1 })
    queryClient.setQueryData(['recent-posts', 'c1', 5], [newer], { updatedAt: 2 })
    queryClient.setQueryData(['cluster-posts', 'single', 'p1'], older)
    expect(findListedPost(queryClient, 'p1')).toEqual({ post: newer, updatedAt: 2 })
    expect(findListedPost(queryClient, 'missing')).toBeNull()
  })

  it('useClusterPostComments queries bulk comments and orders ascending', async () => {
    mockResult.value = {
      data: [
        { id: 'x2', post_id: 'p1', created_at: 'T2' },
        { id: 'x1', post_id: 'p1', created_at: 'T1' },
      ],
      error: null,
    }
    const { result } = renderHook(() => useClusterPostComments('c1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('post_comments').eq).toHaveBeenCalledWith('cluster_id', 'c1')
    expect(result.current.data?.map((x) => x.id)).toEqual(['x1', 'x2'])
  })

  it('usePostComments queries a single post’s comments', async () => {
    const { result } = renderHook(() => usePostComments('c1', 'p1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('post_comments').eq).toHaveBeenCalledWith('post_id', 'p1')
  })

  it('useCreatePost calls create_post and invalidates the cluster posts', async () => {
    mockResult.value = { data: 'new-post-id', error: null }
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useCreatePost('c1'), { wrapper })
    result.current.mutate({ content: 'hi', gifUrl: 'https://cdn/g.gif' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('create_post', {
      p_cluster_id: 'c1',
      p_content: 'hi',
      p_image_url: undefined,
      p_gif_url: 'https://cdn/g.gif',
      p_title: undefined,
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cluster-posts', 'c1'] })
  })

  it('useCreatePost forwards an optional title', async () => {
    mockResult.value = { data: 'new-post-id', error: null }
    const { result } = renderHook(() => useCreatePost('c1'), { wrapper })
    result.current.mutate({ content: 'hi', title: 'A title' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('create_post', expect.objectContaining({ p_title: 'A title' }))
  })

  it('useEditPost calls edit_post and invalidates the single post', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useEditPost('c1'), { wrapper })
    result.current.mutate({ postId: 'p1', content: 'x' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('edit_post', { p_post_id: 'p1', p_content: 'x', p_title: undefined })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cluster-posts', 'single', 'p1'] })
  })

  it('useEditPost forwards an edited title', async () => {
    const { result } = renderHook(() => useEditPost('c1'), { wrapper })
    result.current.mutate({ postId: 'p1', content: 'x', title: 'Edited' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('edit_post', { p_post_id: 'p1', p_content: 'x', p_title: 'Edited' })
  })

  it('useDeletePost calls delete_post and invalidates the post + relations', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useDeletePost('c1'), { wrapper })
    result.current.mutate('p1')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('delete_post', { p_post_id: 'p1' })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cluster-posts', 'single', 'p1'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['post-likes', 'c1'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['user-posts'] })
  })

  it('useDeletePost removes the post from profile post lists at once', async () => {
    const keep = { id: 'p2', cluster_id: 'c2' } as Post
    queryClient.setQueryData(['user-posts', 'u1'], [{ id: 'p1', cluster_id: 'c1' } as Post, keep])
    const { result } = renderHook(() => useDeletePost('c1'), { wrapper })
    result.current.mutate('p1')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(queryClient.getQueryData(['user-posts', 'u1'])).toEqual([keep])
  })

  it('useTogglePostLike calls toggle_post_like and invalidates likes', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useTogglePostLike('c1'), { wrapper })
    result.current.mutate('p1')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('toggle_post_like', { p_post_id: 'p1' })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['post-likes', 'c1'] })
  })

  it('useTogglePostLike writes the caller’s like optimistically before the round-trip', async () => {
    // Hold the RPC pending so the optimistic write is observable pre-response.
    const pending = new Promise<never>(() => {})
    requireSupabaseMock.mockReturnValue({ rpc: vi.fn(() => pending) } as never)
    queryClient.setQueryData(['post-likes', 'c1'], [])
    const { result } = renderHook(() => useTogglePostLike('c1'), { wrapper })
    result.current.mutate('p1')
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    const cached = queryClient.getQueryData<{ post_id: string; user_id: string }[]>(['post-likes', 'c1'])
    expect(cached).toEqual(
      expect.arrayContaining([expect.objectContaining({ post_id: 'p1', user_id: 'u1' })]),
    )
  })

  it('useTogglePostLike patches every keyed id-set entry without clobbering others', async () => {
    // Feed (p1+p2) and detail (p2) entries coexist for one cluster. Unliking
    // p2 must leave p1's likes alone in both entries; previously a shared
    // key let one screen's refetch zero out the other's counts.
    const pending = new Promise<never>(() => {})
    requireSupabaseMock.mockReturnValue({ rpc: vi.fn(() => pending) } as never)
    const other = { post_id: 'p1', user_id: 'u2', liked_at: '2026-01-01T00:00:00Z' }
    const mine = { post_id: 'p2', user_id: 'u1', liked_at: '2026-01-01T00:00:00Z' }
    queryClient.setQueryData(['post-likes', 'c1', 'p1,p2'], [other, mine])
    queryClient.setQueryData(['post-likes', 'c1', 'p2'], [mine])
    const { result } = renderHook(() => useTogglePostLike('c1'), { wrapper })
    result.current.mutate('p2')
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(queryClient.getQueryData(['post-likes', 'c1', 'p1,p2'])).toEqual([other])
    expect(queryClient.getQueryData(['post-likes', 'c1', 'p2'])).toEqual([])
    expect(queryClient.getQueryData(['post-likes', 'c1'])).toBeUndefined()
  })

  it('useTogglePostLike rolls back every patched cache on RPC failure', async () => {
    mockResult.value = { data: null, error: asError('boom') }
    const other = { post_id: 'p1', user_id: 'u2', liked_at: '2026-01-01T00:00:00Z' }
    const mine = { post_id: 'p2', user_id: 'u1', liked_at: '2026-01-01T00:00:00Z' }
    queryClient.setQueryData(['post-likes', 'c1', 'p1,p2'], [other, mine])
    queryClient.setQueryData(['post-likes', 'single', 'p2'], [mine])
    const { result } = renderHook(() => useTogglePostLike('c1'), { wrapper })
    result.current.mutate('p2')
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(queryClient.getQueryData(['post-likes', 'c1', 'p1,p2'])).toEqual([other, mine])
    expect(queryClient.getQueryData(['post-likes', 'single', 'p2'])).toEqual([mine])
  })

  it('useTogglePostLike moves the cluster like count with the heart', async () => {
    const pending = new Promise<never>(() => {})
    requireSupabaseMock.mockReturnValue({ rpc: vi.fn(() => pending) } as never)
    queryClient.setQueryData(['post-likes', 'c1'], [])
    queryClient.setQueryData(['post-counts', 'c1'], [
      { post_id: 'p1', likes_count: 2, comments_count: 1 },
      { post_id: 'p2', likes_count: 5, comments_count: 0 },
    ])
    const { result } = renderHook(() => useTogglePostLike('c1'), { wrapper })
    result.current.mutate('p1')
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(queryClient.getQueryData(['post-counts', 'c1'])).toEqual([
      { post_id: 'p1', likes_count: 3, comments_count: 1 },
      { post_id: 'p2', likes_count: 5, comments_count: 0 },
    ])
  })

  it('useTogglePostLike lowers the count on unlike and restores it on failure', async () => {
    mockResult.value = { data: null, error: asError('boom') }
    const mine = { post_id: 'p1', user_id: 'u1', liked_at: '2026-01-01T00:00:00Z' }
    const counts = [{ post_id: 'p1', likes_count: 1, comments_count: 0 }]
    queryClient.setQueryData(['post-likes', 'c1'], [mine])
    queryClient.setQueryData(['post-counts', 'c1'], counts)
    const setData = vi.spyOn(queryClient, 'setQueryData')
    const { result } = renderHook(() => useTogglePostLike('c1'), { wrapper })
    result.current.mutate('p1')
    await waitFor(() => expect(result.current.isError).toBe(true))
    const countWrites = setData.mock.calls.filter(([key]) => (key as unknown[])[0] === 'post-counts')
    const optimistic = countWrites[0]?.[1] as (cur: unknown) => unknown
    expect(optimistic(counts)).toEqual([{ post_id: 'p1', likes_count: 0, comments_count: 0 }])
    expect(queryClient.getQueryData(['post-counts', 'c1'])).toEqual(counts)
  })

  it('useTogglePostLike leaves counts alone when the like state is unknown', async () => {
    const pending = new Promise<never>(() => {})
    requireSupabaseMock.mockReturnValue({ rpc: vi.fn(() => pending) } as never)
    const counts = [{ post_id: 'p1', likes_count: 2, comments_count: 0 }]
    queryClient.setQueryData(['post-counts', 'c1'], counts)
    const { result } = renderHook(() => useTogglePostLike('c1'), { wrapper })
    result.current.mutate('p1')
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(queryClient.getQueryData(['post-counts', 'c1'])).toEqual(counts)
  })

  it('useTogglePostLike writes the single-post likes cache optimistically', async () => {
    const pending = new Promise<never>(() => {})
    requireSupabaseMock.mockReturnValue({ rpc: vi.fn(() => pending) } as never)
    const { result } = renderHook(() => useTogglePostLike('c1'), { wrapper })
    result.current.mutate('p1')
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    const cached = queryClient.getQueryData<{ post_id: string; user_id: string }[]>([
      'post-likes',
      'single',
      'p1',
    ])
    expect(cached).toEqual(
      expect.arrayContaining([expect.objectContaining({ post_id: 'p1', user_id: 'u1' })]),
    )
  })

  it('useLoadEarlierPosts prepends an earlier page and reports hasMore', async () => {
    queryClient.setQueryData(['cluster-posts', 'c1'], [
      { id: 'p3', created_at: '2026-01-03T00:00:00Z' },
    ])
    mockResult.value = {
      data: [
        { id: 'p1', created_at: '2026-01-01T00:00:00Z' },
        { id: 'p2', created_at: '2026-01-02T00:00:00Z' },
      ],
      error: null,
    }
    const { result } = renderHook(() => useLoadEarlierPosts('c1'), { wrapper })
    result.current.mutate()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    // compound cursor: created_at < oldest, OR (created_at == oldest AND id < oldest.id)
    expect(c.from('posts').or).toHaveBeenCalledWith(
      'created_at.lt.2026-01-03T00:00:00Z,and(created_at.eq.2026-01-03T00:00:00Z,id.lt.p3)',
    )
    expect(queryClient.getQueryData(['cluster-posts', 'c1'])?.map((p) => p.id as string)).toEqual([
      'p3',
      'p2',
      'p1',
    ])
    expect(result.current.data).toEqual({ added: 2, hasMore: false })
  })

  it('useCreateComment calls create_post_comment and invalidates comments', async () => {
    mockResult.value = { data: 'new-comment', error: null }
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useCreateComment('c1'), { wrapper })
    result.current.mutate({ postId: 'p1', content: 'hello' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('create_post_comment', {
      p_post_id: 'p1',
      p_content: 'hello',
      p_image_url: undefined,
      p_gif_url: undefined,
      p_parent_comment_id: undefined,
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['post-comments'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['post-comments', 'single', 'p1'] })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['comment-likes', 'c1'] })
  })

  it('useCreateComment forwards a parent comment for a reply', async () => {
    mockResult.value = { data: 'reply-id', error: null }
    const { result } = renderHook(() => useCreateComment('c1'), { wrapper })
    result.current.mutate({ postId: 'p1', content: 'a reply', parentCommentId: 'c9' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('create_post_comment', {
      p_post_id: 'p1',
      p_content: 'a reply',
      p_image_url: undefined,
      p_gif_url: undefined,
      p_parent_comment_id: 'c9',
    })
  })

  it('useDeleteComment calls delete_post_comment and invalidates comments', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useDeleteComment('c1'), { wrapper })
    result.current.mutate('x1')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('delete_post_comment', { p_comment_id: 'x1' })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['post-comments'] })
  })

  it('useEditComment calls edit_post_comment and invalidates comments', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useEditComment('c1'), { wrapper })
    result.current.mutate({ commentId: 'x1', content: 'edited' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('edit_post_comment', {
      p_comment_id: 'x1',
      p_content: 'edited',
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['post-comments'] })
  })

  it('useReportPost calls report_post and invalidates reports', async () => {
    mockResult.value = { data: 'report-id', error: null }
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useReportPost('c1'), { wrapper })
    result.current.mutate({ postId: 'p1', reason: 'spam' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('report_post', {
      p_cluster_id: 'c1',
      p_post_id: 'p1',
      p_reason: 'spam',
      p_details: undefined,
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['reports'] })
  })

  it('useReportComment calls report_post_comment and invalidates reports', async () => {
    const { result } = renderHook(() => useReportComment('c1'), { wrapper })
    result.current.mutate({ commentId: 'x1', reason: 'other', details: 'detail' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('report_post_comment', {
      p_cluster_id: 'c1',
      p_comment_id: 'x1',
      p_reason: 'other',
      p_details: 'detail',
    })
  })

  it('useClusterPosts surfaces a query error', async () => {
    mockResult.value = { data: null, error: { message: 'boom' } }
    const { result } = renderHook(() => useClusterPosts('c1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('boom')
  })

  it('postImageStoragePath passes bare paths through and strips signed-URL noise', () => {
    expect(postImageStoragePath('c1/a.png')).toBe('c1/a.png')
    expect(postImageStoragePath('')).toBeNull()
    expect(postImageStoragePath(null)).toBeNull()
    expect(
      postImageStoragePath('https://p.supabase.co/storage/v1/object/sign/posts-images/c1%2Fa.png?token=t'),
    ).toBe('c1/a.png')
  })

  it('usePostImageUrl resolves a signed URL from storage', async () => {
    mockResult.value = { data: { signedUrl: 'signed://x' }, error: null }
    const { result } = renderHook(() => usePostImageUrl('c1/a.png'), { wrapper })
    await waitFor(() => expect(result.current.data).toBe('signed://x'))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from('posts-images').createSignedUrl).toHaveBeenCalledWith('c1/a.png', 3600)
  })

  it('usePostImageUrl is disabled and throws without a path', async () => {
    const { result } = renderHook(() => usePostImageUrl(null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    mockResult.value = { data: {}, error: asError('No signed URL') }
    const withPath = renderHook(() => usePostImageUrl('x'), { wrapper })
    await waitFor(() => expect(withPath.result.current.isError).toBe(true))
  })

  it('exports the content length limits', () => {
    expect(POST_CONTENT_MAX).toBe(2000)
    expect(POST_TITLE_MAX).toBe(200)
  })

  it('deletePostImage no-ops on invalid values and removes a valid path', async () => {
    await deletePostImage(null)
    await deletePostImage('no-slash')
    expect(requireSupabaseMock).not.toHaveBeenCalled()

    await deletePostImage('c1/a.png')
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from).toHaveBeenCalledWith('posts-images')
    expect(c.storage.from('posts-images').remove).toHaveBeenCalledWith(['c1/a.png'])
  })

  it('uploadPostImage prepares the image and uploads to posts-images', async () => {
    mockResult.value = { data: {}, error: null }
    const file = new File(['x'], 'photo.JPG', { type: 'image/jpeg' })
    const path = await uploadPostImage('c1', file)
    expect(path).toMatch(/^c1\/[^/]+\.jpg$/)
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from('posts-images').upload).toHaveBeenCalledWith(
      path,
      file,
      { contentType: 'image/jpeg' },
    )
  })
})
