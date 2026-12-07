// sync-call-rooms: applies database call changes to LiveKit.
//
// When the database ends a call (last one out, end_call, the 30-minute limit,
// a deleted cluster or account) or releases a seat (leave_call, leaving the
// cluster, a ban or suspension), a call_room_jobs row is queued (0231). This
// worker is woken through pg_net with a shared secret, like send-push, claims
// the jobs, and calls LiveKit's RoomService: DeleteRoom disconnects everyone
// in an ended call, RemoveParticipant disconnects a released seat. LiveKit
// refreshes tokens for connected participants, so without this a client that
// never hangs up would keep its media past the end of its seat.
//
// RemoveParticipant acts on an identity, not a session, so a removal only
// goes ahead when the identity's current session started before the job was
// queued: a user who left and quickly rejoined keeps the new session.
//
// Env: SENSORIUM_CALL_SYNC_SECRET, LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET.

import { hasBearerSecret } from '../_shared/auth.ts'
import { getRoomParticipant, roomService, sessionStartedAfter, type RoomServiceConfig } from '../_shared/livekit.ts'

interface ClaimedJob {
  id: string
  action: 'close_room' | 'remove_participant'
  room: string
  user_id: string | null
  created_at: string
}

async function rpc(supabaseUrl: string, serviceRoleKey: string, fn: string, body: Record<string, unknown>) {
  const res = await fetch(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`rpc ${fn} ${res.status}: ${await res.text()}`)
  return res
}

/**
 * Runs one job and returns a note when it finished without a LiveKit write.
 * A room or participant that is already gone counts as done.
 */
async function runJob(job: ClaimedJob, config: RoomServiceConfig): Promise<string | null> {
  if (job.action === 'close_room') {
    const res = await roomService(config, 'DeleteRoom', { room: job.room })
    if (res.ok || res.status === 404) return null
    throw new Error(`DeleteRoom ${res.status}: ${await res.text()}`)
  }
  if (!job.user_id) return 'no_identity'
  const current = await getRoomParticipant(config, job.room, job.user_id)
  if (!current) return 'not_in_room'
  if (sessionStartedAfter(current, job.created_at)) return 'newer_session'
  const res = await roomService(config, 'RemoveParticipant', { room: job.room, identity: job.user_id })
  if (res.ok || res.status === 404) return null
  throw new Error(`RemoveParticipant ${res.status}: ${await res.text()}`)
}

Deno.serve(async (request) => {
  if (!(await hasBearerSecret(request, Deno.env.get('SENSORIUM_CALL_SYNC_SECRET')))) {
    return new Response('unauthorized', { status: 401 })
  }
  if (request.method !== 'POST') return new Response('method not allowed', { status: 405 })

  const livekitUrl = Deno.env.get('LIVEKIT_URL')
  const apiKey = Deno.env.get('LIVEKIT_API_KEY')
  const apiSecret = Deno.env.get('LIVEKIT_API_SECRET')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!livekitUrl || !apiKey || !apiSecret || !supabaseUrl || !serviceRoleKey) {
    console.error('missing required env vars')
    return new Response('misconfigured', { status: 500 })
  }

  let jobs: ClaimedJob[]
  try {
    jobs = (await (await rpc(supabaseUrl, serviceRoleKey, 'claim_call_room_jobs', { p_limit: 50 })).json()) as ClaimedJob[]
  } catch (error) {
    console.error('claim failed:', error)
    return new Response('ok', { status: 200 })
  }

  for (const job of jobs) {
    let status: 'done' | 'failed' = 'done'
    let error: string | null = null
    try {
      error = await runJob(job, { livekitUrl, apiKey, apiSecret })
    } catch (e) {
      status = 'failed'
      error = String(e).slice(0, 500)
      console.error('call room job failed:', job.id, error)
    }
    try {
      await rpc(supabaseUrl, serviceRoleKey, 'mark_call_room_job', { p_id: job.id, p_status: status, p_error: error })
    } catch (e) {
      console.error('mark failed:', job.id, e)
    }
  }

  return new Response('ok', { status: 200 })
})
