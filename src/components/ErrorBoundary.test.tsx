import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ErrorBoundary } from './ErrorBoundary'

const { captureException } = vi.hoisted(() => ({ captureException: vi.fn() }))

vi.mock('@sentry/react', () => ({ captureException }))

const { isChunkLoadError } = vi.hoisted(() => ({ isChunkLoadError: vi.fn(() => false) }))

vi.mock('../lib/chunk-recovery', () => ({ isChunkLoadError }))

let shouldThrow = false

function Bomb() {
  if (shouldThrow) throw new Error('boom')
  return <p>Recovered content</p>
}

let errorSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  shouldThrow = false
  captureException.mockClear()
  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  errorSpy.mockRestore()
  vi.unstubAllGlobals()
})

describe('ErrorBoundary', () => {
  it('renders children while there is no error', () => {
    render(
      <ErrorBoundary>
        <p>All good</p>
      </ErrorBoundary>,
    )

    expect(screen.getByText('All good')).toBeInTheDocument()
  })

  it('shows the fallback screen and logs the error when a child throws', () => {
    shouldThrow = true

    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/')
    expect(errorSpy).toHaveBeenCalledWith(
      'Sensorium error boundary caught an error.',
      expect.objectContaining({ message: 'boom' }),
      expect.anything(),
    )
    expect(captureException).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'boom' }),
      expect.objectContaining({
        contexts: { react: { componentStack: expect.anything() } },
      }),
    )
  })

  it('resets the error state and re-renders children when Try again is clicked', () => {
    shouldThrow = true
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )
    expect(screen.getByText('Something went wrong')).toBeInTheDocument()

    shouldThrow = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
    expect(screen.getByText('Recovered content')).toBeInTheDocument()
  })

  it('reloads the page when Try again follows a failed code download', () => {
    const reload = vi.fn()
    vi.stubGlobal('location', { reload })
    isChunkLoadError.mockReturnValueOnce(true)
    shouldThrow = true
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))

    expect(reload).toHaveBeenCalledTimes(1)
  })
})
