import type { ComponentProps, ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { CallOverlay } from './CallOverlay'
import { useCallToken, CALL_TOKEN_RATE_LIMITED, CALL_WARNING_SECONDS } from '../../../features/cluster-calls'

interface TokenState {
  isPending: boolean
  isError: boolean
  data: { token: string; url: string } | null
  error: Error | null
}

const state = vi.hoisted(() => ({
  token: {
    isPending: false,
    isError: false,
    data: null,
    error: null,
  } as TokenState,
  livekit: {} as Record<string, unknown>,
}))

vi.mock('../../../features/cluster-calls', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../features/cluster-calls')>()
  return { ...actual, useCallToken: vi.fn(() => state.token) }
})

vi.mock('@livekit/components-react', () => ({
  LiveKitRoom: (props: Record<string, unknown>) => {
    state.livekit = props
    return <div data-testid="livekit-room">{props.children as ReactNode}</div>
  },
  VideoConference: () => <div data-testid="video-conference" />,
}))

vi.mock('livekit-client', () => ({
  DisconnectReason: { DUPLICATE_IDENTITY: 'DUPLICATE_IDENTITY', CLIENT_INITIATED: 'CLIENT_INITIATED' },
}))

vi.mock('./SeatKeeper', () => ({
  SeatKeeper: () => <div data-testid="seat-keeper" />,
}))

const useCallTokenMock = vi.mocked(useCallToken)

const NOW = new Date('2026-01-01T00:10:00.000Z')

function token(overrides: Partial<TokenState>): TokenState {
  return { isPending: false, isError: false, data: null, error: null, ...overrides }
}

function renderOverlay(props: Partial<ComponentProps<typeof CallOverlay>> = {}) {
  const onHangUp = vi.fn()
  const onReplaced = vi.fn()
  const onReconnected = vi.fn()
  const utils = render(
    <CallOverlay
      callId="call-1"
      micOnJoin
      videoOnJoin={false}
      startedAt={new Date(NOW.getTime() - 65_000).toISOString()}
      expiresAt={new Date(NOW.getTime() + 10 * 60_000).toISOString()}
      onHangUp={onHangUp}
      onReplaced={onReplaced}
      onReconnected={onReconnected}
      {...props}
    />,
  )
  return { ...utils, onHangUp, onReplaced, onReconnected }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(NOW)
  state.token = token({ isPending: true })
  state.livekit = {}
  useCallTokenMock.mockClear()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('CallOverlay token states', () => {
  it('shows the joining spinner while the token query is pending', () => {
    renderOverlay()
    expect(screen.getByText(/Joining the call/)).toBeInTheDocument()
    expect(screen.queryByTestId('livekit-room')).toBeNull()
  })

  it('shows the generic join failure and closes on demand', () => {
    state.token = token({ isError: true, error: new Error('boom') })
    const { onHangUp } = renderOverlay()

    expect(screen.getByText(/Could not join the call/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onHangUp).toHaveBeenCalledTimes(1)
  })

  it('treats a missing token as a join failure', () => {
    state.token = token({ isPending: false, data: null })
    renderOverlay()
    expect(screen.getByText(/Could not join the call/)).toBeInTheDocument()
  })

  it('calls out the rate limit when the token mint was throttled', () => {
    state.token = token({ isError: true, error: new Error(CALL_TOKEN_RATE_LIMITED) })
    renderOverlay()

    expect(screen.getByText('Joining too often. Wait a minute and try again.')).toBeInTheDocument()
    expect(screen.queryByText(/Could not join the call/)).toBeNull()
  })

  it('hangs up from the header button', () => {
    state.token = token({ isPending: true })
    const { onHangUp } = renderOverlay()

    fireEvent.click(screen.getByRole('button', { name: 'Hang up' }))
    expect(onHangUp).toHaveBeenCalledTimes(1)
  })
})

describe('CallOverlay connected state', () => {
  it('passes the token, server URL and join media flags to LiveKitRoom', () => {
    state.token = token({ data: { token: 'lk-token', url: 'wss://livekit.test' } })
    renderOverlay({ micOnJoin: false, videoOnJoin: true })

    expect(useCallTokenMock).toHaveBeenCalledWith('call-1', true)
    expect(state.livekit).toMatchObject({
      serverUrl: 'wss://livekit.test',
      token: 'lk-token',
      connect: true,
      audio: false,
      video: true,
    })
    expect(screen.getByTestId('seat-keeper')).toBeInTheDocument()
    expect(screen.getByTestId('video-conference')).toBeInTheDocument()
  })

  it('routes a duplicate-identity disconnect to onReplaced', () => {
    state.token = token({ data: { token: 'lk-token', url: 'wss://livekit.test' } })
    const { onHangUp, onReplaced } = renderOverlay()

    act(() => {
      ;(state.livekit.onDisconnected as (reason: string) => void)('DUPLICATE_IDENTITY')
    })

    expect(onReplaced).toHaveBeenCalledTimes(1)
    expect(onHangUp).not.toHaveBeenCalled()
  })

  it('routes any other disconnect to onHangUp', () => {
    state.token = token({ data: { token: 'lk-token', url: 'wss://livekit.test' } })
    const { onHangUp, onReplaced } = renderOverlay()

    act(() => {
      ;(state.livekit.onDisconnected as (reason: string) => void)('CLIENT_INITIATED')
    })

    expect(onHangUp).toHaveBeenCalledTimes(1)
    expect(onReplaced).not.toHaveBeenCalled()
  })
})

describe('CallOverlay clock', () => {
  it('shows elapsed time outside the warning window', () => {
    state.token = token({ isPending: true })
    renderOverlay()

    const duration = document.querySelector('[data-e2e="call-duration"]')
    expect(duration).toHaveTextContent('1:05')
    expect(duration).toHaveClass('bg-surface-container')
  })

  it('shows time left once inside the warning window', () => {
    state.token = token({ isPending: true })
    renderOverlay({
      startedAt: new Date(NOW.getTime() - 65_000).toISOString(),
      expiresAt: new Date(NOW.getTime() + (CALL_WARNING_SECONDS - 250) * 1000).toISOString(),
    })

    const duration = document.querySelector('[data-e2e="call-duration"]')
    expect(duration).toHaveTextContent('0:50 left')
    expect(duration).toHaveClass('bg-error-container')
  })

  it('ticks the elapsed clock every second', () => {
    state.token = token({ isPending: true })
    renderOverlay({ startedAt: new Date(NOW.getTime() - 1_000).toISOString() })

    const duration = document.querySelector('[data-e2e="call-duration"]')
    expect(duration).toHaveTextContent('0:01')

    act(() => {
      vi.advanceTimersByTime(1_000)
    })
    expect(duration).toHaveTextContent('0:02')
  })

  it('hangs up once when the call budget is already spent', () => {
    state.token = token({ isPending: true })
    const { onHangUp } = renderOverlay({
      startedAt: new Date(NOW.getTime() - 60_000).toISOString(),
      expiresAt: NOW.toISOString(),
    })

    expect(onHangUp).toHaveBeenCalledTimes(1)

    act(() => {
      vi.advanceTimersByTime(3_000)
    })
    expect(onHangUp).toHaveBeenCalledTimes(1)
  })

  it('falls back to zero elapsed and no countdown when dates are invalid', () => {
    state.token = token({ isPending: true })
    renderOverlay({ startedAt: 'not-a-date', expiresAt: 'also-not-a-date' })

    const duration = document.querySelector('[data-e2e="call-duration"]')
    expect(duration).toHaveTextContent('0:00')
    expect(duration).not.toHaveTextContent('left')
  })
})
