import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { StaffMfaBanner } from './StaffMfaBanner'
import type { MyAccessRow } from '../features/access'
import { useMfaStatus } from '../features/staff-mfa'

const mfa = vi.hoisted(() => ({
  status: {
    isLoading: false,
    isError: false,
    data: { verifiedTotpCount: 0 },
  },
}))

vi.mock('../features/staff-mfa', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/staff-mfa')>()
  return { ...actual, useMfaStatus: vi.fn(() => mfa.status) }
})

const useMfaStatusMock = vi.mocked(useMfaStatus)

function access(capabilities: string[]): MyAccessRow {
  return { capabilities } as unknown as MyAccessRow
}

function renderBanner(row: MyAccessRow) {
  return render(
    <MemoryRouter>
      <StaffMfaBanner access={row} />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  useMfaStatusMock.mockClear()
  mfa.status = { isLoading: false, isError: false, data: { verifiedTotpCount: 0 } }
})

describe('StaffMfaBanner', () => {
  it('renders nothing while the MFA status is loading', () => {
    mfa.status = { isLoading: true, isError: false, data: null }
    const { container } = renderBanner(access(['can_moderate']))
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing when the MFA status fails', () => {
    mfa.status = { isLoading: false, isError: true, data: null }
    const { container } = renderBanner(access(['can_moderate']))
    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing for accounts without the moderator capability and does not request MFA', () => {
    const { container } = renderBanner(access([]))
    expect(container).toBeEmptyDOMElement()
    expect(useMfaStatusMock).toHaveBeenCalledWith(false)
  })

  it('nudges staff with no verified authenticator and links to setup', () => {
    renderBanner(access(['can_moderate']))

    expect(
      screen.getByText('Staff sign-ins will soon require two-step verification.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Set it up now' })).toHaveAttribute('href', '/mfa-setup')
    expect(useMfaStatusMock).toHaveBeenCalledWith(true)
  })

  it('treats a missing verified count as zero and still nudges', () => {
    mfa.status = { isLoading: false, isError: false, data: {} }
    renderBanner(access(['can_moderate']))
    expect(screen.getByRole('link', { name: 'Set it up now' })).toBeInTheDocument()
  })

  it('hides the nudge once a verified authenticator exists', () => {
    mfa.status = { isLoading: false, isError: false, data: { verifiedTotpCount: 1 } }
    const { container } = renderBanner(access(['can_moderate']))
    expect(container).toBeEmptyDOMElement()
  })
})
