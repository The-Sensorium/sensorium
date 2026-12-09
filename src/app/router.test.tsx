import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { AppRouter } from './router'

const guardState = vi.hoisted(() => ({
  auth: 'allow' as 'allow' | 'deny',
  guest: 'allow' as 'allow' | 'deny',
  memberShell: 'allow' as 'allow' | 'deny',
  role: 'allow' as 'allow' | 'deny',
}))

vi.mock('./guards', async () => {
  const { Navigate } = await import('react-router')
  return {
    RequireAuth: ({ children }: { children: ReactNode }) =>
      guardState.auth === 'allow' ? <>{children}</> : <Navigate to="/auth/login" replace />,
    RequireGuest: ({ children }: { children: ReactNode }) =>
      guardState.guest === 'allow' ? <>{children}</> : <Navigate to="/entry" replace />,
    RequireActiveAccount: ({ children }: { children: ReactNode }) => <>{children}</>,
    RequireCapability: ({ children }: { children: ReactNode }) => <>{children}</>,
    RequireRestricted: ({ children }: { children: ReactNode }) => <>{children}</>,
    RequireSessionRole: ({ children }: { children: ReactNode }) =>
      guardState.role === 'allow' ? <>{children}</> : <Navigate to="/select-role" replace />,
    RequireMemberShell: ({ children }: { children: ReactNode }) =>
      guardState.memberShell === 'allow' ? <>{children}</> : <Navigate to="/restricted" replace />,
    SessionRoleEntry: () => <div>session-role-entry</div>,
  }
})

vi.mock('./layouts/AppShell', async () => {
  const { Outlet } = await import('react-router')
  return { AppShell: () => <div data-testid="app-shell"><Outlet /></div> }
})
vi.mock('./layouts/PublicLayout', async () => {
  const { Outlet } = await import('react-router')
  return { PublicLayout: () => <div data-testid="public-layout"><Outlet /></div> }
})
vi.mock('./layouts/ClusterLayout', async () => {
  const { Outlet } = await import('react-router')
  return { ClusterLayout: () => <div data-testid="cluster-layout"><Outlet /></div> }
})
vi.mock('./layouts/ModeratorLayout', async () => {
  const { Outlet } = await import('react-router')
  return { ModeratorLayout: () => <div data-testid="moderator-layout"><Outlet /></div> }
})
vi.mock('./layouts/AdminLayout', async () => {
  const { Outlet } = await import('react-router')
  return { AdminLayout: () => <div data-testid="admin-layout"><Outlet /></div> }
})

vi.mock('../pages/LandingPage', () => ({ LandingPage: () => <div>landing-page</div> }))
vi.mock('../pages/NotFoundPage', () => ({ NotFoundPage: () => <div>not-found-page</div> }))
vi.mock('../pages/PrivacyPolicyPage', () => ({ PrivacyPolicyPage: () => <div>privacy-page</div> }))
vi.mock('../pages/TermsPage', () => ({ TermsPage: () => <div>terms-page</div> }))
vi.mock('../pages/ChildSafetyPage', () => ({ ChildSafetyPage: () => <div>child-safety-page</div> }))

vi.mock('../pages/HomePage', () => ({ HomePage: () => <div>home-page</div> }))
vi.mock('../pages/ClustersPage', () => ({ ClustersPage: () => <div>clusters-page</div> }))
vi.mock('../pages/auth/LoginPage', () => ({ LoginPage: () => <div>login-page</div> }))
vi.mock('../pages/auth/SignUpPage', () => ({ SignUpPage: () => <div>signup-page</div> }))
vi.mock('../pages/SessionRolePage', () => ({ SessionRolePage: () => <div>select-role-page</div> }))
vi.mock('../pages/RestrictedAccountPage', () => ({
  RestrictedAccountPage: () => <div>restricted-page</div>,
}))
vi.mock('../pages/cluster/AppearanceView', () => ({
  AppearanceView: () => <div>appearance-view</div>,
}))

function renderAt(path: string) {
  window.history.replaceState(null, '', path)
  return render(<AppRouter />)
}

beforeEach(() => {
  guardState.auth = 'allow'
  guardState.guest = 'allow'
  guardState.memberShell = 'allow'
  guardState.role = 'allow'
})

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('AppRouter public routes', () => {
  it('renders the landing page at the root', () => {
    renderAt('/')
    expect(screen.getByText('landing-page')).toBeInTheDocument()
  })

  it('renders the eager public legal pages', () => {
    const { unmount } = renderAt('/privacy-policy')
    expect(screen.getByText('privacy-page')).toBeInTheDocument()
    unmount()

    const terms = renderAt('/terms')
    expect(screen.getByText('terms-page')).toBeInTheDocument()
    terms.unmount()

    renderAt('/child-safety')
    expect(screen.getByText('child-safety-page')).toBeInTheDocument()
  })

  it('renders the not-found page for unknown paths', () => {
    renderAt('/definitely/not/a/route')
    expect(screen.getByText('not-found-page')).toBeInTheDocument()
  })
})

describe('AppRouter guest routes', () => {
  it('renders the login page for signed-out visitors when guests are allowed', async () => {
    guardState.auth = 'deny'
    guardState.guest = 'allow'
    renderAt('/home')

    expect(await screen.findByText('login-page')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/auth/login')
    expect(screen.getByTestId('public-layout')).toBeInTheDocument()
  })

  it('sends signed-in users away from the signup page to the role entry', async () => {
    guardState.guest = 'deny'
    renderAt('/auth/signup')

    expect(await screen.findByText('session-role-entry')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/entry')
  })
})

describe('AppRouter authenticated routes', () => {
  it('renders member pages inside the app shell', async () => {
    renderAt('/home')

    expect(await screen.findByText('home-page')).toBeInTheDocument()
    expect(screen.getByTestId('app-shell')).toBeInTheDocument()
  })

  it('redirects /discovery to the clusters directory', async () => {
    renderAt('/discovery')

    expect(await screen.findByText('clusters-page')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/clusters')
  })

  it('nests the cluster appearance route under the cluster layout', async () => {
    renderAt('/cluster/c1/appearance')

    expect(await screen.findByText('appearance-view')).toBeInTheDocument()
    expect(screen.getByTestId('cluster-layout')).toBeInTheDocument()
    expect(screen.getByTestId('app-shell')).toBeInTheDocument()
  })

  it('redirects a denied member shell to the restricted screen', async () => {
    guardState.memberShell = 'deny'
    renderAt('/home')

    expect(await screen.findByText('restricted-page')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/restricted')
  })

  it('redirects a member away from a staff shell they did not select', async () => {
    guardState.role = 'deny'
    renderAt('/moderator')

    expect(await screen.findByText('select-role-page')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/select-role')
  })
})
