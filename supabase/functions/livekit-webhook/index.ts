// livekit-webhook: LiveKit tells the database who actually left a call.
//
// The app releases its seat on hang-up, but a closed tab, a killed app, or a
// lost network never does. LiveKit notices those, and its participant_left
// webhook lands here. The request is authenticated by LiveKit's signed JWT
// (verifyWebhook), not a Supabase JWT, so config.toml sets verify_jwt = false.
//
// The same identity can come back as a new session: a full reconnect after a
// network gap, or the same account on another tab or device. The old
// session's participant_left must not take the seat from the new one, so the
// seat is kept when LiveKit replaced the session (DUPLICATE_IDENTITY) or when
// the room still holds a newer session for the identity. release_call_seat
// also keeps a seat bound to another session (retake_call_seat), or an
// unbound seat taken (join_call) after the leaving session started.
// Non-2xx makes LiveKit retry, so only verified-but-failed work returns 500.
//
// Env: LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET (the key the webhook
// is signed with).
// Setup: LiveKit Cloud > Settings > Webhooks, URL
//   https://<project>.supabase.co/functions/v1/livekit-webhook

import {
  getRoomParticipant,
  isDuplicateIdentity,
  isNewerSession,
  parseCallRoom,
  sessionStartedAt,
  verifyWebhook,
} from '../_shared/livekit.ts'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(async (request) => {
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

  const rawBody = await request.text()
  const event = await verifyWebhook(rawBody, request.headers.get('authorization'), apiKey, apiSecret)
  if (!event) return new Response('unauthorized', { status: 401 })

  if (event.event !== 'participant_left') return new Response('ok', { status: 200 })

  const roomName = event.room?.name
  const room = parseCallRoom(roomName)
  const identity = event.participant?.identity
  if (!room || !roomName || !identity || !UUID_RE.test(identity)) return new Response('ok', { status: 200 })
  if (isDuplicateIdentity(event.participant)) return new Response('ok', { status: 200 })

  try {
    const current = await getRoomParticipant({ livekitUrl, apiKey, apiSecret }, roomName, identity)
    if (isNewerSession(current, event.participant)) return new Response('ok', { status: 200 })
  } catch (error) {
    console.error('participant lookup failed:', error)
    return new Response('retry', { status: 500 })
  }

  const res = await fetch(`${supabaseUrl}/rest/v1/rpc/release_call_seat`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
    },
    body: JSON.stringify({
      p_call_id: room.callId,
      p_user_id: identity,
      p_session_started_at: sessionStartedAt(event.participant),
      p_session_sid: event.participant?.sid ?? null,
    }),
  })
  if (!res.ok) {
    console.error('release_call_seat failed:', res.status, await res.text())
    return new Response('retry', { status: 500 })
  }
  return new Response('ok', { status: 200 })
})
