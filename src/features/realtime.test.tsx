import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, type MockSupabaseResult } from '../test/supabase-client'
import { patchMessageInsert, useClusterChannel } from './realtime'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))

const requireSupabaseMock = vi.mocked(requireSupabase)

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

interface ChannelMock {
  on: ReturnType<typeof vi.fn>
  subscribe: ReturnType<typeof vi.fn>
}

function channelOf(client: SupabaseClient): ChannelMock {
  return (client.channel as unknown as ReturnType<typeof vi.fn>).mock.results[0]
    .value as ChannelMock
}

type Handler = (payload?: unknown) => void

function handlerFor(client: SupabaseClient, table: string, event: string): Handler {
  const call = channelOf(client).on.mock.calls.find(
    ([kind, config]) =>
      kind === 'postgres_changes' &&
      (config as { table?: string }).table === table &&
      (config as { event?: string }).event === event,
  )
  if (!call) throw new Error(`No handler for ${table}.${event}`)
  return call[2] as Handler
}

function broadcastHandler(client: SupabaseClient, event: string): Handler {
  const call = channelOf(client).on.mock.calls.find(
    ([kind, config]) =>
      kind === 'broadcast' && (config as { event?: string }).event === event,
  )
  if (!call) throw new Error(`No broadcast handler for ${event}`)
  return call[2] as Handler
}

function cache(): SupabaseClient {
  return requireSupabaseMock.mock.results[0].value
}

describe('patchMessageInsert', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
  })

  it('appends and sorts by created_at, then id', () => {
    queryClient.setQueryData(['cluster-messages', 'c1'], [
      { id: 'm2', created_at: '2026-01-02T00:00:00Z' },
      { id: 'm1', created_at: '2026-01-01T00:00:00Z' },
    ])
    patchMessageInsert(queryClient, 'c1', {
      id: 'a0',
      created_at: '2026-01-01T00:00:00Z',
    } as never)
    expect(queryClient.getQueryData(['cluster-messages', 'c1'])).toEqual([
      { id: 'a0', created_at: '2026-01-01T00:00:00Z' },
      { id: 'm1', created_at: '2026-01-01T00:00:00Z' },
      { id: 'm2', created_at: '2026-01-02T00:00:00Z' },
    ])
  })

  it('is idempotent for an already cached message', () => {
    queryClient.setQueryData(['cluster-messages', 'c1'], [
      { id: 'm1', created_at: '2026-01-01T00:00:00Z' },
    ])
    patchMessageInsert(queryClient, 'c1', {
      id: 'm1',
      created_at: '2026-01-01T00:00:00Z',
      content: 'edited',
    } as never)
    expect(queryClient.getQueryData(['cluster-messages', 'c1'])).toEqual([
      { id: 'm1', created_at: '2026-01-01T00:00:00Z' },
    ])
  })

  it('invalidates instead of dropping when the cache is still empty', () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    patchMessageInsert(queryClient, 'c1', { id: 'm1' } as never)
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-messages', 'c1'] })
    expect(queryClient.getQueryData(['cluster-messages', 'c1'])).toBeUndefined()
  })
})

describe('useClusterChannel', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
  })

  it('creates a private cluster channel with the expected name', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const client = cache()
    expect(client.channel).toHaveBeenCalledWith('cluster:c1', {
      config: { private: true },
    })
  })

  it('does not create a channel without a cluster id', () => {
    renderHook(() => useClusterChannel(null), { wrapper })
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('removes the channel on unmount', () => {
    const { unmount } = renderHook(() => useClusterChannel('c1'), { wrapper })
    const client = cache()
    const subscribed = channelOf(client).subscribe.mock.results[0].value
    unmount()
    expect(client.removeChannel).toHaveBeenCalledTimes(1)
    expect(client.removeChannel).toHaveBeenCalledWith(subscribed)
  })

  it('resubscribes when the cluster id changes', () => {
    const view = renderHook(
      ({ clusterId }: { clusterId: string }) => useClusterChannel(clusterId),
      { wrapper, initialProps: { clusterId: 'c1' } },
    )
    view.rerender({ clusterId: 'c2' })
    const client = cache()
    expect(client.channel).toHaveBeenCalledWith('cluster:c1', expect.anything())
    expect(client.channel).toHaveBeenCalledWith('cluster:c2', expect.anything())
    expect(client.removeChannel).toHaveBeenCalledTimes(1)
  })

  it('warns on CHANNEL_ERROR and TIMED_OUT but not on success', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const subscribe = channelOf(cache()).subscribe
    const onStatus = subscribe.mock.calls[0][0] as (status: string, err?: unknown) => void
    onStatus('SUBSCRIBED')
    expect(warn).not.toHaveBeenCalled()
    onStatus('CHANNEL_ERROR', new Error('nope'))
    onStatus('TIMED_OUT')
    expect(warn).toHaveBeenCalledTimes(2)
    expect(warn).toHaveBeenCalledWith(
      'Cluster channel subscribe failed',
      'c1',
      'CHANNEL_ERROR',
      expect.any(Error),
    )
    warn.mockRestore()
  })

  it('appends a new message into the cluster cache', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    queryClient.setQueryData(['cluster-messages', 'c1'], [
      { id: 'm1', created_at: '2026-01-01T00:00:00Z' },
    ])
    act(() => {
      handlerFor(cache(), 'messages', 'INSERT')({
        new: { id: 'm2', created_at: '2026-01-02T00:00:00Z' },
      })
    })
    expect(queryClient.getQueryData(['cluster-messages', 'c1'])).toEqual([
      { id: 'm1', created_at: '2026-01-01T00:00:00Z' },
      { id: 'm2', created_at: '2026-01-02T00:00:00Z' },
    ])
  })

  it('bumps notifications on a new cluster message (scoped badge refresh)', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    queryClient.setQueryData(['cluster-messages', 'c1'], [])
    act(() => {
      handlerFor(cache(), 'messages', 'INSERT')({
        new: { id: 'm2', created_at: '2026-01-02T00:00:00Z' },
      })
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
  })

  it('refetches instead of dropping when the message cache is empty', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    act(() => {
      handlerFor(cache(), 'messages', 'INSERT')({
        new: { id: 'm9', created_at: '2026-01-02T00:00:00Z' },
      })
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-messages', 'c1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['notifications', 'unread-chat'] })
    expect(queryClient.getQueryData(['cluster-messages', 'c1'])).toBeUndefined()
  })

  it('replaces a message on UPDATE', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    queryClient.setQueryData(['cluster-messages', 'c1'], [{ id: 'm1', content: 'old' }])
    act(() => {
      handlerFor(cache(), 'messages', 'UPDATE')({
        new: { id: 'm1', content: 'new' },
      })
    })
    expect(queryClient.getQueryData(['cluster-messages', 'c1'])).toEqual([
      { id: 'm1', content: 'new' },
    ])
  })

  it('leaves an absent message cache untouched on UPDATE', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    act(() => {
      handlerFor(cache(), 'messages', 'UPDATE')({ new: { id: 'm1', content: 'new' } })
    })
    expect(queryClient.getQueryData(['cluster-messages', 'c1'])).toBeUndefined()
  })

  it('soft-deletes a message from the broadcast payload', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    queryClient.setQueryData(['cluster-messages', 'c1'], [
      { id: 'm1' },
      { id: 'm2' },
    ])
    act(() => {
      broadcastHandler(cache(), 'message_deleted')({ payload: { message_id: 'm1' } })
    })
    expect(queryClient.getQueryData(['cluster-messages', 'c1'])).toEqual([{ id: 'm2' }])
  })

  it('ignores a broadcast deletion without a string message id', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    queryClient.setQueryData(['cluster-messages', 'c1'], [{ id: 'm1' }])
    act(() => {
      broadcastHandler(cache(), 'message_deleted')({ payload: { message_id: 42 } })
      broadcastHandler(cache(), 'message_deleted')({ payload: null })
    })
    expect(queryClient.getQueryData(['cluster-messages', 'c1'])).toEqual([{ id: 'm1' }])
  })

  it('routes a reaction INSERT to its cluster cache without a lookup', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const client = cache()
    queryClient.setQueryData(['cluster-reactions', 'c1'], [])
    const reaction = { id: 'r1', message_id: 'm1', user_id: 'u1', emoji: '+1', cluster_id: 'c1' }
    act(() => {
      handlerFor(client, 'message_reactions', 'INSERT')({ new: reaction })
    })
    expect(queryClient.getQueryData(['cluster-reactions', 'c1'])).toEqual([reaction])
    expect(client.from).not.toHaveBeenCalled()
  })

  it('skips a duplicate reaction INSERT', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const reaction = { id: 'r1', message_id: 'm1', user_id: 'u1', emoji: '+1', cluster_id: 'c1' }
    queryClient.setQueryData(['cluster-reactions', 'c1'], [reaction])
    act(() => {
      handlerFor(cache(), 'message_reactions', 'INSERT')({ new: { ...reaction } })
    })
    expect(queryClient.getQueryData(['cluster-reactions', 'c1'])).toEqual([reaction])
  })

  it('removes a reaction on DELETE by message, user, and emoji', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const keep = { id: 'r2', message_id: 'm1', user_id: 'u2', emoji: '+1', cluster_id: 'c1' }
    const drop = { id: 'r1', message_id: 'm1', user_id: 'u1', emoji: '+1', cluster_id: 'c1' }
    queryClient.setQueryData(['cluster-reactions', 'c1'], [keep, drop])
    act(() => {
      handlerFor(cache(), 'message_reactions', 'DELETE')({ old: drop })
    })
    expect(queryClient.getQueryData(['cluster-reactions', 'c1'])).toEqual([keep])
  })

  it('ignores reaction events without a cluster id', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    queryClient.setQueryData(['cluster-reactions', 'c1'], [])
    act(() => {
      handlerFor(cache(), 'message_reactions', 'INSERT')({
        new: { id: 'r1', message_id: 'm1', user_id: 'u1', emoji: '+1', cluster_id: null },
      })
    })
    expect(queryClient.getQueryData(['cluster-reactions', 'c1'])).toEqual([])
  })

  it('prepends a new signal and skips duplicates', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const signal = { id: 's1', content: 'need help' }
    queryClient.setQueryData(['cluster-signals', 'c1'], [{ id: 's0' }])
    act(() => {
      handlerFor(cache(), 'signals', 'INSERT')({ new: signal })
      handlerFor(cache(), 'signals', 'INSERT')({ new: { ...signal } })
    })
    expect(queryClient.getQueryData(['cluster-signals', 'c1'])).toEqual([
      signal,
      { id: 's0' },
    ])
  })

  it('replaces a signal on UPDATE', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    queryClient.setQueryData(['cluster-signals', 'c1'], [
      { id: 's1', status: 'open' },
      { id: 's2', status: 'open' },
    ])
    act(() => {
      handlerFor(cache(), 'signals', 'UPDATE')({ new: { id: 's1', status: 'resolved' } })
    })
    expect(queryClient.getQueryData(['cluster-signals', 'c1'])).toEqual([
      { id: 's1', status: 'resolved' },
      { id: 's2', status: 'open' },
    ])
  })

  it('routes a signal-reply INSERT to the all and per-signal caches', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    queryClient.setQueryData(['signal-replies', 'c1', 'all'], [])
    queryClient.setQueryData(['signal-replies', 'c1', 's1'], [])
    const reply = {
      id: 'r1',
      signal_id: 's1',
      cluster_id: 'c1',
      created_at: '2026-01-02T00:00:00Z',
    }
    act(() => {
      handlerFor(cache(), 'signal_replies', 'INSERT')({ new: reply })
    })
    expect(queryClient.getQueryData(['signal-replies', 'c1', 'all'])).toEqual([reply])
    expect(queryClient.getQueryData(['signal-replies', 'c1', 's1'])).toEqual([reply])
    expect(spy).toHaveBeenCalledWith({ queryKey: ['signal-reply-counts', 'c1'] })
  })

  it('sorts signal replies by creation time', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    queryClient.setQueryData(['signal-replies', 'c1', 'all'], [
      { id: 'r2', signal_id: 's1', cluster_id: 'c1', created_at: '2026-01-02T00:00:00Z' },
    ])
    const earlier = {
      id: 'r1',
      signal_id: 's1',
      cluster_id: 'c1',
      created_at: '2026-01-01T00:00:00Z',
    }
    act(() => {
      handlerFor(cache(), 'signal_replies', 'INSERT')({ new: earlier })
    })
    expect(queryClient.getQueryData(['signal-replies', 'c1', 'all'])).toEqual([
      earlier,
      { id: 'r2', signal_id: 's1', cluster_id: 'c1', created_at: '2026-01-02T00:00:00Z' },
    ])
  })

  it('prepends a new vote and refreshes the vote counts', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    queryClient.setQueryData(['cluster-votes', 'c1'], [{ id: 'v0' }])
    act(() => {
      handlerFor(cache(), 'votes', 'INSERT')({ new: { id: 'v1' } })
    })
    expect(queryClient.getQueryData(['cluster-votes', 'c1'])).toEqual([{ id: 'v1' }, { id: 'v0' }])
    expect(spy).toHaveBeenCalledWith({ queryKey: ['vote-counts', 'c1'] })
  })

  it('replaces a vote on UPDATE and refreshes the vote counts', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    queryClient.setQueryData(['cluster-votes', 'c1'], [{ id: 'v1', status: 'open' }])
    act(() => {
      handlerFor(cache(), 'votes', 'UPDATE')({ new: { id: 'v1', status: 'closed' } })
    })
    expect(queryClient.getQueryData(['cluster-votes', 'c1'])).toEqual([
      { id: 'v1', status: 'closed' },
    ])
    expect(spy).toHaveBeenCalledWith({ queryKey: ['vote-counts', 'c1'] })
  })

  it('invalidates replacement rounds on INSERT and UPDATE', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    act(() => {
      handlerFor(cache(), 'replacement_rounds', 'INSERT')({})
      handlerFor(cache(), 'replacement_rounds', 'UPDATE')({})
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['replacement-round', 'c1'] })
    expect(spy).toHaveBeenCalledTimes(2)
  })

  it('invalidates cluster members when a member joins or leaves', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    act(() => {
      handlerFor(cache(), 'cluster_members', 'INSERT')({})
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-members', 'c1'] })
  })

  it('invalidates members and message reads when a member read advances', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    act(() => {
      handlerFor(cache(), 'cluster_members', 'UPDATE')({})
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-members', 'c1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['message-reads', 'c1'] })
  })

  it('prepends a new post and skips duplicates', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const post = { id: 'p1', content: 'hello' }
    queryClient.setQueryData(['cluster-posts', 'c1'], [{ id: 'p0' }])
    act(() => {
      handlerFor(cache(), 'posts', 'INSERT')({ new: post })
      handlerFor(cache(), 'posts', 'INSERT')({ new: { ...post } })
    })
    expect(queryClient.getQueryData(['cluster-posts', 'c1'])).toEqual([
      post,
      { id: 'p0' },
    ])
  })

  it('replaces a post on UPDATE', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    queryClient.setQueryData(['cluster-posts', 'c1'], [
      { id: 'p1', content: 'old' },
      { id: 'p2', content: 'keep' },
    ])
    act(() => {
      handlerFor(cache(), 'posts', 'UPDATE')({ new: { id: 'p1', content: 'new' } })
    })
    expect(queryClient.getQueryData(['cluster-posts', 'c1'])).toEqual([
      { id: 'p1', content: 'new' },
      { id: 'p2', content: 'keep' },
    ])
  })

  it('removes a post on DELETE', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    queryClient.setQueryData(['cluster-posts', 'c1'], [{ id: 'p1' }, { id: 'p2' }])
    act(() => {
      handlerFor(cache(), 'posts', 'DELETE')({ old: { id: 'p1' } })
    })
    expect(queryClient.getQueryData(['cluster-posts', 'c1'])).toEqual([{ id: 'p2' }])
  })

  it('routes a post-like INSERT to the cluster, single-post, and many caches', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    queryClient.setQueryData(['post-likes', 'c1'], [])
    queryClient.setQueryData(['post-likes', 'single', 'p1'], [])
    queryClient.setQueryData(['post-likes', 'many', 'p1,p2'], [])
    queryClient.setQueryData(['post-likes', 'many', 'p9'], [{ post_id: 'p9', user_id: 'u2' }])
    queryClient.setQueryData(['post-counts', 'many', 'c1,c2'], [])
    queryClient.setQueryData(['post-counts', 'many', 'c9'], [])
    const like = { post_id: 'p1', user_id: 'u2', cluster_id: 'c1' }
    act(() => {
      handlerFor(cache(), 'post_likes', 'INSERT')({ new: like })
    })
    expect(queryClient.getQueryData(['post-likes', 'c1'])).toEqual([like])
    expect(queryClient.getQueryData(['post-likes', 'single', 'p1'])).toEqual([like])
    expect(queryClient.getQueryData(['post-likes', 'many', 'p1,p2'])).toEqual([like])
    expect(queryClient.getQueryData(['post-likes', 'many', 'p9'])).toEqual([
      { post_id: 'p9', user_id: 'u2' },
    ])
    expect(spy).toHaveBeenCalledWith({ queryKey: ['post-counts', 'c1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['post-counts', 'many', 'c1,c2'] })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['post-counts', 'many', 'c9'] })
  })

  it('skips a duplicate post-like INSERT', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const like = { post_id: 'p1', user_id: 'u2', cluster_id: 'c1' }
    queryClient.setQueryData(['post-likes', 'c1'], [like])
    act(() => {
      handlerFor(cache(), 'post_likes', 'INSERT')({ new: { ...like } })
    })
    expect(queryClient.getQueryData(['post-likes', 'c1'])).toEqual([like])
  })

  it('routes a post-like DELETE to the cluster, single-post, and many caches', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const like = { post_id: 'p1', user_id: 'u2', cluster_id: 'c1' }
    const keep = { post_id: 'p2', user_id: 'u3', cluster_id: 'c1' }
    queryClient.setQueryData(['post-likes', 'c1'], [like, keep])
    queryClient.setQueryData(['post-likes', 'single', 'p1'], [like])
    queryClient.setQueryData(['post-likes', 'many', 'p1,p2'], [like])
    act(() => {
      handlerFor(cache(), 'post_likes', 'DELETE')({ old: like })
    })
    expect(queryClient.getQueryData(['post-likes', 'c1'])).toEqual([keep])
    expect(queryClient.getQueryData(['post-likes', 'single', 'p1'])).toEqual([])
    expect(queryClient.getQueryData(['post-likes', 'many', 'p1,p2'])).toEqual([])
  })

  it('routes a post-comment INSERT to the all, per-post, single, and many caches', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    queryClient.setQueryData(['post-comments', 'c1', 'all'], [])
    queryClient.setQueryData(['post-comments', 'c1', 'p1'], [])
    queryClient.setQueryData(['post-comments', 'single', 'p1'], [])
    queryClient.setQueryData(['post-comments', 'many', 'p1,p2', 'all'], [])
    queryClient.setQueryData(['post-comments', 'many', 'p9', 'all'], [])
    const comment = { id: 'cm1', post_id: 'p1', cluster_id: 'c1', created_at: '2026-01-02T00:00:00Z' }
    act(() => {
      handlerFor(cache(), 'post_comments', 'INSERT')({ new: comment })
    })
    expect(queryClient.getQueryData(['post-comments', 'c1', 'all'])).toEqual([comment])
    expect(queryClient.getQueryData(['post-comments', 'c1', 'p1'])).toEqual([comment])
    expect(queryClient.getQueryData(['post-comments', 'single', 'p1'])).toEqual([comment])
    expect(queryClient.getQueryData(['post-comments', 'many', 'p1,p2', 'all'])).toEqual([comment])
    expect(queryClient.getQueryData(['post-comments', 'many', 'p9', 'all'])).toEqual([])
    expect(spy).toHaveBeenCalledWith({ queryKey: ['post-counts', 'c1'] })
  })

  it('replaces an edited post-comment without refreshing counts', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const original = {
      id: 'cm1',
      post_id: 'p1',
      cluster_id: 'c1',
      content: 'old',
      created_at: '2026-01-02T00:00:00Z',
    }
    queryClient.setQueryData(['post-comments', 'c1', 'all'], [original])
    queryClient.setQueryData(['post-comments', 'single', 'p1'], [original])
    const edited = { ...original, content: 'new', edited_at: '2026-01-03T00:00:00Z' }
    act(() => {
      handlerFor(cache(), 'post_comments', 'UPDATE')({ new: edited })
    })
    expect(queryClient.getQueryData(['post-comments', 'c1', 'all'])).toEqual([edited])
    expect(queryClient.getQueryData(['post-comments', 'single', 'p1'])).toEqual([edited])
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['post-counts', 'c1'] })
  })

  it('routes a comment-like INSERT and DELETE to its cluster cache', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const like = { comment_id: 'cm1', user_id: 'u2', cluster_id: 'c1' }
    queryClient.setQueryData(['comment-likes', 'c1'], [])
    act(() => {
      handlerFor(cache(), 'comment_likes', 'INSERT')({ new: like })
    })
    expect(queryClient.getQueryData(['comment-likes', 'c1'])).toEqual([like])
    act(() => {
      handlerFor(cache(), 'comment_likes', 'DELETE')({ old: like })
    })
    expect(queryClient.getQueryData(['comment-likes', 'c1'])).toEqual([])
  })

  it('invalidates the live call when a call row is inserted or updated', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    act(() => {
      handlerFor(cache(), 'calls', 'INSERT')({})
      handlerFor(cache(), 'calls', 'UPDATE')({})
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['active-call', 'c1'] })
  })

  it('routes participant INSERT, UPDATE, and DELETE events to the call caches', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const participant = { call_id: 'call-1', user_id: 'u2', cluster_id: 'c1' }
    act(() => {
      handlerFor(cache(), 'call_participants', 'INSERT')({ new: participant })
      handlerFor(cache(), 'call_participants', 'UPDATE')({ new: participant })
      handlerFor(cache(), 'call_participants', 'DELETE')({ old: participant })
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['active-call', 'c1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['call-participants', 'call-1'] })
    expect(cache().from).not.toHaveBeenCalled()
  })

  it('ignores participant events without a cluster id', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    act(() => {
      handlerFor(cache(), 'call_participants', 'INSERT')({
        new: { call_id: 'call-1', cluster_id: null },
      })
    })
    expect(spy).not.toHaveBeenCalledWith({ queryKey: ['active-call', 'c1'] })
  })

  it('refreshes meetups for every meetup event', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    act(() => {
      handlerFor(cache(), 'meetups', '*')({})
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-meetups', 'c1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['meetup-state'] })
  })

  it('filters every child-table subscription by cluster_id', () => {
    renderHook(() => useClusterChannel('c1'), { wrapper })
    const handlers = channelOf(cache()).on.mock.calls
      .filter(([kind]) => kind === 'postgres_changes')
      .map(([, config]) => config as { table?: string; filter?: string })
    for (const table of [
      'messages',
      'message_reactions',
      'signals',
      'signal_replies',
      'votes',
      'replacement_rounds',
      'cluster_members',
      'posts',
      'post_likes',
      'post_comments',
      'comment_likes',
      'calls',
      'call_participants',
      'meetups',
    ]) {
      const scoped = handlers.filter((h) => h.table === table)
      expect(scoped.length).toBeGreaterThan(0)
      for (const h of scoped) expect(h.filter).toBe('cluster_id=eq.c1')
    }
  })
})
