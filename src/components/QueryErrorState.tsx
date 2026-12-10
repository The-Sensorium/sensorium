import { AlertTriangle, RotateCw } from 'lucide-react'
import { cn } from '../lib/utils'

/**
 * Inline failure state for a data query. Use it when a query has no cached
 * data to fall back on, so a network or RLS error is shown as a failure with a
 * retry instead of falling through to a "nothing here yet" empty state.
 *
 * The retry calls the query's `refetch`; the page's loading state covers the
 * in-flight window, matching the access-guard retry pattern.
 */
export function QueryErrorState({
  message,
  onRetry,
  className,
}: {
  message: string
  onRetry: () => void
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn(
        'rounded-2xl border border-outline-variant bg-surface-container/40 p-6 text-center',
        className,
      )}
    >
      <AlertTriangle
        className="mx-auto h-5 w-5 text-on-surface-variant"
        strokeWidth={1.5}
        aria-hidden
      />
      <p className="mt-3 text-sm leading-6 text-on-surface-variant">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-pill bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container"
      >
        <RotateCw className="h-4 w-4" strokeWidth={2} aria-hidden />
        Try again
      </button>
    </div>
  )
}
