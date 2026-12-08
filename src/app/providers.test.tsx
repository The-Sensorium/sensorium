import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { SupabaseProvider } from './providers'

type Listener = (event: string, session: Session | null) => void

const mocks = vi.hoisted(() => ({
  listeners: [] as Array<(event: string, session: unknown) => void>,
  getSession: (() => Promise.resolve({ data: { session: null } })) as () => Promise<unknown>,
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: () => mocks.getSession(),
      onAuthStateChange: (cb: Listener) => {
        mocks.listeners.push(cb as (event: string, session: unknown) => void)
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
    },
  },
}))

const KEY = ['cluster-messages', 'c1']

function session(userId: string): Session {
  return { user: { id: userId, email: `${userId}@example.test` } } as unknown as Session
}

function emit(event: string, s: Session | null) {
  act(() => {
    for (const listener of mocks.listeners) listener(event, s)
  })
}

function renderProvider() {
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <SupabaseProvider>
        <div />
      </SupabaseProvider>
    </QueryClientProvider>,
  )
  return client
}

describe('SupabaseProvider query cache', () => {
  beforeEach(() => {
    mocks.listeners.length = 0
  })

  it('keeps the cache across token refreshes and clears it on sign-out', () => {
    const client = renderProvider()
    emit('INITIAL_SESSION', session('u1'))
    client.setQueryData(KEY, ['m1'])

    emit('TOKEN_REFRESHED', session('u1'))
    expect(client.getQueryData(KEY)).toEqual(['m1'])

    emit('SIGNED_OUT', null)
    expect(client.getQueryData(KEY)).toBeUndefined()
  })

  it('clears the cache when a different account signs in', () => {
    const client = renderProvider()
    emit('INITIAL_SESSION', session('u1'))
    client.setQueryData(KEY, ['m1'])

    emit('SIGNED_IN', session('u2'))
    expect(client.getQueryData(KEY)).toBeUndefined()
  })
})
