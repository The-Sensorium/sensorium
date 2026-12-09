import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { SeatKeeper } from './SeatKeeper'

const room = vi.hoisted(() => ({
  on: vi.fn(),
  off: vi.fn(),
  localParticipant: { sid: 'PA_seat_1' },
}))

vi.mock('@livekit/components-react', () => ({
  useRoomContext: () => room,
}))

vi.mock('livekit-client', () => ({
  RoomEvent: { Reconnected: 'reconnected' },
}))

beforeEach(() => {
  room.on.mockReset()
  room.off.mockReset()
  room.localParticipant = { sid: 'PA_seat_1' }
})

describe('SeatKeeper', () => {
  it('subscribes to room reconnects and retakes the seat with the current session id', () => {
    const onReconnected = vi.fn()
    render(<SeatKeeper onReconnected={onReconnected} />)

    expect(room.on).toHaveBeenCalledWith('reconnected', expect.any(Function))

    const handler = room.on.mock.calls[0]![1] as () => void
    act(() => handler())

    expect(onReconnected).toHaveBeenCalledWith('PA_seat_1')
  })

  it('unsubscribes from the room on unmount', () => {
    const onReconnected = vi.fn()
    const { unmount } = render(<SeatKeeper onReconnected={onReconnected} />)

    const handler = room.on.mock.calls[0]![1]
    unmount()

    expect(room.off).toHaveBeenCalledWith('reconnected', handler)
  })

  it('re-subscribes when the callback changes', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender } = render(<SeatKeeper onReconnected={first} />)

    const firstHandler = room.on.mock.calls[0]![1]
    rerender(<SeatKeeper onReconnected={second} />)

    expect(room.off).toHaveBeenCalledWith('reconnected', firstHandler)
    const nextHandler = room.on.mock.calls[1]![1] as () => void
    act(() => nextHandler())

    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledWith('PA_seat_1')
  })

  it('renders nothing', () => {
    const { container } = render(<SeatKeeper onReconnected={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
  })
})
