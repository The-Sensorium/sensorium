import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { useAuth } from '../app/auth-context'
import { requireSupabase } from '../lib/supabase'
import { asError, initialMockResult, makeSupabaseClient, type MockSupabaseResult } from '../test/supabase-client'
import {
  enrollTotp,
  enrollTotpFresh,
  formatMfaError,
  listVerifiedTotpFactorIds,
  markMfaVerified,
  mfaStatusKey,
  needsMfaVerify,
  unenrollTotpFactor,
  unenrollUnverifiedTotpFactors,
  useMfaStatus,
  verifyTotpCode,
  type MfaStatus,
  type TotpEnrollment,
} from './staff-mfa'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))
vi.mock('../app/auth-context', () => ({ useAuth: vi.fn() }))

interface MfaAuthMock {
  getAuthenticatorAssuranceLevel: ReturnType<typeof vi.fn>
  listFactors: ReturnType<typeof vi.fn>
  enroll: ReturnType<typeof vi.fn>
  challenge: ReturnType<typeof vi.fn>
  verify: ReturnType<typeof vi.fn>
  unenroll: ReturnType<typeof vi.fn>
}

const requireSupabaseMock = vi.mocked(requireSupabase)
const useAuthMock = vi.mocked(useAuth)
let mockResult: { value: MockSupabaseResult }
let mfa: MfaAuthMock
let queryClient: QueryClient

function makeClient() {
  const client = makeSupabaseClient(mockResult) as unknown as { auth: { mfa: MfaAuthMock } }
  client.auth = { mfa }
  return client as never
}

function makeQueryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
}

function wrapper({ children }: { children?: ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

const enrollment: TotpEnrollment = {
  factorId: 'factor-9',
  qrCode: 'data:image/svg+xml;base64,qr',
  secret: 'JBSWY3DPEHPK3PXP',
  uri: 'otpauth://totp/Sensorium?secret=JBSWY3DPEHPK3PXP',
}

function factor(id: string, status: string, friendlyName = '', factorType = 'totp') {
  return { id, status, friendly_name: friendlyName, factor_type: factorType }
}

beforeEach(() => {
  queryClient = makeQueryClient()
  mockResult = initialMockResult()
  mfa = {
    getAuthenticatorAssuranceLevel: vi
      .fn()
      .mockResolvedValue({ data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null }),
    listFactors: vi.fn().mockResolvedValue({ data: { totp: [], all: [] }, error: null }),
    enroll: vi.fn().mockResolvedValue({
      data: { id: enrollment.factorId, totp: { qr_code: enrollment.qrCode, secret: enrollment.secret, uri: enrollment.uri } },
      error: null,
    }),
    challenge: vi.fn().mockResolvedValue({ data: { id: 'challenge-1' }, error: null }),
    verify: vi.fn().mockResolvedValue({ data: {}, error: null }),
    unenroll: vi.fn().mockResolvedValue({ data: {}, error: null }),
  }
  requireSupabaseMock.mockReset()
  requireSupabaseMock.mockReturnValue(makeClient())
  useAuthMock.mockReset()
  useAuthMock.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'staff@example.test' })
})

describe('mfaStatusKey', () => {
  it('scopes the cache entry per user', () => {
    expect(mfaStatusKey('u1')).toEqual(['mfa', 'status', 'u1'])
  })
})

describe('needsMfaVerify', () => {
  function status(currentLevel: MfaStatus['currentLevel'], nextLevel: MfaStatus['nextLevel']): MfaStatus {
    return { currentLevel, nextLevel, verifiedTotpCount: 0, verifiedTotpIds: [] }
  }

  it('requires verification only for aal1 sessions that can reach aal2', () => {
    expect(needsMfaVerify(status('aal1', 'aal2'))).toBe(true)
    expect(needsMfaVerify(status('aal2', 'aal2'))).toBe(false)
    expect(needsMfaVerify(status('aal1', 'aal1'))).toBe(false)
    expect(needsMfaVerify(status('aal2', 'aal1'))).toBe(false)
  })

  it('treats missing status as verified-enough', () => {
    expect(needsMfaVerify(null)).toBe(false)
    expect(needsMfaVerify(undefined)).toBe(false)
  })
})

describe('useMfaStatus', () => {
  it('combines assurance level with verified TOTP factors', async () => {
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null })
    mfa.listFactors.mockResolvedValue({
      data: { totp: [factor('f1', 'verified'), factor('f2', 'unverified')], all: [] },
      error: null,
    })

    const { result } = renderHook(() => useMfaStatus(), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual({
      currentLevel: 'aal1',
      nextLevel: 'aal2',
      verifiedTotpCount: 1,
      verifiedTotpIds: ['f1'],
    })
    expect(mfa.listFactors).toHaveBeenCalledTimes(1)
  })

  it('defaults missing assurance data to aal1', async () => {
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue({ data: null, error: null })

    const { result } = renderHook(() => useMfaStatus(), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toEqual({
      currentLevel: 'aal1',
      nextLevel: 'aal1',
      verifiedTotpCount: 0,
      verifiedTotpIds: [],
    })
  })

  it('surfaces assurance read failures', async () => {
    mfa.getAuthenticatorAssuranceLevel.mockResolvedValue(asError('assurance boom'))

    const { result } = renderHook(() => useMfaStatus(), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('assurance boom')
    expect(mfa.listFactors).not.toHaveBeenCalled()
  })

  it('surfaces factor listing failures', async () => {
    mfa.listFactors.mockResolvedValue(asError('factors boom'))

    const { result } = renderHook(() => useMfaStatus(), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as { message: string }).message).toBe('factors boom')
  })

  it('does not fetch while signed out', () => {
    useAuthMock.mockReturnValue({ state: 'signedOut' })

    const { result } = renderHook(() => useMfaStatus(), { wrapper })

    expect(result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })

  it('honours the enabled flag for signed-in users', () => {
    const { result } = renderHook(() => useMfaStatus(false), { wrapper })

    expect(result.current.fetchStatus).toBe('idle')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })
})

describe('enrollTotp', () => {
  it('picks the smallest free friendly name and maps the enrollment payload', async () => {
    mfa.listFactors.mockResolvedValue({
      data: { totp: [], all: [factor('a', 'unverified', 'Authenticator 1'), factor('b', 'unverified', 'Authenticator 3')] },
      error: null,
    })

    await expect(enrollTotp()).resolves.toEqual(enrollment)
    expect(mfa.enroll).toHaveBeenCalledWith({ factorType: 'totp', friendlyName: 'Authenticator 2' })
  })

  it('fails when existing factors cannot be listed', async () => {
    mfa.listFactors.mockResolvedValue(asError('list boom'))

    await expect(enrollTotp()).rejects.toMatchObject({ message: 'list boom' })
    expect(mfa.enroll).not.toHaveBeenCalled()
  })

  it('fails when the enroll call errors', async () => {
    mfa.enroll.mockResolvedValue(asError('enroll boom'))

    await expect(enrollTotp()).rejects.toMatchObject({ message: 'enroll boom' })
  })
})

describe('enrollTotpFresh', () => {
  it('returns the first successful enrollment without clearing factors', async () => {
    await expect(enrollTotpFresh()).resolves.toEqual(enrollment)
    expect(mfa.enroll).toHaveBeenCalledTimes(1)
    expect(mfa.unenroll).not.toHaveBeenCalled()
  })

  it('clears abandoned factors and retries after a duplicate name conflict', async () => {
    mfa.listFactors
      .mockResolvedValueOnce({ data: { totp: [], all: [] }, error: null })
      .mockResolvedValueOnce({
        data: { totp: [], all: [factor('stale', 'unverified', 'Authenticator 1')] },
        error: null,
      })
      .mockResolvedValueOnce({ data: { totp: [], all: [] }, error: null })
    mfa.enroll
      .mockResolvedValueOnce({ data: null, error: new Error('A factor with the friendly name already exists') })
      .mockResolvedValueOnce({
        data: { id: enrollment.factorId, totp: { qr_code: enrollment.qrCode, secret: enrollment.secret, uri: enrollment.uri } },
        error: null,
      })

    await expect(enrollTotpFresh()).resolves.toEqual(enrollment)
    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: 'stale' })
    expect(mfa.enroll).toHaveBeenCalledTimes(2)
  })

  it('rethrows non-duplicate errors without retrying', async () => {
    mfa.enroll.mockResolvedValue({ data: null, error: new Error('totp is broken') })

    await expect(enrollTotpFresh()).rejects.toMatchObject({ message: 'totp is broken' })
    expect(mfa.enroll).toHaveBeenCalledTimes(1)
    expect(mfa.unenroll).not.toHaveBeenCalled()
  })
})

describe('verifyTotpCode', () => {
  it('challenges the factor then verifies the trimmed code', async () => {
    await expect(verifyTotpCode('factor-1', ' 123456 ')).resolves.toBeUndefined()
    expect(mfa.challenge).toHaveBeenCalledWith({ factorId: 'factor-1' })
    expect(mfa.verify).toHaveBeenCalledWith({ factorId: 'factor-1', challengeId: 'challenge-1', code: '123456' })
  })

  it('fails before verifying when the challenge cannot be created', async () => {
    mfa.challenge.mockResolvedValue(asError('challenge boom'))

    await expect(verifyTotpCode('factor-1', '123456')).rejects.toMatchObject({ message: 'challenge boom' })
    expect(mfa.verify).not.toHaveBeenCalled()
  })

  it('fails when the code is rejected', async () => {
    mfa.verify.mockResolvedValue(asError('invalid code'))

    await expect(verifyTotpCode('factor-1', '000000')).rejects.toMatchObject({ message: 'invalid code' })
  })
})

describe('markMfaVerified', () => {
  function runMark(userId: string, factorId?: string) {
    const setQueryData = vi.fn()
    markMfaVerified({ setQueryData }, userId, factorId)
    expect(setQueryData).toHaveBeenCalledWith(['mfa', 'status', userId], expect.any(Function))
    const updater = setQueryData.mock.calls[0][1] as (old: MfaStatus | undefined) => MfaStatus
    return updater
  }

  it('writes AAL2 and merges the verified factor id', () => {
    const updater = runMark('u1', 'f2')
    expect(updater({ currentLevel: 'aal1', nextLevel: 'aal2', verifiedTotpCount: 1, verifiedTotpIds: ['f1'] })).toEqual({
      currentLevel: 'aal2',
      nextLevel: 'aal2',
      verifiedTotpCount: 2,
      verifiedTotpIds: ['f1', 'f2'],
    })
  })

  it('does not duplicate an id that is already cached', () => {
    const updater = runMark('u1', 'f1')
    expect(updater({ currentLevel: 'aal1', nextLevel: 'aal2', verifiedTotpCount: 1, verifiedTotpIds: ['f1'] })).toEqual({
      currentLevel: 'aal2',
      nextLevel: 'aal2',
      verifiedTotpCount: 1,
      verifiedTotpIds: ['f1'],
    })
  })

  it('keeps the existing count when no factor id is supplied', () => {
    const updater = runMark('u1')
    expect(updater({ currentLevel: 'aal1', nextLevel: 'aal2', verifiedTotpCount: 2, verifiedTotpIds: ['f1', 'f2'] })).toEqual({
      currentLevel: 'aal2',
      nextLevel: 'aal2',
      verifiedTotpCount: 2,
      verifiedTotpIds: ['f1', 'f2'],
    })
  })

  it('starts from empty state when nothing was cached', () => {
    const updater = runMark('u1')
    expect(updater(undefined)).toEqual({
      currentLevel: 'aal2',
      nextLevel: 'aal2',
      verifiedTotpCount: 0,
      verifiedTotpIds: [],
    })
  })
})

describe('listVerifiedTotpFactorIds', () => {
  it('returns only verified TOTP factor ids', async () => {
    mfa.listFactors.mockResolvedValue({
      data: { totp: [factor('f1', 'verified'), factor('f2', 'unverified')], all: [] },
      error: null,
    })

    await expect(listVerifiedTotpFactorIds()).resolves.toEqual(['f1'])
  })

  it('fails when factors cannot be listed', async () => {
    mfa.listFactors.mockResolvedValue(asError('list boom'))

    await expect(listVerifiedTotpFactorIds()).rejects.toMatchObject({ message: 'list boom' })
  })
})

describe('unenrollUnverifiedTotpFactors', () => {
  it('deletes only unverified TOTP factors from the all list', async () => {
    mfa.listFactors.mockResolvedValue({
      data: {
        totp: [factor('verified-totp', 'verified')],
        all: [
          factor('stale-totp', 'unverified'),
          factor('verified-totp', 'verified'),
          { id: 'email-factor', factor_type: 'email', status: 'unverified', friendly_name: '' },
        ],
      },
      error: null,
    })

    await expect(unenrollUnverifiedTotpFactors()).resolves.toBeUndefined()
    expect(mfa.unenroll).toHaveBeenCalledTimes(1)
    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: 'stale-totp' })
  })

  it('fails when factors cannot be listed', async () => {
    mfa.listFactors.mockResolvedValue(asError('list boom'))

    await expect(unenrollUnverifiedTotpFactors()).rejects.toMatchObject({ message: 'list boom' })
  })

  it('fails when a stale factor cannot be removed', async () => {
    mfa.listFactors.mockResolvedValue({
      data: { totp: [], all: [factor('stale', 'unverified')] },
      error: null,
    })
    mfa.unenroll.mockResolvedValue(asError('unenroll boom'))

    await expect(unenrollUnverifiedTotpFactors()).rejects.toMatchObject({ message: 'unenroll boom' })
  })
})

describe('unenrollTotpFactor', () => {
  it('removes the requested factor', async () => {
    await expect(unenrollTotpFactor('f1')).resolves.toBeUndefined()
    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: 'f1' })
  })

  it('fails when the factor cannot be removed', async () => {
    mfa.unenroll.mockResolvedValue(asError('remove boom'))

    await expect(unenrollTotpFactor('f1')).rejects.toMatchObject({ message: 'remove boom' })
  })
})

describe('formatMfaError', () => {
  it.each([
    ['staff_mfa_required', 'Two-step verification is required for staff actions. Enter your authenticator code first.'],
    ['not_authenticated', 'Sign in first, then try again.'],
    ['A factor with the friendly name "Authenticator 1" already exists', 'A previous setup was left unfinished. Try again.'],
    ['AAL2 required to unenroll a verified factor', 'Verify your authenticator code first, then manage your factors.'],
  ])('maps %s to friendly copy', (message, expected) => {
    expect(formatMfaError({ message })).toBe(expected)
  })

  it('passes unknown messages through from every input shape', () => {
    expect(formatMfaError(new Error('boom'))).toBe('boom')
    expect(formatMfaError({ message: 'boom' })).toBe('boom')
    expect(formatMfaError('boom')).toBe('boom')
    expect(formatMfaError(null)).toBe('null')
  })
})
