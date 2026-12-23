import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client } from 'pg'
import { dbUrl } from './helpers'

// Guards migration 0233. Every case runs in a transaction that is rolled back,
// so the stack's real job history survives.
describe('cron job history', () => {
  let client: Client

  beforeAll(async () => {
    client = new Client({ connectionString: dbUrl() })
    await client.connect()
  })

  afterAll(async () => {
    await client.end()
  })

  async function inRollback(run: () => Promise<void>) {
    await client.query('begin')
    try {
      await run()
    } finally {
      await client.query('rollback')
    }
  }

  // runid is far above real runs, so these rows are always the newest.
  async function addRun(offset: number, job: string, status: string, startedAgo: string | null) {
    await client.query(
      `insert into cron.job_run_details (jobid, runid, username, status, start_time, end_time)
       select jobid, 9000000000 + $1::bigint, 'postgres', $3, now() - $4::interval, now() - $4::interval
       from cron.job where jobname = $2`,
      [offset, job, status, startedAgo],
    )
  }

  it('prunes runs older than 7 days, including ones that never started', () =>
    inRollback(async () => {
      await client.query('delete from cron.job_run_details')
      await addRun(1, 'email-pump', 'succeeded', '9 days')
      await addRun(2, 'email-pump', 'failed', null)
      await addRun(3, 'push-pump', 'failed', '8 days')
      await addRun(4, 'email-pump', 'succeeded', '6 days')
      await addRun(5, 'email-pump', 'starting', null)

      await client.query('select public.prune_cron_history()')

      const { rows } = await client.query<{ n: number }>(
        'select (runid - 9000000000)::int as n from cron.job_run_details where runid > 9000000000 order by 1',
      )
      expect(rows.map((r) => r.n)).toEqual([4, 5])
    }))

  it('keeps the last success of a job that has been failing for longer than the window', () =>
    inRollback(async () => {
      await client.query('delete from cron.job_run_details')
      await addRun(1, 'email-pump', 'succeeded', '12 days')
      await addRun(2, 'email-pump', 'succeeded', '11 days')
      await addRun(3, 'email-pump', 'failed', '10 days')
      await addRun(4, 'email-pump', 'failed', '1 day')

      await client.query('select public.prune_cron_history()')

      const { rows } = await client.query<{ kept: number[]; matches: boolean }>(
        `select array(select (runid - 9000000000)::int from cron.job_run_details
                       where runid > 9000000000 order by 1) as kept,
                public.last_cron_success_at('email-pump') = now() - interval '11 days' as matches`,
      )
      expect(rows[0]).toEqual({ kept: [2, 4], matches: true })
    }))

  it('reports the newest successful run of the requested job only', () =>
    inRollback(async () => {
      await addRun(1, 'email-pump', 'succeeded', '3 hours')
      await addRun(2, 'email-pump', 'succeeded', '2 hours')
      await addRun(3, 'email-pump', 'failed', '1 hour')
      await addRun(4, 'push-pump', 'succeeded', '1 minute')

      const { rows } = await client.query<{ matches: boolean; missing: Date | null }>(
        `select public.last_cron_success_at('email-pump') = now() - interval '2 hours' as matches,
                public.last_cron_success_at('no-such-job') as missing`,
      )
      expect(rows[0]).toEqual({ matches: true, missing: null })
    }))
})
