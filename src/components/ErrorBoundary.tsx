import * as Sentry from '@sentry/react'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { isChunkLoadError } from '../lib/chunk-recovery'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

/**
 * Catches render errors anywhere below it, logs the stack for the console/telemetry,
 * and shows a friendly recovery screen instead of a blank page.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    Sentry.captureException(error, {
      contexts: { react: { componentStack: info.componentStack } },
    })
    console.error('Sensorium error boundary caught an error.', error, info.componentStack)
  }

  // lazy() keeps a failed import, so only a reload can fetch that file again.
  retry = () => {
    if (this.state.error && isChunkLoadError(this.state.error)) window.location.reload()
    else this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-md flex-col items-center justify-center px-4 text-center">
        <p className="font-display text-5xl">😕</p>
        <h1 className="mt-4 text-2xl font-semibold text-on-surface">Something went wrong</h1>
        <p className="mt-2 text-sm leading-6 text-on-surface-variant">
          An unexpected error occurred. Please try refreshing, or go back if it keeps happening.
        </p>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={this.retry}
            className="inline-flex min-h-[48px] items-center rounded-pill bg-primary px-5 py-3 text-sm font-semibold text-on-primary hover:bg-primary-container"
          >
            Try again
          </button>
          <a href="/" className="inline-flex min-h-[44px] items-center rounded-pill border border-outline-variant px-5 py-2.5 text-sm font-semibold text-on-surface-variant hover:text-on-surface">
            Back to home
          </a>
        </div>
      </main>
    )
  }
}