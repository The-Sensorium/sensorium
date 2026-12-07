import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  isDuplicateIdentity,
  isNewerSession,
  parseCallRoom,
  roomAdminToken,
  roomServiceBaseUrl,
  sessionStartedAfter,
  sessionStartedAt,
  signJwt,
  verifyJwt,
  verifyWebhook,
} from './livekit'

const KEY = 'APIkey'
const SECRET = 'secret-for-tests-only'
const NOW = 1_800_000_000
const CLUSTER = '11111111-1111-4111-8111-111111111111'
const CALL = '22222222-2222-4222-8222-222222222222'

async function webhookAuth(body: string, overrides: Record<string, unknown> = {}, secret = SECRET) {
  const sha256 = createHash('sha256').update(body).digest('base64')
  return signJwt({ iss: KEY, nbf: NOW, exp: NOW + 600, sha256, ...overrides }, secret)
}

describe('verifyJwt', () => {
  it('accepts a valid token and rejects a wrong secret or an expired one', async () => {
    const token = await signJwt({ iss: KEY, exp: NOW + 60 }, SECRET)
    expect(await verifyJwt(token, SECRET, NOW)).toMatchObject({ iss: KEY })
    expect(await verifyJwt(token, 'other', NOW)).toBeNull()
    expect(await verifyJwt(token, SECRET, NOW + 120)).toBeNull()
  })

  it('rejects malformed tokens and tokens without exp', async () => {
    expect(await verifyJwt('not.a.token', SECRET, NOW)).toBeNull()
    expect(await verifyJwt('abc', SECRET, NOW)).toBeNull()
    expect(await verifyJwt(await signJwt({ iss: KEY }, SECRET), SECRET, NOW)).toBeNull()
  })
})

describe('verifyWebhook', () => {
  const body = JSON.stringify({
    event: 'participant_left',
    room: { name: `cluster:${CLUSTER}:${CALL}` },
    participant: { identity: 'u', joinedAtMs: '1800000000123' },
  })

  it('returns the event for a signed body', async () => {
    const event = await verifyWebhook(body, await webhookAuth(body), KEY, SECRET, NOW)
    expect(event?.event).toBe('participant_left')
    expect(event?.participant?.identity).toBe('u')
  })

  it('accepts a Bearer prefix', async () => {
    expect(await verifyWebhook(body, `Bearer ${await webhookAuth(body)}`, KEY, SECRET, NOW)).not.toBeNull()
  })

  it('rejects a tampered body, wrong issuer, wrong secret, or no header', async () => {
    const auth = await webhookAuth(body)
    expect(await verifyWebhook(body.replace('left', 'joined'), auth, KEY, SECRET, NOW)).toBeNull()
    expect(await verifyWebhook(body, await webhookAuth(body, { iss: 'other' }), KEY, SECRET, NOW)).toBeNull()
    expect(await verifyWebhook(body, await webhookAuth(body, {}, 'other'), KEY, SECRET, NOW)).toBeNull()
    expect(await verifyWebhook(body, null, KEY, SECRET, NOW)).toBeNull()
  })
})

describe('parseCallRoom', () => {
  it('reads cluster and call ids from a call room name', () => {
    expect(parseCallRoom(`cluster:${CLUSTER}:${CALL}`)).toEqual({ clusterId: CLUSTER, callId: CALL })
  })

  it('ignores other rooms', () => {
    expect(parseCallRoom(`cluster:${CLUSTER}`)).toBeNull()
    expect(parseCallRoom(`other:${CLUSTER}:${CALL}`)).toBeNull()
    expect(parseCallRoom(undefined)).toBeNull()
  })
})

describe('sessionStartedAt', () => {
  it('prefers milliseconds', () => {
    expect(sessionStartedAt({ joinedAtMs: '1800000000123', joinedAt: '1800000000' })).toBe(
      new Date(1_800_000_000_123).toISOString(),
    )
  })

  it('rounds whole seconds up to the end of the second', () => {
    expect(sessionStartedAt({ joinedAt: 1_800_000_000 })).toBe(new Date(1_800_000_000_999).toISOString())
  })

  it('returns null when the join time is missing', () => {
    expect(sessionStartedAt({})).toBeNull()
    expect(sessionStartedAt(undefined)).toBeNull()
  })
})

describe('isDuplicateIdentity', () => {
  it('matches the enum by name or number', () => {
    expect(isDuplicateIdentity({ disconnectReason: 'DUPLICATE_IDENTITY' })).toBe(true)
    expect(isDuplicateIdentity({ disconnectReason: 2 })).toBe(true)
    expect(isDuplicateIdentity({ disconnectReason: 'CLIENT_INITIATED' })).toBe(false)
    expect(isDuplicateIdentity(undefined)).toBe(false)
  })
})

describe('room service helpers', () => {
  it('maps the signal URL to HTTPS', () => {
    expect(roomServiceBaseUrl('wss://x.livekit.cloud/')).toBe('https://x.livekit.cloud')
    expect(roomServiceBaseUrl('ws://localhost:7880')).toBe('http://localhost:7880')
  })

  it('mints a room-scoped admin token', async () => {
    const token = await roomAdminToken(KEY, SECRET, 'room-a', NOW)
    const claims = await verifyJwt(token, SECRET, NOW)
    expect(claims).toMatchObject({ iss: KEY, video: { room: 'room-a', roomAdmin: true, roomCreate: true } })
  })
})

describe('isNewerSession', () => {
  it('is false when the identity is no longer in the room', () => {
    expect(isNewerSession(null, { sid: 'PA_old' })).toBe(false)
  })

  it('compares session ids when both are known', () => {
    expect(isNewerSession({ sid: 'PA_new' }, { sid: 'PA_old' })).toBe(true)
    expect(isNewerSession({ sid: 'PA_old' }, { sid: 'PA_old' })).toBe(false)
  })

  it('falls back to join times without session ids', () => {
    expect(isNewerSession({ joinedAtMs: '1800000005000' }, { joinedAtMs: '1800000000000' })).toBe(true)
    expect(isNewerSession({ joinedAtMs: '1800000000000' }, { joinedAtMs: '1800000000000' })).toBe(false)
    expect(isNewerSession({}, { joinedAtMs: '1800000000000' })).toBe(false)
  })
})

describe('sessionStartedAfter', () => {
  it('is true for a session that joined at or after the given time', () => {
    expect(sessionStartedAfter({ joinedAtMs: '1800000005000' }, new Date(1_800_000_000_000).toISOString())).toBe(true)
    expect(sessionStartedAfter({ joinedAtMs: '1800000000000' }, new Date(1_800_000_000_000).toISOString())).toBe(true)
  })

  it('is false for an older session or an unknown join time', () => {
    expect(sessionStartedAfter({ joinedAtMs: '1799999999000' }, new Date(1_800_000_000_000).toISOString())).toBe(false)
    expect(sessionStartedAfter({}, new Date(1_800_000_000_000).toISOString())).toBe(false)
  })
})
