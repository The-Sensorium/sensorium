import { describe, expect, it, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MfaVerifyPage } from './MfaVerifyPage'

const hooks = vi.hoisted(() => ({
  useMfaStatus: vi.fn(),
  useQueryClient: vi.fn(),
  navigate: vi.fn(),
  listFactors: vi.fn(),
  verify: vi.fn(),
  markVerified: vi.fn(),
}))

vi.mock('react-router', () => ({
  Navigate: ({ to }: { to: string }) => <div data-testid="navigated">{to}</div>,
  useNavigate: () => hooks.navigate,
}))
vi.mock('@tanstack/react-query', () => ({ useQueryClient: hooks.useQueryClient }))
vi.mock('../lib/device', () => ({ isMobileDevice: () => false }))
vi.mock('../app/auth-context', () => ({
  useAuth: () => ({ state: 'signedIn', userId: 'u1', email: 'a@b.test' }),
}))
vi.mock('../features/staff-mfa', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../features/staff-mfa')>()),
  useMfaStatus: hooks.useMfaStatus,
  listVerifiedTotpFactorIds: () => hooks.listFactors(),
  verifyTotpCode: (factorId: string, code: string) => hooks.verify(factorId, code),
  markMfaVerified: (queryClient: unknown, userId: string, factorId?: string) =>
    hooks.markVerified(queryClient, userId, factorId),
}))

describe('MfaVerifyPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.useQueryClient.mockReturnValue({ invalidateQueries: vi.fn(), refetchQueries: vi.fn() })
    hooks.listFactors.mockResolvedValue(['f1'])
    hooks.verify.mockResolvedValue(undefined)
    hooks.markVerified.mockReturnValue(undefined)
  })

  it('keeps the spinner between retry attempts instead of bouncing to /entry', () => {
    hooks.useMfaStatus.mockReturnValue({
      data: undefined,
      error: null,
      isPending: true,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    })
    const { container } = render(<MfaVerifyPage />)
    expect(container.querySelector('.animate-spin')).not.toBeNull()
    expect(screen.queryByTestId('navigated')).not.toBeInTheDocument()
    expect(screen.queryByText('Check your authenticator')).not.toBeInTheDocument()
  })

  it('routes to /entry once the status resolves as not needing verification', () => {
    hooks.useMfaStatus.mockReturnValue({
      data: { currentLevel: 'aal1', nextLevel: 'aal1', verifiedTotpCount: 0, verifiedTotpIds: [] },
      error: null,
      isPending: false,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    })
    render(<MfaVerifyPage />)
    expect(screen.getByTestId('navigated')).toHaveTextContent('/entry')
  })

  it('renders the form when verification is needed', () => {
    hooks.useMfaStatus.mockReturnValue({
      data: { currentLevel: 'aal1', nextLevel: 'aal2', verifiedTotpCount: 1, verifiedTotpIds: ['f1'] },
      error: null,
      isPending: false,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    })
    render(<MfaVerifyPage />)
    expect(screen.getByText('Check your authenticator')).toBeInTheDocument()
    expect(screen.queryByTestId('navigated')).not.toBeInTheDocument()
  })
})

function verifyStatus() {
  return {
    data: { currentLevel: 'aal1', nextLevel: 'aal2', verifiedTotpCount: 1, verifiedTotpIds: ['f1'] },
    error: null,
    isPending: false,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }
}

describe('MfaVerifyPage verification flow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    hooks.useQueryClient.mockReturnValue({ invalidateQueries: vi.fn(), refetchQueries: vi.fn() })
    hooks.listFactors.mockResolvedValue(['f1'])
    hooks.verify.mockResolvedValue(undefined)
    hooks.markVerified.mockReturnValue(undefined)
  })

  it('shows the error state and retries the status read', () => {
    const refetch = vi.fn()
    hooks.useMfaStatus.mockReturnValue({
      data: undefined,
      error: new Error('offline'),
      isPending: false,
      isLoading: false,
      isError: true,
      refetch,
    })
    render(<MfaVerifyPage />)

    expect(screen.getByRole('heading', { name: 'Couldn’t check verification status' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
    expect(refetch).toHaveBeenCalledTimes(1)
  })

  it('verifies the first factor, marks the cache and routes to entry', async () => {
    hooks.useMfaStatus.mockReturnValue(verifyStatus())
    const queryClient = { invalidateQueries: vi.fn(), refetchQueries: vi.fn() }
    hooks.useQueryClient.mockReturnValue(queryClient)
    render(<MfaVerifyPage />)

    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))

    await waitFor(() => expect(hooks.verify).toHaveBeenCalledWith('f1', '123456'))
    expect(hooks.markVerified).toHaveBeenCalledWith(queryClient, 'u1', 'f1')
    await waitFor(() => expect(hooks.navigate).toHaveBeenCalledWith('/entry', { replace: true }))
  })

  it('maps a failed verification and stays on the page', async () => {
    hooks.useMfaStatus.mockReturnValue(verifyStatus())
    hooks.verify.mockRejectedValue(new Error('staff_mfa_required'))
    render(<MfaVerifyPage />)

    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Two-step verification is required for staff actions. Enter your authenticator code first.',
    )
    expect(hooks.navigate).not.toHaveBeenCalled()
    expect(hooks.markVerified).not.toHaveBeenCalled()
  })

  it('reports a missing factor instead of submitting', async () => {
    hooks.useMfaStatus.mockReturnValue(verifyStatus())
    hooks.listFactors.mockResolvedValue([])
    render(<MfaVerifyPage />)

    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No authenticator enrolled. Set one up first.',
    )
    expect(hooks.verify).not.toHaveBeenCalled()
  })

  it('shows a verifying state while the code check runs', async () => {
    hooks.useMfaStatus.mockReturnValue(verifyStatus())
    hooks.verify.mockReturnValue(new Promise(() => {}))
    render(<MfaVerifyPage />)

    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }))

    const submit = await screen.findByRole('button', { name: 'Verifying...' })
    expect(submit).toBeDisabled()
  })
})
