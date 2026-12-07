import { describe, expect, it, vi } from 'vitest'
import {
  CALL_FILTER_MAX_CLUSTERS,
  CALL_TOKEN_RATE_LIMITED,
  callJoinErrorMessage,
  followIncomingCalls,
  incomingCallsChannelName,
  incomingCallsFilter,
  isCallGoneError,
  pickIncomingCall,
  toCallTokenError,
  type Call,
} from './cluster-calls'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))

function ringing(overrides: Partial<Call> = {}): Call {
  return {
    id: 'call-1',
    cluster_id: 'cluster-1',
    initiated_by: 'someone',
    status: 'ringing',
    created_at: '2026-01-01T00:00:00Z',
    ended_at: null,
    expires_at: '2026-01-01T00:30:00Z',
    ...overrides,
  }
}

describe('pickIncomingCall', () => {
  it('picks the newest ringing call from someone else', () => {
    const calls = [ringing(), ringing({ id: 'call-2' })]
    expect(pickIncomingCall(calls, 'me')?.id).toBe('call-1')
  })

  it('ignores the caller own call and non-ringing calls', () => {
    expect(pickIncomingCall([ringing({ initiated_by: 'me' })], 'me')).toBeNull()
    expect(pickIncomingCall([ringing({ status: 'active' })], 'me')).toBeNull()
    expect(pickIncomingCall([ringing({ status: 'ended' })], 'me')).toBeNull()
  })

  it('returns null without a signed-in user', () => {
    expect(pickIncomingCall([ringing()], null)).toBeNull()
  })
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

describe('incomingCallsFilter', () => {
  it('follows only the given clusters, in a stable order', () => {
    expect(incomingCallsFilter(['c2', 'c1', 'c2'])).toBe('cluster_id=in.(c1,c2)')
  })

  it('returns null when there are no clusters to follow', () => {
    expect(incomingCallsFilter([])).toBeNull()
  })

  it('stays within the Realtime limit on filter values', () => {
    const ids = Array.from({ length: CALL_FILTER_MAX_CLUSTERS + 5 }, (_, i) => `c${String(i).padStart(3, '0')}`)
    const filter = incomingCallsFilter(ids)!
    expect(filter.slice('cluster_id=in.('.length, -1).split(',')).toHaveLength(CALL_FILTER_MAX_CLUSTERS)
  })
})

describe('incomingCallsChannelName', () => {
  const uuid = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`

  it('stays short for a large cluster set', () => {
    const filter = incomingCallsFilter(Array.from({ length: CALL_FILTER_MAX_CLUSTERS }, (_, i) => uuid(i)))!
    expect(incomingCallsChannelName('user-1', filter).length).toBeLessThan(40)
  })

  it('changes when the cluster set changes', () => {
    const one = incomingCallsChannelName('user-1', incomingCallsFilter([uuid(1)])!)
    const two = incomingCallsChannelName('user-1', incomingCallsFilter([uuid(1), uuid(2)])!)
    expect(one).not.toBe(two)
    expect(incomingCallsChannelName('user-1', incomingCallsFilter([uuid(2), uuid(1)])!)).toBe(two)
  })
})

describe('followIncomingCalls', () => {
  function fakeClient() {
    const channel = { on: vi.fn(), subscribe: vi.fn() }
    channel.on.mockReturnValue(channel)
    channel.subscribe.mockReturnValue(channel)
    const client = { channel: vi.fn(() => channel), removeChannel: vi.fn(async () => 'ok' as const) }
    return { client, channel }
  }

  it('filters both the insert and update bindings to the user clusters', () => {
    const { client, channel } = fakeClient()
    const onChange = vi.fn()
    const filter = incomingCallsFilter(['c1', 'c2'])!
    followIncomingCalls(client as never, 'user-1', filter, onChange)
    expect(client.channel).toHaveBeenCalledWith(incomingCallsChannelName('user-1', filter))
    expect(channel.on).toHaveBeenCalledTimes(2)
    for (const event of ['INSERT', 'UPDATE']) {
      expect(channel.on).toHaveBeenCalledWith(
        'postgres_changes',
        { event, schema: 'public', table: 'calls', filter: 'cluster_id=in.(c1,c2)' },
        onChange,
      )
    }
    expect(channel.subscribe).toHaveBeenCalledTimes(1)
  })

  it('removes the channel on cleanup', () => {
    const { client, channel } = fakeClient()
    const stop = followIncomingCalls(client as never, 'user-1', incomingCallsFilter(['c1'])!, vi.fn())
    expect(client.removeChannel).not.toHaveBeenCalled()
    stop()
    expect(client.removeChannel).toHaveBeenCalledWith(channel)
  })
})

describe('isCallGoneError', () => {
  it('matches a call that ended or never existed', () => {
    expect(isCallGoneError({ message: 'call_ended' })).toBe(true)
    expect(isCallGoneError(new Error('call_not_found'))).toBe(true)
    expect(isCallGoneError({ message: 'call_full' })).toBe(false)
    expect(isCallGoneError(null)).toBe(false)
  })
})

describe('callJoinErrorMessage', () => {
  it('explains a full call, a rate limit, and an archived cluster', () => {
    expect(callJoinErrorMessage({ message: 'call_full' }, false)).toBe('This call is full (8 people).')
    expect(callJoinErrorMessage({ message: 'rate_limited' }, true)).toMatch(/starting calls too often/)
    expect(callJoinErrorMessage(new Error('cluster_archived'), true)).toMatch(/archived/)
  })

  it('falls back to start or join copy', () => {
    expect(callJoinErrorMessage(new Error('boom'), true)).toBe('Could not start the call. Try again.')
    expect(callJoinErrorMessage('boom', false)).toBe('Could not join the call. Try again.')
  })
})
