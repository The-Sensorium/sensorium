import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  adminClient,
  cleanup,
  createCluster,
  createUser,
  onboardUser,
  type TestUser,
} from './helpers'

// Blocking (0214 to 0216): mutual invisibility of authored content, no
// notifications either way, and no blocked pair in a formed cluster. Membership
// is untouched, so a third member still sees everything.

describe('blocking', () => {
  const admin = adminClient()
  const userIds: string[] = []
  const clusterIds: string[] = []

  beforeEach(() => {
    userIds.length = 0
    clusterIds.length = 0
  })

  afterEach(async () => {
    await cleanup(admin, clusterIds, userIds)
  })

  async function member(prefix: string): Promise<TestUser> {
    const u = await createUser(admin, prefix)
    userIds.push(u.id)
    await onboardUser(admin, u.id, { dob: '1995-01-15' })
    return u
  }

  async function block(blocker: TestUser, blocked: TestUser) {
    const { error } = await blocker.client.from('user_blocks').insert({
      blocker_id: blocker.id,
      blocked_id: blocked.id,
    })
    expect(error).toBeNull()
  }

  async function visibleMessages(viewer: TestUser, clusterId: string) {
    const { data, error } = await viewer.client
      .from('messages')
      .select('id, author_id')
      .eq('cluster_id', clusterId)
    expect(error).toBeNull()
    return data ?? []
  }

  it('is_blocked is symmetric for the pair', async () => {
    const a = await member('block-sym-a')
    const b = await member('block-sym-b')
    await block(b, a)

    // is_blocked is service-only since 0219; members ask through the
    // caller-scoped wrapper, which sees a block in either direction.
    const { data: forward } = await admin.rpc('is_blocked', { a: a.id, b: b.id })
    const { data: reverse } = await admin.rpc('is_blocked', { a: b.id, b: a.id })
    expect(forward).toBe(true)
    expect(reverse).toBe(true)
    const { data: asBlocked } = await a.client.rpc('caller_is_blocked_with', { p_other: b.id })
    const { data: asBlocker } = await b.client.rpc('caller_is_blocked_with', { p_other: a.id })
    expect(asBlocked).toBe(true)
    expect(asBlocker).toBe(true)
  })

  it('hides messages in both directions and restores on unblock', async () => {
    const a = await member('block-msg-a')
    const b = await member('block-msg-b')
    const c = await member('block-msg-c')
    const clusterId = await createCluster(admin, { memberIds: [a.id, b.id, c.id], status: 'active' })
    clusterIds.push(clusterId)

    await block(b, a)

    const { error: sendError } = await a.client.rpc('send_message', {
      p_cluster_id: clusterId,
      p_content: 'from a',
    })
    expect(sendError).toBeNull()
    await b.client.rpc('send_message', { p_cluster_id: clusterId, p_content: 'from b' })
    await c.client.rpc('send_message', { p_cluster_id: clusterId, p_content: 'from c' })

    // Each side loses the other's message but keeps their own and the third.
    const bSees = await visibleMessages(b, clusterId)
    expect(bSees.map((m) => m.author_id)).toEqual(expect.not.arrayContaining([a.id]))
    expect(bSees.map((m) => m.author_id)).toEqual(expect.arrayContaining([c.id]))

    const aSees = await visibleMessages(a, clusterId)
    expect(aSees.map((m) => m.author_id)).toEqual(expect.not.arrayContaining([b.id]))

    const cSees = await visibleMessages(c, clusterId)
    expect(cSees.map((m) => m.author_id)).toEqual(expect.arrayContaining([a.id, b.id, c.id]))

    const { error: unblockError } = await b.client
      .from('user_blocks')
      .delete()
      .eq('blocker_id', b.id)
      .eq('blocked_id', a.id)
    expect(unblockError).toBeNull()

    const bSeesAgain = await visibleMessages(b, clusterId)
    expect(bSeesAgain.map((m) => m.author_id)).toEqual(expect.arrayContaining([a.id]))
  })

  it('hides posts in both directions', async () => {
    const a = await member('block-post-a')
    const b = await member('block-post-b')
    const c = await member('block-post-c')
    const clusterId = await createCluster(admin, { memberIds: [a.id, b.id, c.id], status: 'active' })
    clusterIds.push(clusterId)

    await block(b, a)
    const { error } = await a.client.rpc('create_post', {
      p_cluster_id: clusterId,
      p_content: 'post from a',
    })
    expect(error).toBeNull()

    const { data: bPosts } = await b.client.from('posts').select('id, author_id').eq('cluster_id', clusterId)
    expect(bPosts ?? []).toHaveLength(0)

    const { data: cPosts } = await c.client.from('posts').select('id, author_id').eq('cluster_id', clusterId)
    expect((cPosts ?? []).map((p) => p.author_id)).toEqual([a.id])
  })

  it('suppresses mention notifications to the blocker', async () => {
    const a = await member('block-notif-a')
    const b = await member('block-notif-b')
    await admin.from('profiles').update({ display_name: 'Blocked Beth' }).eq('id', b.id)
    const clusterId = await createCluster(admin, { memberIds: [a.id, b.id], status: 'active' })
    clusterIds.push(clusterId)

    await block(b, a)
    await a.client.rpc('send_message', {
      p_cluster_id: clusterId,
      p_content: 'Hey @Blocked Beth',
    })

    const { data } = await admin
      .from('notifications')
      .select('id')
      .eq('user_id', b.id)
      .eq('type', 'mention')
    expect(data ?? []).toHaveLength(0)
  })
})
