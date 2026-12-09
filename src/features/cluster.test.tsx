import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor, act } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useAuth } from '../app/auth-context'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import {
  CHAT_PAGE_SIZE,
  REACTIONS_PAGE_SIZE,
  afterReactionKey,
  chatImageStoragePath,
  deleteChatImage,
  useChatImageUrl,
  useClusterMessages,
  useClusterReactions,
  useDeleteMessage,
  useEditMessage,
  useIntroQuestionMap,
  useLeaveCluster,
  useLoadEarlierMessages,
  useMemberIntroAnswers,
  useMessageReads,
  useReplyTargets,
  useSendMessage,
  useToggleReaction,
  useUpdateProfile,
  useVoiceNoteUrl,
  uploadChatImage,
  uploadVoiceNote,
  voiceNoteStoragePath,
  deleteVoiceNote,
} from './cluster'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))
vi.mock('../lib/image', () => ({ prepareImage: vi.fn(async (file: File) => file) }))
vi.mock('../app/auth-context', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../app/auth-context')>()
  return {
    ...actual,
    useAuth: vi.fn(() => ({ state: 'signedIn', userId: 'u1', email: 'a@b.test' })),
  }
})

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

describe('cluster', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    useAuthMock.mockReset()
    useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.test' } as never)
  })

  it('useClusterMessages fetches the latest page and returns it oldest-first', async () => {
    mockResult.value = {
      data: [
        { id: 'm2', created_at: '2026-01-02T00:00:00Z' },
        { id: 'm1', created_at: '2026-01-01T00:00:00Z' },
      ],
      error: null,
    }
    const { result } = renderHook(() => useClusterMessages('c1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    const from = c.from('messages')
    expect(from.eq).toHaveBeenCalledWith('cluster_id', 'c1')
    expect(from.order).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(from.limit).toHaveBeenCalledWith(CHAT_PAGE_SIZE)
    expect(result.current.data?.map((m) => m.id)).toEqual(['m1', 'm2'])
  })

  it('useClusterMessages keeps earlier pages already in the cache across refetches', async () => {
    queryClient.setQueryData(['cluster-messages', 'c1'], [
      { id: 'm0', created_at: '2026-01-01T00:00:00Z' },
      { id: 'm3', created_at: '2026-01-03T00:00:00Z' },
    ])
    mockResult.value = {
      data: [
        { id: 'm1', created_at: '2026-01-02T00:00:00Z' },
        { id: 'm2', created_at: '2026-01-02T00:00:30Z' },
        { id: 'm3', created_at: '2026-01-03T00:00:00Z' },
      ],
      error: null,
    }
    const { result } = renderHook(() => useClusterMessages('c1'), { wrapper })
    // m0 precedes the fresh window so it survives the refetch; m3 is replaced,
    // not duplicated.
    await waitFor(() =>
      expect(result.current.data?.map((m) => m.id)).toEqual(['m0', 'm1', 'm2', 'm3']),
    )
  })

  it('useLoadEarlierMessages prepends an earlier page and reports hasMore', async () => {
    queryClient.setQueryData(['cluster-messages', 'c1'], [
      { id: 'm3', created_at: '2026-01-03T00:00:00Z' },
    ])
    mockResult.value = {
      data: [
        { id: 'm1', created_at: '2026-01-01T00:00:00Z' },
        { id: 'm2', created_at: '2026-01-02T00:00:00Z' },
      ],
      error: null,
    }
    const { result } = renderHook(() => useLoadEarlierMessages('c1'), { wrapper })
    result.current.mutate()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    // inclusive cursor so messages sharing the oldest timestamp aren't skipped
    expect(c.from('messages').lte).toHaveBeenCalledWith('created_at', '2026-01-03T00:00:00Z')
    expect(queryClient.getQueryData(['cluster-messages', 'c1'])).toEqual([
      { id: 'm1', created_at: '2026-01-01T00:00:00Z' },
      { id: 'm2', created_at: '2026-01-02T00:00:00Z' },
      { id: 'm3', created_at: '2026-01-03T00:00:00Z' },
    ])
    expect(result.current.data).toEqual({ added: 2, hasMore: false })
  })

  it('useLoadEarlierMessages skips the cursor when nothing is loaded yet', async () => {
    mockResult.value = { data: [{ id: 'm1', created_at: 't1' }], error: null }
    const { result } = renderHook(() => useLoadEarlierMessages('c1'), { wrapper })
    result.current.mutate()
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('messages').lte).not.toHaveBeenCalled()
    expect(result.current.data).toEqual({ added: 1, hasMore: false })
  })

  it('useSendMessage sends content through the RPC and invalidates', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useSendMessage(), { wrapper })
    result.current.mutate({ clusterId: 'c1', content: 'hi', imageUrl: 'x/y.png' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('send_message', {
      p_cluster_id: 'c1',
      p_content: 'hi',
      p_image_url: 'x/y.png',
      p_reply_to_id: undefined,
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-messages', 'c1'] })
  })

  it('useSendMessage forwards the reply target', async () => {
    const { result } = renderHook(() => useSendMessage(), { wrapper })
    result.current.mutate({ clusterId: 'c1', content: 'hi', replyToId: 'p1' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requireSupabaseMock.mock.results[0].value.rpc).toHaveBeenCalledWith('send_message', {
      p_cluster_id: 'c1',
      p_content: 'hi',
      p_image_url: undefined,
      p_reply_to_id: 'p1',
    })
  })

  it('useClusterReactions skips the read until messages are loaded', async () => {
    const { result } = renderHook(() => useClusterReactions('c1'), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual([]))
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useClusterReactions reads only reactions on messages from the oldest loaded one', async () => {
    queryClient.setQueryData(['cluster-messages', 'c1'], [
      { id: 'm1', created_at: '2026-01-01T00:00:00Z' },
      { id: 'm2', created_at: '2026-01-02T00:00:00Z' },
    ])
    mockResult.value = {
      data: [{ message_id: 'm1', user_id: 'u1', emoji: '❤️', messages: { created_at: '2026-01-01T00:00:00Z' } }],
      error: null,
    }
    const { result } = renderHook(() => useClusterReactions('c1'), { wrapper })
    await waitFor(() =>
      expect(result.current.data).toEqual([{ message_id: 'm1', user_id: 'u1', emoji: '❤️' }]),
    )
    const c = requireSupabaseMock.mock.results[0].value
    const q = c.from('message_reactions')
    expect(q.eq).toHaveBeenCalledWith('cluster_id', 'c1')
    expect(q.gte).toHaveBeenCalledWith('messages.created_at', '2026-01-01T00:00:00Z')
    expect(q.limit).toHaveBeenCalledWith(REACTIONS_PAGE_SIZE)
    expect(q.or).not.toHaveBeenCalled()
  })

  it('useClusterReactions pages past the row cap by key, starting after the last row', async () => {
    queryClient.setQueryData(['cluster-messages', 'c1'], [{ id: 'm1', created_at: '2026-01-01T00:00:00Z' }])
    const row = (i: number) => ({
      message_id: 'm1',
      user_id: `u${String(i).padStart(4, '0')}`,
      emoji: '❤️',
      messages: { created_at: 'x' },
    })
    const full = Array.from({ length: REACTIONS_PAGE_SIZE }, (_, i) => row(i))
    const client = makeSupabaseClient(mockResult)
    const q = client.from('message_reactions') as unknown as Record<'limit' | 'or', ReturnType<typeof vi.fn>>
    q.limit.mockImplementation(() => {
      mockResult.value = { data: q.limit.mock.calls.length === 1 ? full : [row(REACTIONS_PAGE_SIZE)], error: null }
      return q
    })
    requireSupabaseMock.mockReturnValue(client as never)
    const { result } = renderHook(() => useClusterReactions('c1'), { wrapper })
    await waitFor(() => expect(result.current.data).toHaveLength(REACTIONS_PAGE_SIZE + 1))
    expect(q.limit).toHaveBeenCalledTimes(2)
    expect(q.or).toHaveBeenCalledTimes(1)
    expect(q.or).toHaveBeenCalledWith(
      afterReactionKey({ message_id: 'm1', user_id: full[full.length - 1]!.user_id, emoji: '❤️' }),
    )
    expect(result.current.data!.every((r) => !('messages' in r))).toBe(true)
  })

  it('afterReactionKey selects rows after the key and quotes the emoji', () => {
    expect(afterReactionKey({ message_id: 'm1', user_id: 'u1', emoji: 'a"b\\c' })).toBe(
      'message_id.gt.m1,and(message_id.eq.m1,user_id.gt.u1),and(message_id.eq.m1,user_id.eq.u1,emoji.gt."a\\"b\\\\c")',
    )
  })

  it('useToggleReaction calls toggle_message_reaction and invalidates', async () => {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useToggleReaction('c1'), { wrapper })
    result.current.mutate({ messageId: 'm1', emoji: '❤️' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('toggle_message_reaction', {
      p_message_id: 'm1',
      p_emoji: '❤️',
    })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['cluster-reactions', 'c1'] })
  })

  it('useToggleReaction writes the caller’s reaction optimistically before the round-trip', async () => {
    const pending = new Promise<never>(() => {})
    requireSupabaseMock.mockReturnValue({ rpc: vi.fn(() => pending) } as never)
    const { result } = renderHook(() => useToggleReaction('c1'), { wrapper })
    result.current.mutate({ messageId: 'm1', emoji: '❤️' })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    const cached = queryClient.getQueryData<{ message_id: string; user_id: string; emoji: string }[]>([
      'cluster-reactions',
      'c1',
    ])
    expect(cached).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ message_id: 'm1', user_id: 'u1', emoji: '❤️' }),
      ]),
    )
  })

  it('useToggleReaction removes the caller’s reaction optimistically when present', async () => {
    queryClient.setQueryData(['cluster-reactions', 'c1'], [
      { message_id: 'm1', user_id: 'u1', emoji: '❤️', created_at: '2026-01-01T00:00:00Z' },
    ])
    const pending = new Promise<never>(() => {})
    requireSupabaseMock.mockReturnValue({ rpc: vi.fn(() => pending) } as never)
    const { result } = renderHook(() => useToggleReaction('c1'), { wrapper })
    result.current.mutate({ messageId: 'm1', emoji: '❤️' })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0))
    })
    expect(queryClient.getQueryData(['cluster-reactions', 'c1'])).toEqual([])
  })

  it('useToggleReaction rolls back the optimistic write on error', async () => {
    const prev = [
      { message_id: 'm1', user_id: 'u1', emoji: '❤️', created_at: '2026-01-01T00:00:00Z' },
    ]
    queryClient.setQueryData(['cluster-reactions', 'c1'], prev)
    requireSupabaseMock.mockReturnValue({
      rpc: vi.fn(() => Promise.resolve({ data: null, error: { message: 'boom' } })),
    } as never)
    const { result } = renderHook(() => useToggleReaction('c1'), { wrapper })
    result.current.mutate({ messageId: 'm1', emoji: '❤️' })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(queryClient.getQueryData(['cluster-reactions', 'c1'])).toEqual(prev)
  })

  it('useEditMessage updates its own message row', async () => {
    const { result } = renderHook(() => useEditMessage('c1'), { wrapper })
    result.current.mutate({ messageId: 'm1', content: 'x' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('messages').update).toHaveBeenCalledWith({ content: 'x', edited_at: expect.any(String) })
  })

  it('useDeleteMessage soft-deletes its own message', async () => {
    const { result } = renderHook(() => useDeleteMessage('c1'), { wrapper })
    result.current.mutate('m1')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('delete_message', { p_message_id: 'm1' })
  })

  it('useDeleteMessage leaves the room broadcast to the database (0219)', async () => {
    const { result } = renderHook(() => useDeleteMessage('c1'), { wrapper })
    result.current.mutate('m1')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('delete_message', { p_message_id: 'm1' })
    expect(c.channel).not.toHaveBeenCalled()
  })

  it('useDeleteMessage reclaims the image object of a soft-deleted message', async () => {
    mockResult.value = { data: 'c1/a.png', error: null }
    const { result } = renderHook(() => useDeleteMessage('c1'), { wrapper })
    result.current.mutate('m1')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from).toHaveBeenCalledWith('chat-images')
    expect(c.storage.from('chat-images').remove).toHaveBeenCalledWith(['c1/a.png'])
  })

  it('deleteChatImage removes a bare storage path', async () => {
    await deleteChatImage('c1/a.png')
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from('chat-images').remove).toHaveBeenCalledWith(['c1/a.png'])
  })

  it('deleteChatImage no-ops on null and extracts a signed-URL path', async () => {
    await deleteChatImage(null)
    expect(requireSupabaseMock).not.toHaveBeenCalled()
    await deleteChatImage('https://project.supabase.co/storage/v1/object/sign/chat-images/c1%2Fa.png?token=x')
    expect(requireSupabaseMock.mock.results[0].value.storage.from('chat-images').remove).toHaveBeenCalledWith(['c1/a.png'])
  })

  it('chatImageStoragePath passes bare paths through and strips signed-URL noise', () => {
    expect(chatImageStoragePath('c1/a.png')).toBe('c1/a.png')
    expect(chatImageStoragePath('')).toBeNull()
    expect(chatImageStoragePath(null)).toBeNull()
  })

  it('useChatImageUrl resolves a signed URL from storage', async () => {
    mockResult.value = { data: { signedUrl: 'signed://x' }, error: null }
    const { result } = renderHook(() => useChatImageUrl('c1/a.png'), { wrapper })
    await waitFor(() => expect(result.current.data).toBe('signed://x'))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from).toHaveBeenCalledWith('chat-images')
    expect(c.storage.from('chat-images').createSignedUrl).toHaveBeenCalledWith('c1/a.png', 3600)
  })

  it('useChatImageUrl throws without a signed URL', async () => {
    mockResult.value = { data: {}, error: null }
    const { result } = renderHook(() => useChatImageUrl('x'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
  })

  it('useIntroQuestionMap builds a prompt map', async () => {
    mockResult.value = { data: [{ id: 1, prompt: 'Q1' }], error: null }
    const { result } = renderHook(() => useIntroQuestionMap(), { wrapper })
    await waitFor(() => expect(result.current.data?.get(1)).toBe('Q1'))
  })

  it('useLeaveCluster invalidates the user’s clusters', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useLeaveCluster(), { wrapper })
    result.current.mutate('c1')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(spy).toHaveBeenCalledWith({ queryKey: ['my-clusters', 'u1'] })
  })

  it('useUpdateProfile invalidates the profile and member queries', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useUpdateProfile(), { wrapper })
    result.current.mutate({ display_name: 'Ally' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('profiles').eq).toHaveBeenCalledWith('id', 'u1')
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-members'] })
  })

  it('useClusterMessages falls back to the cached timeline when a refetch is empty', async () => {
    const cached = [{ id: 'm0', created_at: '2026-01-01T00:00:00Z' }]
    queryClient.setQueryData(['cluster-messages', 'c1'], cached)
    mockResult.value = { data: [], error: null }
    const { result } = renderHook(() => useClusterMessages('c1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual(cached)
  })

  it('useLoadEarlierMessages rejects when there is no cluster', async () => {
    const { result } = renderHook(() => useLoadEarlierMessages(null), { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync()).rejects.toThrow('No cluster')
    })
  })

  it('useSendMessage forwards voice-note fields to the RPC', async () => {
    const { result } = renderHook(() => useSendMessage(), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({
        clusterId: 'c1',
        content: null,
        voice: { audioUrl: 'c1/v.m4a', audioDurationSec: 4.2, audioWaveform: [0, 1, 0], audioMime: 'audio/mp4' },
      })
    })
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('send_message', {
      p_cluster_id: 'c1',
      p_content: undefined,
      p_image_url: undefined,
      p_reply_to_id: undefined,
      p_audio_url: 'c1/v.m4a',
      p_audio_duration_sec: 4.2,
      p_audio_waveform: [0, 1, 0],
      p_audio_mime: 'audio/mp4',
    })
  })

  it('useMessageReads reads one message and surfaces an error', async () => {
    mockResult.value = { data: [{ user_id: 'u1', read_at: '2026-01-01T00:00:00Z' }], error: null }
    const ok = renderHook(() => useMessageReads('c1', 'm1'), { wrapper })
    await waitFor(() => expect(ok.result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.rpc).toHaveBeenCalledWith('get_message_reads', { p_message_id: 'm1' })
    expect(ok.result.current.data?.length).toBe(1)

    mockResult.value = asError('boom')
    const bad = renderHook(() => useMessageReads('c1', 'm2'), { wrapper })
    await waitFor(() => expect(bad.result.current.isError).toBe(true))
  })

  it('useMessageReads stays idle without a message id', () => {
    const { result } = renderHook(() => useMessageReads('c1', null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('useReplyTargets dedupes ids and reads them in chunks of 50', async () => {
    const ids = Array.from({ length: 60 }, (_, i) => `m${i}`)
    mockResult.value = { data: [{ id: 'm0' }, { id: 'm1' }], error: null }
    const { result } = renderHook(() => useReplyTargets('c1', [...ids, 'm0', 'm0']), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('messages').in).toHaveBeenCalledTimes(2)
    expect(c.from('messages').in.mock.calls[0][1]).toHaveLength(50)
    expect(c.from('messages').in.mock.calls[1][1]).toHaveLength(10)
    expect(result.current.data?.get('m1')?.id).toBe('m1')
  })

  it('useReplyTargets stays idle without ids', () => {
    const { result } = renderHook(() => useReplyTargets('c1', []), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('voiceNoteStoragePath extracts bare paths and rejects unsafe values', () => {
    expect(voiceNoteStoragePath('c1/v.m4a')).toBe('c1/v.m4a')
    expect(voiceNoteStoragePath('')).toBeNull()
    expect(voiceNoteStoragePath(null)).toBeNull()
    expect(voiceNoteStoragePath('c1/../v.m4a')).toBeNull()
    expect(voiceNoteStoragePath('not-a-path')).toBeNull()
    expect(
      voiceNoteStoragePath('https://p.supabase.co/storage/v1/object/sign/voice-notes/c1%2Fv.m4a?token=t'),
    ).toBe('c1/v.m4a')
  })

  it('deleteVoiceNote no-ops on an invalid value and removes a valid path', async () => {
    await deleteVoiceNote(null)
    expect(requireSupabaseMock).not.toHaveBeenCalled()

    await deleteVoiceNote('c1/v.m4a')
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from).toHaveBeenCalledWith('voice-notes')
    expect(c.storage.from('voice-notes').remove).toHaveBeenCalledWith(['c1/v.m4a'])
  })

  it('useVoiceNoteUrl resolves a signed URL and can skip refetching', async () => {
    mockResult.value = { data: { signedUrl: 'signed://voice' }, error: null }
    const { result } = renderHook(() => useVoiceNoteUrl('c1/v.m4a', { refetch: false }), { wrapper })
    await waitFor(() => expect(result.current.data).toBe('signed://voice'))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from('voice-notes').createSignedUrl).toHaveBeenCalledWith('c1/v.m4a', 3600)
  })

  it('useVoiceNoteUrl stays idle without a path', () => {
    const { result } = renderHook(() => useVoiceNoteUrl(null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })

  it('uploadVoiceNote uploads with a safe extension fallback', async () => {
    mockResult.value = { data: {}, error: null }
    const blob = new Blob(['x'], { type: 'audio/mp4' })
    const path = await uploadVoiceNote('c1', blob, 'audio/mp4', 'M4A!')
    expect(path).toMatch(/^c1\/[^/]+\.m4a$/)
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from('voice-notes').upload).toHaveBeenCalledWith(
      path,
      blob,
      { contentType: 'audio/mp4', upsert: false },
    )
  })

  it('uploadChatImage prepares the image and uploads to chat-images', async () => {
    mockResult.value = { data: {}, error: null }
    const file = new File(['x'], 'photo.PNG', { type: 'image/png' })
    const path = await uploadChatImage('c1', file)
    expect(path).toMatch(/^c1\/[^/]+\.png$/)
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from('chat-images').upload).toHaveBeenCalledWith(
      path,
      file,
      { contentType: 'image/png' },
    )
  })

  it('useMemberIntroAnswers reads one member’s answers in question order', async () => {
    mockResult.value = { data: [{ question_id: 1, answer: 'A' }], error: null }
    const { result } = renderHook(() => useMemberIntroAnswers('c1', 'u2'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.from('intro_answers').eq).toHaveBeenCalledWith('cluster_id', 'c1')
    expect(c.from('intro_answers').eq).toHaveBeenCalledWith('user_id', 'u2')
    expect(result.current.data).toHaveLength(1)
  })

  it('useMemberIntroAnswers stays idle without a member', () => {
    const { result } = renderHook(() => useMemberIntroAnswers('c1', null), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
  })
})