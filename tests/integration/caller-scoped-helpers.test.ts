import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client } from 'pg'
import {
  adminClient,
  cleanup,
  createCluster,
  createUser,
  dbUrl,
  onboardUser,
  type TestUser,
} from './helpers'

// Guards migration 0219: helpers that took any user id are no longer callable
// by signed-in users, intro progress is member-only, and deletes are announced
// by the database on a member-only private channel.
describe('caller-scoped helpers and private cluster channel', () => {
  const admin = adminClient()
  const userIds: string[] = []
  const clusterIds: string[] = []
  let db: Client

  beforeAll(async () => {
    db = new Client({ connectionString: dbUrl() })
    await db.connect()
  })

  afterAll(async () => {
    await cleanup(admin, clusterIds, userIds)
    await db.end()
  })

  async function member(prefix: string): Promise<TestUser> {
    const u = await createUser(admin, prefix)
    userIds.push(u.id)
    await onboardUser(admin, u.id, { dob: '1996-03-14' })
    return u
  }

  it('rejects signed-in calls to helpers that take another user id', async () => {
    const a = await member('csh-a')
    const b = await member('csh-b')
    for (const [fn, args] of [
      ['is_blocked', { a: a.id, b: b.id }],
      ['can_moderate', { p_user_id: b.id }],
      ['can_manage_roles', { p_user_id: b.id }],
    ] as const) {
      const { error } = await a.client.rpc(fn, args)
      expect(error?.code, fn).toBe('42501')
    }
  })

  it('still hides a blocked author from the blocker through the rewritten policy', async () => {
    const a = await member('csh-blk-a')
    const b = await member('csh-blk-b')
    const clusterId = await createCluster(admin, { memberIds: [a.id, b.id], status: 'active' })
    clusterIds.push(clusterId)

    const { error: sendErr } = await b.client.rpc('send_message', {
      p_cluster_id: clusterId,
      p_content: 'hello from b',
    })
    expect(sendErr).toBeNull()
    const before = await a.client.from('messages').select('id').eq('cluster_id', clusterId)
    expect(before.data ?? []).toHaveLength(1)

    const { error: blockErr } = await a.client.from('user_blocks').insert({ blocker_id: a.id, blocked_id: b.id })
    expect(blockErr).toBeNull()
    const after = await a.client.from('messages').select('id').eq('cluster_id', clusterId)
    expect(after.data ?? []).toHaveLength(0)
  })

  it('returns intro progress only to active members of the cluster', async () => {
    const a = await member('csh-intro-a')
    const outsider = await member('csh-intro-out')
    const clusterId = await createCluster(admin, { memberIds: [a.id], status: 'active' })
    clusterIds.push(clusterId)

    const mine = await a.client.rpc('get_intro_progress', { p_cluster_id: clusterId })
    expect(mine.error).toBeNull()
    expect((mine.data ?? []).length).toBe(1)

    const theirs = await outsider.client.rpc('get_intro_progress', { p_cluster_id: clusterId })
    expect(theirs.error).toBeNull()
    expect(theirs.data ?? []).toEqual([])
  })

  it('broadcasts message_deleted from the database on the private cluster topic', async () => {
    const a = await member('csh-del-a')
    const clusterId = await createCluster(admin, { memberIds: [a.id], status: 'active' })
    clusterIds.push(clusterId)
    const { data: messageId, error: sendErr } = await a.client.rpc('send_message', {
      p_cluster_id: clusterId,
      p_content: 'to be deleted',
    })
    expect(sendErr).toBeNull()

    const { error: delErr } = await a.client.rpc('delete_message', { p_message_id: messageId as string })
    expect(delErr).toBeNull()

    const { rows } = await db.query<{ private: boolean }>(
      `select private from realtime.messages
       where topic = $1 and event = 'message_deleted' and payload->>'message_id' = $2
       order by private`,
      [`cluster:${clusterId}`, messageId],
    )
    expect(rows.map((r) => r.private)).toEqual([false, true])
  })

  it('lets only active members join the private cluster topic', async () => {
    const a = await member('csh-ch-a')
    const outsider = await member('csh-ch-out')
    const clusterId = await createCluster(admin, { memberIds: [a.id], status: 'active' })
    clusterIds.push(clusterId)

    async function canJoin(userId: string): Promise<boolean> {
      await db.query('begin')
      try {
        await db.query(`select set_config('request.jwt.claims', $1, true)`, [
          JSON.stringify({ sub: userId, role: 'authenticated' }),
        ])
        await db.query(`select set_config('realtime.topic', $1, true)`, [`cluster:${clusterId}`])
        await db.query(
          `insert into realtime.messages (topic, extension, private, event, payload)
           values ($1, 'broadcast', true, 'probe', '{}'::jsonb)`,
          [`cluster:${clusterId}`],
        )
        await db.query('set local role authenticated')
        const { rows } = await db.query<{ n: number }>(
          `select count(*)::int as n from realtime.messages where topic = $1 and event = 'probe'`,
          [`cluster:${clusterId}`],
        )
        return rows[0]!.n > 0
      } finally {
        await db.query('rollback')
      }
    }

    expect(await canJoin(a.id)).toBe(true)
    expect(await canJoin(outsider.id)).toBe(false)
  })
})
