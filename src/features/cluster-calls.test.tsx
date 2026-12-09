import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requireSupabase } from '../lib/supabase'
import { initialMockResult, makeSupabaseClient } from '../test/supabase-client'
import {
  buildCallRoomName,
  CALL_TOKEN_FUNCTION,
  CALL_TOKEN_RATE_LIMITED,
  MAX_CALL_PARTICIPANTS,
  toCallTokenError,
  useActiveCall,
  useCallParticipants,
  useCallToken,
  useLeaveCall,
  useJoinCall,
  useRetakeCallSeat,
  useStartCall,
} from './cluster-calls'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))

const requireSupabaseMock = vi.mocked(requireSupabase)

let mockResult: { value: { data: unknown; error: unknown } }
let queryClient: QueryClient
let client: SupabaseClient

function wrapper({ children }: { children?: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  mockResult = initialMockResult()
  requireSupabaseMock.mockReset()
  client = makeSupabaseClient(mockResult)
  requireSupabaseMock.mockReturnValue(client as never)
})

describe('toCallTokenError', () => {
  it('maps HTTP 429 to the rate-limit error', () => {
    expect(toCallTokenError({ message: 'slow down', context: { status: 429 } }).message).toBe(
      CALL_TOKEN_RATE_LIMITED,
    )
    expect(toCallTokenError({ status: 429 }).message).toBe(CALL_TOKEN_RATE_LIMITED)
  })

  it('passes other errors through', () => {
    const other = new Error('not_member')
    expect(toCallTokenError(other)).toBe(other)
    expect(toCallTokenError({ status: 403 }).message).toBe('No token')
    expect(toCallTokenError(null).message).toBe('No token')
  })
})

describe('buildCallRoomName', () => {
  it('names the room after the cluster and call', () => {
    expect(buildCallRoomName('c1', 'call-1')).toBe('cluster:c1:call-1')
  })

  it('caps participants at eight', () => {
    expect(MAX_CALL_PARTICIPANTS).toBe(8)
  })
})

describe('useActiveCall', () => {
  it('returns the newest live call', async () => {
    mockResult.value = {
      data: [{ id: 'call-1', status: 'ringing' }],
      error: null,
    }
    const { result } = renderHook(() => useActiveCall('c1'), { wrapper })
    await waitFor(() => expect(result.current.data).toEqual({ id: 'call-1', status: 'ringing' }))
  })

  it('returns null when the cluster has no live call', async () => {
    mockResult.value = { data: [], error: null }
    const { result } = renderHook(() => useActiveCall('c1'), { wrapper })
    await waitFor(() => expect(result.current.data).toBeNull())
  })

  it('does not query without a cluster id', () => {
    renderHook(() => useActiveCall(null), { wrapper })
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })
})

describe('useCallParticipants', () => {
  it('returns the open participants', async () => {
    mockResult.value = { data: [{ call_id: 'call-1', user_id: 'u1' }], error: null }
    const { result } = renderHook(() => useCallParticipants('call-1'), { wrapper })
    await waitFor(() =>
      expect(result.current.data).toEqual([{ call_id: 'call-1', user_id: 'u1' }]),
    )
  })
})

describe('call mutations', () => {
  it('start_call returns the call id and refreshes the call caches', async () => {
    mockResult.value = { data: 'call-1', error: null }
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useStartCall('c1'), { wrapper })
    let callId = ''
    await act(async () => {
      callId = await result.current.mutateAsync()
    })
    expect(callId).toBe('call-1')
    expect(client.rpc).toHaveBeenCalledWith('start_call', { p_cluster_id: 'c1' })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['active-call', 'c1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['call-participants', 'call-1'] })
  })

  it('join_call joins and refreshes the call caches', async () => {
    mockResult.value = { data: 'call-1', error: null }
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useJoinCall('c1'), { wrapper })
    await act(async () => {
      await result.current.mutateAsync('call-1')
    })
    expect(client.rpc).toHaveBeenCalledWith('join_call', { p_call_id: 'call-1' })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['active-call', 'c1'] })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['call-participants', 'call-1'] })
  })

  it('retake_call_seat binds the seat to the session and refreshes the call caches', async () => {
    mockResult.value = { data: 'call-1', error: null }
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useRetakeCallSeat('c1'), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ callId: 'call-1', sessionSid: 'PA_1' })
    })
    expect(client.rpc).toHaveBeenCalledWith('retake_call_seat', { p_call_id: 'call-1', p_livekit_sid: 'PA_1' })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['call-participants', 'call-1'] })
  })

  it('retake_call_seat retries a network error', async () => {
    vi.mocked(client.rpc)
      .mockImplementationOnce(() => Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch' } }) as never)
      .mockImplementationOnce(() => Promise.resolve({ data: 'call-1', error: null }) as never)
    const { result } = renderHook(() => useRetakeCallSeat('c1'), { wrapper })
    let value: string | undefined
    await act(async () => {
      value = await result.current.mutateAsync({ callId: 'call-1', sessionSid: 'PA_1' })
    })
    expect(value).toBe('call-1')
    expect(client.rpc).toHaveBeenCalledTimes(2)
  })

  it('retake_call_seat does not retry a refused seat', async () => {
    mockResult.value = { data: null, error: { message: 'call_full' } }
    const { result } = renderHook(() => useRetakeCallSeat('c1'), { wrapper })
    await act(async () => {
      await expect(result.current.mutateAsync({ callId: 'call-1', sessionSid: 'PA_1' })).rejects.toMatchObject({
        message: 'call_full',
      })
    })
    expect(client.rpc).toHaveBeenCalledTimes(1)
  })

  it('leave_call leaves and refreshes the call caches', async () => {
    mockResult.value = { data: null, error: null }
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useLeaveCall('c1'), { wrapper })
    await act(async () => {
      await result.current.mutateAsync('call-1')
    })
    expect(client.rpc).toHaveBeenCalledWith('leave_call', { p_call_id: 'call-1' })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['active-call', 'c1'] })
  })
})

describe('useCallToken', () => {
  it('invokes the token function with the call id', async () => {
    mockResult.value = { data: { token: 'tok', url: 'wss://calls.test' }, error: null }
    const { result } = renderHook(() => useCallToken('call-1'), { wrapper })
    await waitFor(() =>
      expect(result.current.data).toEqual({ token: 'tok', url: 'wss://calls.test' }),
    )
    expect(client.functions.invoke).toHaveBeenCalledWith(CALL_TOKEN_FUNCTION, {
      body: { call_id: 'call-1' },
    })
  })

  it('throws when the function reports an error or no token', async () => {
    mockResult.value = { data: null, error: { message: 'not_member' } }
    const { result } = renderHook(() => useCallToken('call-1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
  })

  it('throws a rate-limit error on HTTP 429', async () => {
    mockResult.value = {
      data: null,
      error: { message: 'rate_limited', context: { status: 429 } },
    }
    const { result } = renderHook(() => useCallToken('call-1'), { wrapper })
    await waitFor(() => expect(result.current.error?.message).toBe(CALL_TOKEN_RATE_LIMITED))
  })

  it('does not fetch without a call id', () => {
    renderHook(() => useCallToken(null), { wrapper })
    expect(client.functions.invoke).not.toHaveBeenCalled()
  })
})

describe('cluster call extra coverage', () => {
  it('exposes the warning window and token stale time', async () => {
    const { CALL_WARNING_SECONDS, CALL_TOKEN_STALE_MS } = await import('./cluster-calls')
    expect(CALL_WARNING_SECONDS).toBe(300)
    expect(CALL_TOKEN_STALE_MS).toBe(8 * 60_000)
  })

  it('toCallTokenError handles plain values and unusable status shapes', () => {
    expect(toCallTokenError('boom').message).toBe('No token')
    expect(toCallTokenError(undefined).message).toBe('No token')
    expect(toCallTokenError({ status: '429' }).message).toBe('No token')
    expect(toCallTokenError({ context: { status: '429' } }).message).toBe('No token')
    expect(toCallTokenError({ context: null }).message).toBe('No token')
    expect(toCallTokenError({ status: 500 }).message).toBe('No token')
  })

  it('useActiveCall surfaces query errors', async () => {
    mockResult.value = { data: null, error: { message: 'calls down' } }
    const { result } = renderHook(() => useActiveCall('c1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('calls down')
  })

  it('useActiveCall respects the enabled flag but keeps the id', () => {
    renderHook(() => useActiveCall('c1', false), { wrapper })
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useCallParticipants defaults null data to [] and surfaces errors', async () => {
    mockResult.value = { data: null, error: null }
    const first = renderHook(() => useCallParticipants('call-1'), { wrapper })
    await waitFor(() => expect(first.result.current.data).toEqual([]))

    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    mockResult.value = { data: null, error: { message: 'participants down' } }
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    const second = renderHook(() => useCallParticipants('call-1'), { wrapper })
    await waitFor(() => expect(second.result.current.isError).toBe(true))
  })

  it('useCallParticipants stays disabled without a call or when turned off', () => {
    renderHook(() => useCallParticipants(null), { wrapper })
    renderHook(() => useCallParticipants('call-1', false), { wrapper })
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useStartCall rejects without a cluster', async () => {
    const { result } = renderHook(() => useStartCall(null), { wrapper })
    await expect(result.current.mutateAsync()).rejects.toThrow('No cluster')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('useStartCall surfaces RPC errors', async () => {
    mockResult.value = { data: null, error: { message: 'start_failed' } }
    const { result } = renderHook(() => useStartCall('c1'), { wrapper })
    await expect(result.current.mutateAsync()).rejects.toMatchObject({ message: 'start_failed' })
  })

  it('useJoinCall skips cache refreshes without a cluster id', async () => {
    mockResult.value = { data: 'call-1', error: null }
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useJoinCall(null), { wrapper })
    await act(async () => {
      await result.current.mutateAsync('call-1')
    })
    expect(spy).not.toHaveBeenCalled()
  })

  it('useJoinCall surfaces RPC errors', async () => {
    mockResult.value = { data: null, error: { message: 'not_member' } }
    const { result } = renderHook(() => useJoinCall('c1'), { wrapper })
    await expect(result.current.mutateAsync('call-1')).rejects.toMatchObject({ message: 'not_member' })
  })

  it('useRetakeCallSeat skips cache refreshes without a cluster id', async () => {
    mockResult.value = { data: 'call-1', error: null }
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useRetakeCallSeat(null), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ callId: 'call-1', sessionSid: 'PA_1' })
    })
    expect(spy).not.toHaveBeenCalled()
  })

  it('useLeaveCall skips cache refreshes without a cluster id and surfaces errors', async () => {
    mockResult.value = { data: null, error: null }
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useLeaveCall(null), { wrapper })
    await act(async () => {
      await result.current.mutateAsync('call-1')
    })
    expect(spy).not.toHaveBeenCalled()

    queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    mockResult.value = { data: null, error: { message: 'leave_failed' } }
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
    const failing = renderHook(() => useLeaveCall('c1'), { wrapper })
    await expect(failing.result.current.mutateAsync('call-1')).rejects.toMatchObject({
      message: 'leave_failed',
    })
  })

  it('useCallToken requires both a token and a url', async () => {
    mockResult.value = { data: { token: 'tok' }, error: null }
    const { result } = renderHook(() => useCallToken('call-1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('No token')
  })

  it('useCallToken respects the enabled flag with a call id', () => {
    renderHook(() => useCallToken('call-1', false), { wrapper })
    expect(client.functions.invoke).not.toHaveBeenCalled()
  })

  it('useCallToken passes a non-429 function error through', async () => {
    const failure = new Error('not_member')
    mockResult.value = { data: null, error: failure as unknown }
    const { result } = renderHook(() => useCallToken('call-1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('not_member')
  })
})
