import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import {
  useCancelMeetup,
  useCheckInMeetup,
  useClusterMeetups,
  useCreateMeetup,
  useMeetupState,
  useRsvpMeetup,
  useVoteMeetupSlot,
  type Meetup,
  type MeetupState,
} from './meetups'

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

function meetupRow(overrides: Partial<Meetup> = {}): Meetup {
  return {
    call_id: null,
    cancelled_at: null,
    cancelled_reason: null,
    cluster_id: 'c1',
    completed_at: null,
    confirmed_slot_id: null,
    created_at: '2026-01-01T00:00:00Z',
    created_by: 'u1',
    ends_at: null,
    id: 'm1',
    reminder_15m_sent_at: null,
    reminder_24h_sent_at: null,
    started_at: null,
    starts_at: null,
    status: 'voting',
    updated_at: '2026-01-01T00:00:00Z',
    voting_closes_at: '2026-01-05T00:00:00Z',
    week_label: 'Week of 5 Jan',
    ...overrides,
  }
}

function meetupState(overrides: Partial<MeetupState> = {}): MeetupState {
  return {
    meetup: meetupRow(),
    slots: [
      { id: 's1', starts_at: '2026-01-06T18:00:00Z', ends_at: '2026-01-06T20:00:00Z', vote_count: 2 },
    ],
    my_slot_id: 's1',
    my_rsvp: 'going',
    votes_cast: 1,
    going_count: 3,
    going_user_ids: ['u1', 'u2', 'u3'],
    checked_in_count: 0,
    my_feedback: null,
    voters: [{ slot_id: 's1', user_id: 'u1' }],
    quorum: 3,
    ...overrides,
  }
}

describe('meetups', () => {
  beforeEach(() => {
    queryClient = makeQueryClient()
    mockResult = initialMockResult()
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(mockResult) as never)
  })

  describe('useClusterMeetups', () => {
    it('loads current and recent meetups for a cluster', async () => {
      const rows = [meetupRow({ id: 'm1' }), meetupRow({ id: 'm2', status: 'confirmed' })]
      mockResult.value = { data: rows, error: null }
      const { result } = renderHook(() => useClusterMeetups('c1'), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual(rows)
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('get_cluster_meetups', { p_cluster_id: 'c1' })
    })

    it('normalizes a null payload to an empty list', async () => {
      mockResult.value = { data: null, error: null }
      const { result } = renderHook(() => useClusterMeetups('c1'), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual([])
    })

    it('stays idle without a cluster', () => {
      const { result } = renderHook(() => useClusterMeetups(null), { wrapper })
      expect(result.current.fetchStatus).toBe('idle')
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('stays idle when disabled with a cluster', () => {
      const { result } = renderHook(() => useClusterMeetups('c1', false), { wrapper })
      expect(result.current.fetchStatus).toBe('idle')
    })

    it('surfaces a query error', async () => {
      mockResult.value = asError('meetups_down')
      const { result } = renderHook(() => useClusterMeetups('c1'), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('meetups_down')
    })
  })

  describe('useMeetupState', () => {
    it('loads the full shaped state for one meetup', async () => {
      const state = meetupState()
      mockResult.value = { data: state, error: null }
      const { result } = renderHook(() => useMeetupState('m1'), { wrapper })
      await waitFor(() => expect(result.current.isSuccess).toBe(true))
      expect(result.current.data).toEqual(state)
      expect(result.current.data?.slots[0].vote_count).toBe(2)
      expect(result.current.data?.quorum).toBe(3)
      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('get_meetup_state', { p_meetup_id: 'm1' })
    })

    it('stays idle without a meetup', () => {
      const { result } = renderHook(() => useMeetupState(null), { wrapper })
      expect(result.current.fetchStatus).toBe('idle')
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('stays idle when disabled with a meetup', () => {
      const { result } = renderHook(() => useMeetupState('m1', false), { wrapper })
      expect(result.current.fetchStatus).toBe('idle')
    })

    it('surfaces a query error', async () => {
      mockResult.value = asError('state_down')
      const { result } = renderHook(() => useMeetupState('m1'), { wrapper })
      await waitFor(() => expect(result.current.isError).toBe(true))
      expect((result.current.error as Error).message).toBe('state_down')
    })
  })

  describe('useCreateMeetup', () => {
    it('creates a meetup with slots and a week label', async () => {
      mockResult.value = { data: 'meetup-1', error: null }
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const slots = [
        { starts_at: '2026-01-06T18:00:00Z', ends_at: '2026-01-06T20:00:00Z' },
        { starts_at: '2026-01-08T18:00:00Z', ends_at: '2026-01-08T20:00:00Z' },
      ]
      const { result } = renderHook(() => useCreateMeetup('c1'), { wrapper })

      let created: unknown
      await act(async () => {
        created = await result.current.mutateAsync({
          slots,
          votingClosesAt: '2026-01-05T12:00:00Z',
          weekLabel: 'Week of 5 Jan',
        })
      })

      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('create_meetup', {
        p_cluster_id: 'c1',
        p_slots: slots,
        p_voting_closes_at: '2026-01-05T12:00:00Z',
        p_week_label: 'Week of 5 Jan',
      })
      expect(created).toBe('meetup-1')
      expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-meetups', 'c1'] })
      expect(spy).not.toHaveBeenCalledWith({ queryKey: ['meetup-state', 'm1'] })
    })

    it('sends an undefined week label when none is given', async () => {
      const { result } = renderHook(() => useCreateMeetup('c1'), { wrapper })

      await act(async () => {
        await result.current.mutateAsync({
          slots: [{ starts_at: '2026-01-06T18:00:00Z', ends_at: '2026-01-06T20:00:00Z' }],
          votingClosesAt: '2026-01-05T12:00:00Z',
        })
      })

      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('create_meetup', {
        p_cluster_id: 'c1',
        p_slots: [{ starts_at: '2026-01-06T18:00:00Z', ends_at: '2026-01-06T20:00:00Z' }],
        p_voting_closes_at: '2026-01-05T12:00:00Z',
        p_week_label: undefined,
      })
    })

    it('rejects without a cluster and never calls the RPC', async () => {
      const { result } = renderHook(() => useCreateMeetup(null), { wrapper })
      await expect(
        result.current.mutateAsync({
          slots: [],
          votingClosesAt: '2026-01-05T12:00:00Z',
        }),
      ).rejects.toThrow('No cluster')
      expect(requireSupabaseMock).not.toHaveBeenCalled()
    })

    it('rejects when the RPC fails', async () => {
      mockResult.value = asError('create_failed')
      const { result } = renderHook(() => useCreateMeetup('c1'), { wrapper })
      await expect(
        result.current.mutateAsync({ slots: [], votingClosesAt: '2026-01-05T12:00:00Z' }),
      ).rejects.toThrow('create_failed')
    })
  })

  describe('useVoteMeetupSlot', () => {
    it('casts the vote and refreshes the meetup and its state', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => useVoteMeetupSlot('c1', 'm1'), { wrapper })

      await act(async () => {
        await result.current.mutateAsync('s1')
      })

      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('vote_meetup_slot', {
        p_meetup_id: 'm1',
        p_slot_id: 's1',
      })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-meetups', 'c1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['meetup-state', 'm1'] })
    })

    it('rejects without a meetup', async () => {
      const { result } = renderHook(() => useVoteMeetupSlot('c1', null), { wrapper })
      await expect(result.current.mutateAsync('s1')).rejects.toThrow('No meetup')
    })

    it('skips invalidation when the cluster is unknown', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => useVoteMeetupSlot(null, 'm1'), { wrapper })

      await act(async () => {
        await result.current.mutateAsync('s1')
      })

      expect(spy).not.toHaveBeenCalled()
    })

    it('rejects when the RPC fails', async () => {
      mockResult.value = asError('vote_failed')
      const { result } = renderHook(() => useVoteMeetupSlot('c1', 'm1'), { wrapper })
      await expect(result.current.mutateAsync('s1')).rejects.toThrow('vote_failed')
    })
  })

  describe('useCancelMeetup', () => {
    it('cancels the meetup and refreshes its state', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => useCancelMeetup('c1', 'm1'), { wrapper })

      await act(async () => {
        await result.current.mutateAsync()
      })

      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('cancel_meetup', { p_meetup_id: 'm1' })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-meetups', 'c1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['meetup-state', 'm1'] })
    })

    it('rejects without a meetup', async () => {
      const { result } = renderHook(() => useCancelMeetup('c1', null), { wrapper })
      await expect(result.current.mutateAsync()).rejects.toThrow('No meetup')
    })

    it('rejects when the RPC fails', async () => {
      mockResult.value = asError('cancel_failed')
      const { result } = renderHook(() => useCancelMeetup('c1', 'm1'), { wrapper })
      await expect(result.current.mutateAsync()).rejects.toThrow('cancel_failed')
    })
  })

  describe('useRsvpMeetup', () => {
    it.each(['going', 'maybe', 'declined'] as const)(
      'sends a %s RSVP and refreshes the meetup state',
      async (status) => {
        const spy = vi.spyOn(queryClient, 'invalidateQueries')
        const { result } = renderHook(() => useRsvpMeetup('c1', 'm1'), { wrapper })

        await act(async () => {
          await result.current.mutateAsync(status)
        })

        const client = requireSupabaseMock.mock.results[0].value
        expect(client.rpc).toHaveBeenCalledWith('rsvp_meetup', {
          p_meetup_id: 'm1',
          p_status: status,
        })
        expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-meetups', 'c1'] })
        expect(spy).toHaveBeenCalledWith({ queryKey: ['meetup-state', 'm1'] })
      },
    )

    it('rejects without a meetup', async () => {
      const { result } = renderHook(() => useRsvpMeetup('c1', null), { wrapper })
      await expect(result.current.mutateAsync('going')).rejects.toThrow('No meetup')
    })

    it('rejects when the RPC fails', async () => {
      mockResult.value = asError('rsvp_failed')
      const { result } = renderHook(() => useRsvpMeetup('c1', 'm1'), { wrapper })
      await expect(result.current.mutateAsync('going')).rejects.toThrow('rsvp_failed')
    })
  })

  describe('useCheckInMeetup', () => {
    it('checks in and refreshes the meetup state', async () => {
      const spy = vi.spyOn(queryClient, 'invalidateQueries')
      const { result } = renderHook(() => useCheckInMeetup('c1', 'm1'), { wrapper })

      await act(async () => {
        await result.current.mutateAsync()
      })

      const client = requireSupabaseMock.mock.results[0].value
      expect(client.rpc).toHaveBeenCalledWith('check_in_meetup', { p_meetup_id: 'm1' })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-meetups', 'c1'] })
      expect(spy).toHaveBeenCalledWith({ queryKey: ['meetup-state', 'm1'] })
    })

    it('rejects without a meetup', async () => {
      const { result } = renderHook(() => useCheckInMeetup('c1', null), { wrapper })
      await expect(result.current.mutateAsync()).rejects.toThrow('No meetup')
    })

    it('rejects when the RPC fails', async () => {
      mockResult.value = asError('checkin_failed')
      const { result } = renderHook(() => useCheckInMeetup('c1', 'm1'), { wrapper })
      await expect(result.current.mutateAsync()).rejects.toThrow('checkin_failed')
    })
  })
})
