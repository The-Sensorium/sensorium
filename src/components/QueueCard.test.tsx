import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { QueueCard, QueueProgress } from './QueueCard'

const queue = vi.hoisted(() => ({ count: 3 as number | null, isLoading: false }))

vi.mock('react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))
vi.mock('../features/matching', () => ({
  useQueueCount: () => ({ count: queue.count, isLoading: queue.isLoading }),
}))
vi.mock('./WhatsNextSteps', () => ({ WhatsNextSteps: () => null }))

const entry = { mode: 'open_mix' as const, queue_key: 'pool-1', waiting: 0 }

describe('QueueProgress', () => {
  it('shows the live count and percentage', () => {
    queue.count = 3
    queue.isLoading = false
    render(<QueueProgress mode="open_mix" queueKey="pool-1" />)
    expect(screen.getByText('3 of 8 in queue')).toBeVisible()
    expect(screen.getByText('38%')).toBeVisible()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3')
  })

  it('shows a checking label while the first count loads', () => {
    queue.count = null
    queue.isLoading = true
    render(<QueueProgress mode="open_mix" queueKey="pool-1" />)
    expect(screen.getByText('Checking…')).toBeVisible()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0')
  })
})

describe('QueueCard', () => {
  it('links to the queue and shows the open pool name', () => {
    queue.count = 3
    queue.isLoading = false
    render(<QueueCard entry={entry} />)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/queue/open_mix')
    expect(screen.getByText('Open pool')).toBeVisible()
    expect(screen.getByText('Open Mix')).toBeVisible()
  })

  it('offers leave only when a handler is provided', () => {
    queue.count = 3
    queue.isLoading = false
    const onLeave = vi.fn()
    const { rerender } = render(<QueueCard entry={entry} />)
    expect(screen.queryByRole('button', { name: /Leave/ })).toBeNull()

    rerender(<QueueCard entry={entry} onLeave={onLeave} />)
    const leave = screen.getByRole('button', { name: 'Leave Open Mix queue' })
    fireEvent.click(leave)
    expect(onLeave).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/queue/open_mix')
  })

  it('disables the leave action while leaving', () => {
    queue.count = 3
    queue.isLoading = false
    render(<QueueCard entry={entry} onLeave={vi.fn()} leaving />)
    const leave = screen.getByRole('button', { name: 'Leave Open Mix queue' })
    expect(leave).toBeDisabled()
    expect(leave).toHaveTextContent('Leaving…')
  })
})
