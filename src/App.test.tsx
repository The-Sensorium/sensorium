import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import App from './App'

const h = vi.hoisted(() => ({
  dropEmailLinkEvents: vi.fn(),
  analytics: {} as { beforeSend?: unknown },
}))

vi.mock('@vercel/analytics/react', () => ({
  Analytics: (props: { beforeSend?: unknown }) => {
    h.analytics = props
    return <div data-testid="analytics" />
  },
}))
vi.mock('./lib/analytics', () => ({ dropEmailLinkEvents: h.dropEmailLinkEvents }))
vi.mock('./components/ErrorBoundary', () => ({
  ErrorBoundary: ({ children }: { children: ReactNode }) => (
    <div data-testid="error-boundary">{children}</div>
  ),
}))
vi.mock('./components/OfflineBanner', () => ({
  OfflineBanner: () => <div data-testid="offline-banner" />,
}))
vi.mock('./app/providers', () => ({
  AppProviders: ({ children }: { children: ReactNode }) => (
    <div data-testid="providers">{children}</div>
  ),
}))
vi.mock('./app/router', () => ({
  AppRouter: () => <div data-testid="app-router" />,
}))

beforeEach(() => {
  h.dropEmailLinkEvents.mockClear()
  h.analytics = {}
})

describe('App', () => {
  it('mounts the provider tree, offline banner, and router inside the error boundary', () => {
    render(<App />)

    const boundary = screen.getByTestId('error-boundary')
    const providers = within(boundary).getByTestId('providers')
    expect(within(providers).getByTestId('offline-banner')).toBeInTheDocument()
    expect(within(providers).getByTestId('app-router')).toBeInTheDocument()
  })

  it('passes the email-link filter to Vercel Analytics', () => {
    render(<App />)

    expect(screen.getByTestId('analytics')).toBeInTheDocument()
    expect(h.analytics.beforeSend).toBe(h.dropEmailLinkEvents)
  })
})
