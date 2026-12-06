import { describe, expect, it, vi } from 'vitest'

const getSession = vi.hoisted(() => vi.fn())
vi.mock('./supabase', () => ({ requireSupabase: () => ({ auth: { getSession } }) }))

import { DISPLAY_NAME_MAX, displayNameFromMetadata, getSignupDisplayName } from './signup-name'

describe('signup display name', () => {
  it('trims the provider name and caps it at the display name limit', () => {
    expect(displayNameFromMetadata('  Diya Rao  ')).toBe('Diya Rao')
    const long = 'A'.repeat(DISPLAY_NAME_MAX + 15)
    expect(displayNameFromMetadata(long)).toHaveLength(DISPLAY_NAME_MAX)
  })

  it('ignores missing or blank names', () => {
    expect(displayNameFromMetadata(undefined)).toBeNull()
    expect(displayNameFromMetadata('   ')).toBeNull()
    expect(displayNameFromMetadata(42)).toBeNull()
  })

  it('reads full_name from the session metadata', async () => {
    getSession.mockResolvedValue({ data: { session: { user: { user_metadata: { full_name: 'Diya Rao' } } } } })
    await expect(getSignupDisplayName()).resolves.toBe('Diya Rao')
    getSession.mockResolvedValue({ data: { session: null } })
    await expect(getSignupDisplayName()).resolves.toBeNull()
  })
})
