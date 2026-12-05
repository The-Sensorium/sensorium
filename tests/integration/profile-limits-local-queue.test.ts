import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { adminClient, anonClient, cleanup, createUser, onboardUser, type TestUser } from './helpers'

// Guards migration 0228: profile text limits and atomic Local Radius changes.
describe('profile limits and atomic local queue', () => {
  const admin = adminClient()
  const userIds: string[] = []

  beforeEach(() => {
    userIds.length = 0
  })

  afterEach(async () => {
    await cleanup(admin, [], userIds)
  })

  async function member(prefix: string, opts: { localArea?: string; localRadiusKm?: number } = {}): Promise<TestUser> {
    const u = await createUser(admin, prefix)
    userIds.push(u.id)
    await onboardUser(admin, u.id, { dob: '1995-04-12', countryCode: 'PT', ...opts })
    return u
  }

  async function profile(id: string) {
    const { data } = await admin
      .from('profiles')
      .select('display_name, local_area, local_country_code, local_radius_km')
      .eq('id', id)
      .single()
    return data!
  }

  async function localEntry(id: string) {
    const { data } = await admin
      .from('queue_entries')
      .select('queue_key')
      .eq('user_id', id)
      .eq('mode', 'local')
      .maybeSingle()
    return data
  }

  describe('profile text limits', () => {
    it('refuses a display name over 60 characters or blank', async () => {
      const u = await member('pl-name')
      const { error: long } = await u.client.from('profiles').update({ display_name: 'x'.repeat(61) }).eq('id', u.id)
      expect(long).not.toBeNull()
      const { error: blank } = await u.client.from('profiles').update({ display_name: '   ' }).eq('id', u.id)
      expect(blank).not.toBeNull()
      const { error: ok } = await u.client.from('profiles').update({ display_name: 'x'.repeat(60) }).eq('id', u.id)
      expect(ok).toBeNull()
    })

    it('refuses a local area over 120 characters', async () => {
      const u = await member('pl-area')
      const { error } = await u.client.from('profiles').update({ local_area: 'a'.repeat(121) }).eq('id', u.id)
      expect(error).not.toBeNull()
    })
  })

  describe('join_queue local radius', () => {
    it('saves the radius it is given together with the queue spot', async () => {
      const u = await member('pl-join', { localArea: 'lisbon', localRadiusKm: 50 })
      const { error } = await u.client.rpc('join_queue', { p_mode: 'local', p_radius_km: 10 })
      expect(error).toBeNull()
      expect((await profile(u.id)).local_radius_km).toBe(10)
      expect((await localEntry(u.id))?.queue_key).toBe('PT:lisbon:10')
    })

    it('keeps the old radius and queue spot when the join is refused', async () => {
      const u = await member('pl-cool', { localArea: 'lisbon', localRadiusKm: 50 })
      const { error: first } = await u.client.rpc('join_queue', { p_mode: 'local', p_radius_km: 50 })
      expect(first).toBeNull()
      const before = await localEntry(u.id)

      await admin
        .from('mode_cooldowns')
        .insert({ user_id: u.id, mode: 'local', available_at: new Date(Date.now() + 3_600_000).toISOString() })

      const { error } = await u.client.rpc('join_queue', { p_mode: 'local', p_radius_km: 100 })
      expect(error?.message).toContain('cooldown_active')
      expect((await profile(u.id)).local_radius_km).toBe(50)
      expect(await localEntry(u.id)).toEqual(before)
    })

    it('falls back to the saved radius when none is given', async () => {
      const u = await member('pl-saved', { localArea: 'lisbon', localRadiusKm: 100 })
      const { error } = await u.client.rpc('join_queue', { p_mode: 'local' })
      expect(error).toBeNull()
      expect((await profile(u.id)).local_radius_km).toBe(100)
    })
  })

  describe('set_local_area', () => {
    it('saves the area and drops the old local queue spot', async () => {
      const u = await member('pl-area-set', { localArea: 'lisbon', localRadiusKm: 50 })
      await u.client.rpc('join_queue', { p_mode: 'local', p_radius_km: 50 })
      expect(await localEntry(u.id)).not.toBeNull()

      const { error } = await u.client.rpc('set_local_area', { p_area: 'porto', p_country_code: 'PT' })
      expect(error).toBeNull()
      const p = await profile(u.id)
      expect(p.local_area).toBe('porto')
      expect(p.local_country_code).toBe('PT')
      expect(p.local_radius_km).toBe(50)
      expect(await localEntry(u.id)).toBeNull()
    })

    it('refuses an over-long area or a malformed country code without changing anything', async () => {
      const u = await member('pl-area-bad', { localArea: 'lisbon', localRadiusKm: 50 })
      await u.client.rpc('join_queue', { p_mode: 'local', p_radius_km: 50 })

      const { error: long } = await u.client.rpc('set_local_area', { p_area: 'a'.repeat(121) })
      expect(long?.message).toContain('invalid_local_area')
      const { error: country } = await u.client.rpc('set_local_area', { p_area: 'porto', p_country_code: 'portugal' })
      expect(country?.message).toContain('invalid_country_code')

      expect((await profile(u.id)).local_area).toBe('lisbon')
      expect(await localEntry(u.id)).not.toBeNull()
    })
  })

  describe('leave_local_queue', () => {
    it('drops the local queue spot and clears the radius', async () => {
      const u = await member('pl-leave', { localArea: 'lisbon', localRadiusKm: 50 })
      await u.client.rpc('join_queue', { p_mode: 'local', p_radius_km: 50 })

      const { error } = await u.client.rpc('leave_local_queue')
      expect(error).toBeNull()
      expect((await profile(u.id)).local_radius_km).toBeNull()
      expect(await localEntry(u.id)).toBeNull()
    })
  })

  it('does not expose the new RPCs to anon', async () => {
    const anon = anonClient()
    const { error: area } = await anon.rpc('set_local_area', { p_area: 'porto' })
    expect(area).not.toBeNull()
    const { error: leave } = await anon.rpc('leave_local_queue')
    expect(leave).not.toBeNull()
  })
})
