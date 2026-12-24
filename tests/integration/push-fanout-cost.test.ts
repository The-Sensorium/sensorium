import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client } from 'pg'
import { adminClient, cleanup, createCluster, createUser, dbUrl } from './helpers'

const HISTORY_ROWS = 2000

// Guards migration 0234: the push fan-out runs inside the sender's transaction,
// so its cost must not grow with the recipient's push history. Counts rows read
// rather than time, which would be flaky.
describe('push fan-out cost', () => {
  const admin = adminClient()
  const userIds: string[] = []
  const clusterIds: string[] = []
  let client: Client

  beforeAll(async () => {
    client = new Client({ connectionString: dbUrl() })
    await client.connect()
  })

  afterAll(async () => {
    await client.end()
    await cleanup(admin, clusterIds, userIds)
  })

  it('does not read old sent pushes when a message is sent', async () => {
    const author = await createUser(admin, 'pfc-author')
    const recipient = await createUser(admin, 'pfc-recipient')
    userIds.push(author.id, recipient.id)
    const clusterId = await createCluster(admin, { memberIds: [author.id, recipient.id] })
    clusterIds.push(clusterId)

    await client.query('begin')
    try {
      await client.query(
        `insert into public.push_tokens (user_id, expo_push_token) values ($1, 'ExponentPushToken[pfc]')`,
        [recipient.id],
      )
      await client.query(
        `insert into public.push_outbox (user_id, type, title, data, status, sent_at, created_at, updated_at)
         select $1, 'message', 'old', jsonb_build_object('clusterId', $2::text), 'sent', at, at, at
         from (select now() - n * interval '5 minutes' as at from generate_series(1, $3::int) n) s`,
        [recipient.id, clusterId, HISTORY_ROWS],
      )
      await client.query('analyze public.push_outbox')

      const rowsRead = async () => {
        const { rows } = await client.query<{ n: string }>(
          `select pg_stat_get_xact_tuples_returned(c) + pg_stat_get_xact_tuples_fetched(c) as n
           from (select 'public.push_outbox'::regclass::oid as c) t`,
        )
        return Number(rows[0].n)
      }
      const before = await rowsRead()
      await client.query(
        `insert into public.messages (cluster_id, author_id, content) values ($1, $2, 'hello')`,
        [clusterId, author.id],
      )
      const read = (await rowsRead()) - before

      const { rows: queued } = await client.query(
        `select 1 from public.push_outbox where user_id = $1 and status = 'queued'`,
        [recipient.id],
      )
      expect(queued).toHaveLength(1)
      expect(read).toBeLessThan(100)
    } finally {
      await client.query('rollback')
    }
  })
})
