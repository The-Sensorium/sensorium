import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client } from 'pg'
import { dbUrl } from './helpers'

// Guards migration 0219: indexed foreign keys and initplan-friendly policies.
describe('schema performance invariants', () => {
  let client: Client

  beforeAll(async () => {
    client = new Client({ connectionString: dbUrl() })
    await client.connect()
  })

  afterAll(async () => {
    await client.end()
  })

  it('indexes every public foreign key column', async () => {
    const { rows } = await client.query<{ fk: string }>(`
      select c.conrelid::regclass::text || '.' || a.attname as fk
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
      where c.contype = 'f'
        and c.connamespace = 'public'::regnamespace
        and not exists (
          select 1 from pg_index i
          where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]
        )
      order by 1
    `)
    expect(rows.map((r) => r.fk)).toEqual([])
  })

  it('wraps auth.uid() in a subselect in every public policy', async () => {
    const { rows } = await client.query<{ policy: string }>(`
      select tablename || '.' || policyname as policy
      from pg_policies
      where schemaname = 'public'
        and (coalesce(qual, '') || coalesce(with_check, '')) ~ '(?<!SELECT )auth\\.uid\\(\\)'
      order by 1
    `)
    expect(rows.map((r) => r.policy)).toEqual([])
  })
})
