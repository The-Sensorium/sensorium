import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  adminClient,
  assignPlatformRole,
  createCluster,
  createUser,
  onboardUser,
  cleanup,
  type TestUser,
} from './helpers'

const admin = adminClient()
const userIds: string[] = []
const clusterIds: string[] = []

async function member(prefix: string): Promise<TestUser> {
  const u = await createUser(admin, prefix)
  userIds.push(u.id)
  await onboardUser(admin, u.id, { dob: '1996-04-02' })
  return u
}

async function moderator(prefix: string): Promise<TestUser> {
  const u = await createUser(admin, prefix)
  userIds.push(u.id)
  await assignPlatformRole(admin, u.id, 'moderator')
  return u
}

beforeEach(() => {
  userIds.length = 0
  clusterIds.length = 0
})

afterEach(async () => {
  await cleanup(admin, clusterIds, userIds)
})

describe('moderation queue v2 (phase 1)', () => {
  it('members cannot read the summary or queue v2', async () => {
    const a = await member('q2-mem')
    const { error: summaryErr } = await a.client.rpc('get_staff_moderation_summary')
    expect(summaryErr?.message).toContain('insufficient_permission')
    const { error: queueErr } = await a.client.rpc('get_moderation_queue_v2', {
      p_filters: {},
      p_limit: 10,
      p_cursor: null,
    })
    expect(queueErr?.message).toContain('insufficient_permission')
  })

  it('moderators see triaged rows, severity backfill, and summary counts', async () => {
    const reporter = await member('q2-rep')
    const target = await member('q2-tgt')
    const mod = await moderator('q2-mod')
    const clusterId = await createCluster(admin, { memberIds: [reporter.id, target.id] })
    clusterIds.push(clusterId)

    const { data: reportId, error: reportErr } = await reporter.client.rpc('report_member', {
      p_cluster_id: clusterId,
      p_target_user_id: target.id,
      p_reason: 'harassment',
      p_details: 'Test report details',
    })
    expect(reportErr).toBeNull()

    const { data: queue, error: queueErr } = await mod.client.rpc('get_moderation_queue_v2', {
      p_filters: { sla: 'open', order: 'desc' },
      p_limit: 10,
      p_cursor: null,
    })
    expect(queueErr).toBeNull()
    const row = (queue as unknown[]).find((r) => (r as { id: string }).id === reportId) as {
      severity: string
      target_kind: string
      due_at: string
      priority_score: number
    }
    expect(row).toBeDefined()
    expect(row.severity).toBe('high')
    expect(row.target_kind).toBe('member')
    expect(row.due_at).not.toBeNull()
    expect(row.priority_score).toBeGreaterThan(0)

    const { data: summary, error: summaryErr } = await mod.client.rpc('get_staff_moderation_summary')
    expect(summaryErr).toBeNull()
    expect((summary as unknown[])[0]).toMatchObject({ pending_count: 1 })

    const { data: filtered } = await mod.client.rpc('get_moderation_queue_v2', {
      p_filters: { severity: 'high', reason: 'harassment', target_kind: 'member' },
      p_limit: 10,
      p_cursor: null,
    })
    expect((filtered as unknown[]).length).toBeGreaterThanOrEqual(1)

    const { data: empty } = await mod.client.rpc('get_moderation_queue_v2', {
      p_filters: { severity: 'urgent' },
      p_limit: 10,
      p_cursor: null,
    })
    expect((empty as unknown[]).length).toBe(0)
  })

  it('orders by the soonest deadline first and pages with the due cursor', async () => {
    const reporterA = await member('q2-due-a')
    const reporterB = await member('q2-due-b')
    const reporterC = await member('q2-due-c')
    const target = await createUser(admin, 'q2-due-tgt')
    userIds.push(target.id)
    await onboardUser(admin, target.id, { dob: '1996-04-02', displayName: 'Dueorder Target' })
    const mod = await moderator('q2-due-mod')
    const clusterId = await createCluster(admin, { memberIds: [reporterA.id, reporterB.id, reporterC.id, target.id] })
    clusterIds.push(clusterId)

    const ids: string[] = []
    for (const reporter of [reporterA, reporterB, reporterC]) {
      const { data, error } = await reporter.client.rpc('report_member', {
        p_cluster_id: clusterId,
        p_target_user_id: target.id,
        p_reason: 'spam',
        p_details: 'Test report details',
      })
      expect(error).toBeNull()
      ids.push(data as string)
    }
    const now = Date.now()
    const dueTimes = [now + 72 * 3_600_000, now - 3_600_000, now + 4 * 3_600_000]
    for (const [i, id] of ids.entries()) {
      const { error } = await admin.from('reports').update({ due_at: new Date(dueTimes[i]).toISOString() }).eq('id', id)
      expect(error).toBeNull()
    }

    type Row = { id: string; created_at: string; due_at: string }
    const filters = { sla: 'open', order: 'due', search: 'Dueorder' }
    const { data: first, error: firstErr } = await mod.client.rpc('get_moderation_queue_v2', {
      p_filters: filters,
      p_limit: 2,
      p_cursor: null,
    })
    expect(firstErr).toBeNull()
    const firstPage = first as Row[]
    expect(firstPage.map((r) => r.id)).toEqual([ids[1], ids[2]])

    const last = firstPage[firstPage.length - 1]
    const { data: second } = await mod.client.rpc('get_moderation_queue_v2', {
      p_filters: filters,
      p_limit: 2,
      p_cursor: { created_at: last.created_at, due_at: last.due_at, id: last.id },
    })
    expect((second as Row[]).map((r) => r.id)).toEqual([ids[0]])
  })
})
