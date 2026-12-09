import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { AnchorHTMLAttributes, ReactNode } from 'react'
import { MfaSetupPage } from './MfaSetupPage'
import type { MfaStatus, TotpEnrollment } from '../features/staff-mfa'

const hooks = vi.hoisted(() => ({
  mobile: false,
  auth: { state: 'signedIn', userId: 'u1', email: 'a@b.test' } as { state: string },
  status: {
    data: null as MfaStatus | null,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  },
  enroll: vi.fn(),
  verify: vi.fn(),
  unenroll: vi.fn(),
  invalidate: vi.fn(),
}))

vi.mock('react-router', () => ({
  Link: ({
    to,
    children,
    ...rest
  }: { to: string; children?: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  Navigate: ({ to }: { to: string }) => <div data-testid="navigated">{to}</div>,
}))
vi.mock('../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../lib/device', () => ({ isMobileDevice: () => hooks.mobile }))
vi.mock('../app/auth-context', () => ({ useAuth: () => hooks.auth }))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: hooks.invalidate }) }))
vi.mock('../features/staff-mfa', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/staff-mfa')>()
  return {
    ...actual,
    useMfaStatus: () => hooks.status,
    enrollTotpFresh: () => hooks.enroll(),
    verifyTotpCode: (factorId: string, code: string) => hooks.verify(factorId, code),
    unenrollTotpFactor: (factorId: string) => hooks.unenroll(factorId),
  }
})

const enrollment: TotpEnrollment = {
  factorId: 'f1',
  qrCode: 'data:image/png;base64,AAAA',
  secret: 'JBSWY3DPEHPK3PXP',
  uri: 'otpauth://totp/Sensorium',
}

function status(overrides: Partial<MfaStatus> = {}): MfaStatus {
  return {
    currentLevel: 'aal1',
    nextLevel: 'aal2',
    verifiedTotpCount: 0,
    verifiedTotpIds: [],
    ...overrides,
  }
}

beforeEach(() => {
  hooks.mobile = false
  hooks.auth = { state: 'signedIn', userId: 'u1', email: 'a@b.test' }
  hooks.status = { data: status(), isLoading: false, isError: false, refetch: vi.fn() }
  hooks.enroll = vi.fn().mockResolvedValue(enrollment)
  hooks.verify = vi.fn().mockResolvedValue(undefined)
  hooks.unenroll = vi.fn().mockResolvedValue(undefined)
  hooks.invalidate.mockClear()
})

describe('MfaSetupPage guards and loading', () => {
  it('redirects mobile browsers home', () => {
    hooks.mobile = true
    render(<MfaSetupPage />)
    expect(screen.getByTestId('navigated')).toHaveTextContent('/home')
  })

  it('shows a spinner while the status loads', () => {
    hooks.status = { data: null, isLoading: true, isError: false, refetch: vi.fn() }
    render(<MfaSetupPage />)
    expect(screen.getByRole('status', { name: 'Loading' })).toBeVisible()
  })

  it('shows the status error and retries', () => {
    hooks.status = { data: null, isLoading: false, isError: true, refetch: vi.fn() }
    render(<MfaSetupPage />)

    expect(screen.getByText(/Couldn’t check your authenticators/)).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
    expect(hooks.status.refetch).toHaveBeenCalledTimes(1)
  })
})

describe('MfaSetupPage enrollment', () => {
  it('starts, shows and confirms a new authenticator', async () => {
    render(<MfaSetupPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Set up authenticator' }))
    expect(await screen.findByAltText('Authenticator QR code')).toBeVisible()
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeVisible()

    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and enable' }))

    await waitFor(() => expect(hooks.verify).toHaveBeenCalledWith('f1', '123456'))
    expect(
      await screen.findByText('Authenticator connected. Staff sign-ins will ask for a code from now on.'),
    ).toBeVisible()
    await waitFor(() =>
      expect(hooks.invalidate).toHaveBeenCalledWith({ queryKey: ['mfa', 'status', 'u1'] }),
    )
  })

  it('shows a starting state while enrollment is in flight', () => {
    hooks.enroll = vi.fn(() => new Promise(() => {}))
    render(<MfaSetupPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Set up authenticator' }))
    expect(screen.getByRole('button', { name: 'Starting...' })).toBeDisabled()
  })

  it('maps an enrollment duplicate error', async () => {
    hooks.enroll = vi.fn().mockRejectedValue(new Error('factor already exists'))
    render(<MfaSetupPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Set up authenticator' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A previous setup was left unfinished. Try again.',
    )
  })

  it('maps a verification error and keeps the enrollment open', async () => {
    hooks.verify = vi.fn().mockRejectedValue(new Error('staff_mfa_required'))
    render(<MfaSetupPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Set up authenticator' }))
    await screen.findByAltText('Authenticator QR code')
    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and enable' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Two-step verification is required for staff actions. Enter your authenticator code first.',
    )
    expect(screen.getByLabelText('6-digit code')).toBeVisible()
  })
})

describe('MfaSetupPage existing authenticators', () => {
  beforeEach(() => {
    hooks.status = {
      data: status({ verifiedTotpCount: 1, verifiedTotpIds: ['f1'] }),
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    }
  })

  it('lists the connected authenticator and links to entry', () => {
    render(<MfaSetupPage />)

    expect(screen.getByText('1 authenticator connected.')).toBeVisible()
    expect(screen.getByText('Authenticator 1')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Done' })).toHaveAttribute('href', '/entry')
  })

  it('adds another authenticator', async () => {
    render(<MfaSetupPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Add another' }))
    expect(await screen.findByText('JBSWY3DPEHPK3PXP')).toBeVisible()
    expect(hooks.enroll).toHaveBeenCalledTimes(1)
  })

  it('cancels then confirms removing the authenticator', async () => {
    render(<MfaSetupPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(screen.getByRole('dialog', { name: 'Remove authenticator?' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(hooks.unenroll).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    expect(screen.getByRole('dialog', { name: 'Remove authenticator?' })).toBeVisible()
    const confirm = document.querySelector('[data-e2e="mfa-remove-confirm"]')
    fireEvent.click(confirm as Element)

    await waitFor(() => expect(hooks.unenroll).toHaveBeenCalledWith('f1'))
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() =>
      expect(hooks.invalidate).toHaveBeenCalledWith({ queryKey: ['mfa', 'status', 'u1'] }),
    )
  })

  it('maps a removal error', async () => {
    hooks.unenroll = vi.fn().mockRejectedValue(new Error('AAL2 required'))
    render(<MfaSetupPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    const confirm = document.querySelector('[data-e2e="mfa-remove-confirm"]')
    fireEvent.click(confirm as Element)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Verify your authenticator code first, then manage your factors.',
    )
    expect(screen.getByRole('dialog', { name: 'Remove authenticator?' })).toBeVisible()
  })
})
