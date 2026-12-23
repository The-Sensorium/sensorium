import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Client } from 'pg'
import { adminClient, anonClient, cleanup, createUser, dbUrl } from './helpers'

// Guards migration 0218: PUBLIC gets EXECUTE on new functions by default, which
// once exposed internal security definer helpers (notify_staff,
// start_replacement, the cron jobs) to anon and every signed-in user.
const INTERNAL_FUNCTIONS = [
  'advance_round_on_invitation_void',
  'app_url',
  'check_intro_deadlines',
  'claim_call_room_jobs',
  'close_expired_votes',
  'create_invitation',
  'detect_moderation_sla_breaches',
  'end_expired_calls',
  'expire_invitations',
  'expire_meetups',
  'fn_candidate_eligible',
  'last_cron_success_at',
  'lift_expired_suspensions',
  'mark_call_room_job',
  'maybe_form_cluster',
  'notify_staff',
  'progress_replacements',
  'prune_cron_history',
  'prune_finished_outbox',
  'prune_old_message_reads',
  'prune_stale_notifications',
  'pump_call_room_jobs',
  'pump_meetup_reminders',
  'pump_outbound_emails',
  'pump_push_notifications',
  'queue_call_participant_removal',
  'queue_call_room_close',
  'recover_stuck_push_sending',
  'recover_stuck_sending',
  'release_call_seat',
  'release_restricted_account_calls',
  'release_user_call_seats',
  'rollup_daily_metrics',
  'source_candidates',
  'start_replacement',
  'wake_call_room_worker',
  'wake_call_room_worker_on_insert',
]

// Cron pumps locked down by earlier migrations (0071, 0100, 0103) run only as
// postgres; the helpers below were locked down by 0218 and keep service_role.
const LOCKED_BY_0218 = [
  'advance_round_on_invitation_void',
  'app_url',
  'check_intro_deadlines',
  'close_expired_votes',
  'create_invitation',
  'detect_moderation_sla_breaches',
  'expire_invitations',
  'fn_candidate_eligible',
  'lift_expired_suspensions',
  'maybe_form_cluster',
  'notify_staff',
  'progress_replacements',
  'source_candidates',
  'start_replacement',
]

describe('public function privileges', () => {
  let client: Client

  beforeAll(async () => {
    client = new Client({ connectionString: dbUrl() })
    await client.connect()
  })

  afterAll(async () => {
    await client.end()
  })

  it('grants anon EXECUTE on no public function', async () => {
    const { rows } = await client.query<{ fn: string }>(`
      select p.oid::regprocedure::text as fn
      from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and p.prokind = 'f'
        and has_function_privilege('anon', p.oid, 'execute')
      order by 1
    `)
    expect(rows.map((r) => r.fn)).toEqual([])
  })

  it('grants authenticated EXECUTE on no internal or cron function', async () => {
    const { rows } = await client.query<{ fn: string }>(
      `
      select p.oid::regprocedure::text as fn
      from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and p.proname = any($1)
        and has_function_privilege('authenticated', p.oid, 'execute')
      order by 1
    `,
      [INTERNAL_FUNCTIONS],
    )
    expect(rows.map((r) => r.fn)).toEqual([])
  })

  it('keeps the functions locked down by 0218 callable by service_role', async () => {
    const { rows } = await client.query<{ fn: string }>(
      `
      select p.oid::regprocedure::text as fn
      from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and p.proname = any($1)
        and not has_function_privilege('service_role', p.oid, 'execute')
      order by 1
    `,
      [LOCKED_BY_0218],
    )
    expect(rows.map((r) => r.fn)).toEqual([])
  })

  it('does not grant PUBLIC EXECUTE on functions created later', async () => {
    await client.query('begin')
    try {
      await client.query('create function public.zz_privileges_probe() returns int language sql as $$ select 1 $$')
      const { rows } = await client.query<{ anon: boolean; auth: boolean }>(`
        select has_function_privilege('anon', 'public.zz_privileges_probe()', 'execute') as anon,
               has_function_privilege('authenticated', 'public.zz_privileges_probe()', 'execute') as auth
      `)
      expect(rows[0]).toEqual({ anon: false, auth: false })
    } finally {
      await client.query('rollback')
    }
  })
})

describe('internal functions over the API', () => {
  const admin = adminClient()
  const userIds: string[] = []

  afterAll(async () => {
    await cleanup(admin, [], userIds)
  })

  it('rejects anon calls to notify_staff', async () => {
    const { error } = await anonClient().rpc('notify_staff', {
      p_type: 'report_new',
      p_cluster_id: null,
      p_title: 'spoofed',
      p_body: 'spoofed',
    })
    expect(error).not.toBeNull()
  })

  it('rejects signed-in calls to start_replacement and close_expired_votes', async () => {
    const u = await createUser(admin, 'fp-auth')
    userIds.push(u.id)
    const { error: replaceErr } = await u.client.rpc('start_replacement', {
      p_cluster_id: '00000000-0000-0000-0000-000000000000',
    })
    expect(replaceErr).not.toBeNull()
    const { error: cronErr } = await u.client.rpc('close_expired_votes')
    expect(cronErr).not.toBeNull()
  })
})
