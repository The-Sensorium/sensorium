// LiveKit helpers shared by create-call-token, livekit-webhook and
// sync-call-rooms. Plain Web Crypto, so the module runs in Deno and in the
// Node unit tests alike.

const encoder = new TextEncoder()

function bytesToBinary(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return binary
}

export function base64UrlEncode(bytes: Uint8Array): string {
  return btoa(bytesToBinary(bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/')
  return atob(padded + '='.repeat((4 - (padded.length % 4)) % 4))
}

async function hmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage])
}

/** Signs `payload` as an HS256 JWT, the format LiveKit uses for every token. */
export async function signJwt(payload: Record<string, unknown>, secret: string): Promise<string> {
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
  const body = base64UrlEncode(encoder.encode(JSON.stringify(payload)))
  const unsigned = `${header}.${body}`
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), encoder.encode(unsigned))
  return `${unsigned}.${base64UrlEncode(new Uint8Array(sig))}`
}

/**
 * Verifies an HS256 JWT signature and its `nbf`/`exp` window (10s leeway, as
 * LiveKit's own verifier allows). Returns the claims, or null.
 */
export async function verifyJwt(
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
): Promise<Record<string, unknown> | null> {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  const [header, body, sig] = parts as [string, string, string]
  try {
    const head = JSON.parse(base64UrlDecode(header)) as { alg?: unknown }
    if (head.alg !== 'HS256') return null
    const sigBytes = Uint8Array.from(base64UrlDecode(sig), (c) => c.charCodeAt(0))
    const ok = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret, 'verify'),
      sigBytes,
      encoder.encode(`${header}.${body}`),
    )
    if (!ok) return null
    const claims = JSON.parse(base64UrlDecode(body)) as Record<string, unknown>
    if (typeof claims.exp !== 'number' || claims.exp + 10 < nowSeconds) return null
    if (typeof claims.nbf === 'number' && claims.nbf - 10 > nowSeconds) return null
    return claims
  } catch {
    return null
  }
}

async function sha256Base64(body: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(body)))
  return btoa(bytesToBinary(digest))
}

export interface WebhookParticipant {
  sid?: string
  identity?: string
  joinedAt?: string | number
  joinedAtMs?: string | number
  disconnectReason?: string | number
  joined_at?: string | number
  joined_at_ms?: string | number
  disconnect_reason?: string | number
}

export interface WebhookEvent {
  event?: string
  id?: string
  room?: { name?: string }
  participant?: WebhookParticipant
}

/**
 * Authenticates a LiveKit webhook: the Authorization header is a JWT signed
 * with the API secret, issued by the API key, whose `sha256` claim is the
 * standard-base64 SHA-256 of the raw body. Returns the event, or null.
 */
export async function verifyWebhook(
  rawBody: string,
  authorization: string | null,
  apiKey: string,
  apiSecret: string,
  nowSeconds?: number,
): Promise<WebhookEvent | null> {
  if (!authorization) return null
  const token = authorization.replace(/^Bearer\s+/i, '')
  const claims = await verifyJwt(token, apiSecret, nowSeconds)
  if (!claims || claims.iss !== apiKey) return null
  if (claims.sha256 !== (await sha256Base64(rawBody))) return null
  try {
    return JSON.parse(rawBody) as WebhookEvent
  } catch {
    return null
  }
}

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const CALL_ROOM_RE = new RegExp(`^cluster:(${UUID}):(${UUID})$`, 'i')

/** The cluster and call ids in a `cluster:<clusterId>:<callId>` room name. */
export function parseCallRoom(name: string | undefined): { clusterId: string; callId: string } | null {
  const match = CALL_ROOM_RE.exec(name ?? '')
  return match ? { clusterId: match[1]!, callId: match[2]! } : null
}

/**
 * When the LiveKit session joined the room, as an ISO string. Prefers the
 * millisecond field; the seconds field is rounded up to the end of its second
 * so a seat taken in the same second as the join still counts as earlier.
 */
export function sessionStartedAt(participant: WebhookParticipant | undefined): string | null {
  const ms = Number(participant?.joinedAtMs ?? participant?.joined_at_ms)
  if (Number.isFinite(ms) && ms > 0) return new Date(ms).toISOString()
  const seconds = Number(participant?.joinedAt ?? participant?.joined_at)
  if (Number.isFinite(seconds) && seconds > 0) return new Date(seconds * 1000 + 999).toISOString()
  return null
}

/** LiveKit replaced this session with a newer one for the same identity. */
export function isDuplicateIdentity(participant: WebhookParticipant | undefined): boolean {
  const reason = participant?.disconnectReason ?? participant?.disconnect_reason
  return reason === 'DUPLICATE_IDENTITY' || reason === 2
}

/**
 * Whether `current` (the identity's session in the room right now) is a
 * different, newer session than `left` (the one LiveKit reported leaving). A
 * reconnect or a second device joins as a new session under the same identity,
 * and its seat must survive the old session's departure.
 */
export function isNewerSession(current: WebhookParticipant | null, left: WebhookParticipant | undefined): boolean {
  if (!current) return false
  if (current.sid && left?.sid) return current.sid !== left.sid
  const currentStart = sessionStartedAt(current)
  const leftStart = sessionStartedAt(left)
  return currentStart !== null && leftStart !== null && currentStart > leftStart
}

/**
 * Whether a live session started after `since` (an ISO time), so it is not
 * the session a queued removal was meant for.
 */
export function sessionStartedAfter(participant: WebhookParticipant, since: string): boolean {
  const started = sessionStartedAt(participant)
  return started !== null && Date.parse(started) >= Date.parse(since)
}

export interface RoomServiceConfig {
  livekitUrl: string
  apiKey: string
  apiSecret: string
}

/** POSTs one RoomService (Twirp) method with a room-scoped admin token. */
export async function roomService(
  config: RoomServiceConfig,
  method: 'DeleteRoom' | 'RemoveParticipant' | 'GetParticipant',
  body: { room: string; identity?: string },
): Promise<Response> {
  return fetch(`${roomServiceBaseUrl(config.livekitUrl)}/twirp/livekit.RoomService/${method}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${await roomAdminToken(config.apiKey, config.apiSecret, body.room)}`,
    },
    body: JSON.stringify(body),
  })
}

/**
 * The identity's current session in the room, or null when it is not there
 * (Twirp not_found is HTTP 404). Other failures throw so callers retry.
 */
export async function getRoomParticipant(
  config: RoomServiceConfig,
  room: string,
  identity: string,
): Promise<WebhookParticipant | null> {
  const res = await roomService(config, 'GetParticipant', { room, identity })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`GetParticipant ${res.status}: ${await res.text()}`)
  return (await res.json()) as WebhookParticipant
}

/** RoomService speaks HTTPS on the same host as the wss:// signal URL. */
export function roomServiceBaseUrl(livekitUrl: string): string {
  return livekitUrl.replace(/^ws(s?):\/\//i, 'http$1://').replace(/\/+$/, '')
}

/** A short-lived RoomService token allowed to delete one room or remove its participants. */
export function roomAdminToken(apiKey: string, apiSecret: string, room: string, nowSeconds = Math.floor(Date.now() / 1000)) {
  return signJwt(
    {
      iss: apiKey,
      sub: apiKey,
      nbf: nowSeconds,
      exp: nowSeconds + 60,
      video: { room, roomAdmin: true, roomCreate: true },
    },
    apiSecret,
  )
}
