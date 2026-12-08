import { beforeEach, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router'
import { ConfirmEmailLinkPage } from './ConfirmEmailLinkPage'

const verifyOtp = vi.fn()
vi.mock('../../lib/supabase', () => ({
  requireSupabase: () => ({ auth: { verifyOtp } }),
}))

function Where() {
  const location = useLocation()
  return <p data-testid="where">{location.pathname + location.search}</p>
}

function OpenSecondLink() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => navigate('/auth/confirm?token_hash=hash-second&type=recovery')}>
      Open second link
    </button>
  )
}

function renderAt(url: string, strict = false) {
  const tree = (
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/auth/confirm"
          element={
            <>
              <ConfirmEmailLinkPage />
              <Where />
              <OpenSecondLink />
            </>
          }
        />
        <Route path="/entry" element={<Where />} />
        <Route path="/auth/reset-password" element={<Where />} />
      </Routes>
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree)
}

beforeEach(() => {
  verifyOtp.mockReset()
})

describe('ConfirmEmailLinkPage', () => {
  it('removes the token from the URL without spending it', () => {
    renderAt('/auth/confirm?token_hash=hash-1&type=email')
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/auth\/confirm$/)
    expect(screen.getByRole('button', { name: 'Confirm email' })).toBeInTheDocument()
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('verifies a confirmation link on click and enters the app', async () => {
    verifyOtp.mockResolvedValue({ error: null })
    renderAt('/auth/confirm?token_hash=hash-1&type=email')
    await userEvent.click(screen.getByRole('button', { name: 'Confirm email' }))
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'hash-1', type: 'email' })
    expect(await screen.findByTestId('where')).toHaveTextContent('/entry')
  })

  it('sends a recovery link to the reset password page', async () => {
    verifyOtp.mockResolvedValue({ error: null })
    renderAt('/auth/confirm?token_hash=hash-2&type=recovery')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'hash-2', type: 'recovery' })
    expect(await screen.findByTestId('where')).toHaveTextContent('/auth/reset-password')
  })

  it('shows neutral copy for an expired or used link', async () => {
    verifyOtp.mockResolvedValue({ error: { code: 'otp_expired', message: 'Email link is invalid or has expired' } })
    renderAt('/auth/confirm?token_hash=hash-3&type=recovery')
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This link has expired or was already used. Request a new one.',
    )
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute('href', '/auth/forgot-password')
  })

  it('rejects an unknown link type without calling Supabase', () => {
    renderAt('/auth/confirm?token_hash=hash-4&type=phone_change')
    expect(screen.getByRole('heading', { name: 'This link is not valid' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Confirm email|Continue/ })).not.toBeInTheDocument()
    expect(verifyOtp).not.toHaveBeenCalled()
  })

  it('spends the newest link when a second one opens on the same page', async () => {
    verifyOtp.mockResolvedValue({ error: null })
    renderAt('/auth/confirm?token_hash=hash-first&type=email', true)
    expect(screen.getByRole('button', { name: 'Confirm email' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Open second link' }))
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/auth\/confirm$/)
    await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(verifyOtp).toHaveBeenCalledTimes(1)
    expect(verifyOtp).toHaveBeenCalledWith({ token_hash: 'hash-second', type: 'recovery' })
    expect(await screen.findByTestId('where')).toHaveTextContent('/auth/reset-password')
  })

  it('verifies once on a double click', async () => {
    let resolve!: (value: { error: null }) => void
    verifyOtp.mockReturnValue(new Promise((r) => (resolve = r)))
    renderAt('/auth/confirm?token_hash=hash-dbl&type=email')
    await userEvent.dblClick(screen.getByRole('button', { name: 'Confirm email' }))
    resolve({ error: null })
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/entry'))
    expect(verifyOtp).toHaveBeenCalledTimes(1)
  })

  it('rejects a link without a token', () => {
    renderAt('/auth/confirm?type=email')
    expect(screen.getByRole('heading', { name: 'This link is not valid' })).toBeInTheDocument()
  })
})
