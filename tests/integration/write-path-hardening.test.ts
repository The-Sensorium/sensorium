import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  adminClient,
  assignPlatformRole,
  cleanup,
  createCluster,
  createUser,
  onboardUser,
  TINY_PNG,
  type TestUser,
} from './helpers'

// Guards migration 0222: each test reproduces an exploit found in the write
// path review and asserts it is now refused.
describe('write path hardening', () => {
  const admin = adminClient()
  const userIds: string[] = []
  const clusterIds: string[] = []

  beforeEach(() => {
    userIds.length = 0
    clusterIds.length = 0
  })

  afterEach(async () => {
    await cleanup(admin, clusterIds, userIds)
  })

  async function member(prefix: string): Promise<TestUser> {
    const u = await createUser(admin, prefix)
    userIds.push(u.id)
    await onboardUser(admin, u.id, { dob: '1995-04-12' })
    return u
  }

  async function cluster(memberIds: string[], opts: { mode?: string } = {}): Promise<string> {
    const id = await createCluster(admin, { memberIds, status: 'active', mode: opts.mode })
    clusterIds.push(id)
    return id
  }

  it('refuses ballots cast as another member, while vote_on still works', async () => {
    const a = await member('wph-vote-a')
    const b = await member('wph-vote-b')
    const c = await member('wph-vote-c')
    const clusterId = await cluster([a.id, b.id, c.id])
    const { data: vote } = await admin
      .from('votes')
      .insert({ cluster_id: clusterId, type: 'replace_member', initiated_by: b.id, target_member_id: c.id })
      .select('id')
      .single()

    const { error: forged } = await a.client
      .from('vote_responses')
      .insert({ vote_id: vote!.id, user_id: b.id, choice: 'yes' })
    expect(forged).not.toBeNull()

    const { error: own } = await a.client.rpc('vote_on', { p_vote_id: vote!.id, p_choice: 'yes' })
    expect(own).toBeNull()
    const { data: rows } = await admin.from('vote_responses').select('user_id').eq('vote_id', vote!.id)
    expect((rows ?? []).map((r) => r.user_id)).toEqual([a.id])
  })

  it('refuses retargeting an invitation and accepting a stale one', async () => {
    const a = await member('wph-inv-a')
    const other = await member('wph-inv-other')
    const target = await cluster([other.id], { mode: 'birth_year' })
    const own = await cluster([other.id])
    const { data: inv } = await admin
      .from('invitations')
      .insert({ cluster_id: own, user_id: a.id, status: 'expired' })
      .select('id')
      .single()

    await a.client.from('invitations').update({ cluster_id: target, status: 'pending' }).eq('id', inv!.id)
    const { data: after } = await admin.from('invitations').select('cluster_id, status').eq('id', inv!.id).single()
    expect(after).toEqual({ cluster_id: own, status: 'expired' })

    // Even a pending invitation is refused once its round no longer invites the user.
    await admin.from('invitations').update({ status: 'pending' }).eq('id', inv!.id)
    const { error } = await a.client.rpc('accept_invitation', { p_invitation_id: inv!.id })
    expect(error?.message).toBe('invitation_not_current')

    await admin
      .from('invitations')
      .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
      .eq('id', inv!.id)
    const { error: expired } = await a.client.rpc('accept_invitation', { p_invitation_id: inv!.id })
    expect(expired?.message).toBe('invitation_expired')

    const { count } = await admin
      .from('cluster_members')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', a.id)
    expect(count).toBe(0)
  })

  it('does not let a stale decline void another invitee', async () => {
    const a = await member('wph-dec-a')
    const invitee = await member('wph-dec-invitee')
    const other = await member('wph-dec-other')
    const clusterId = await cluster([other.id])
    const { data: inv } = await admin
      .from('invitations')
      .insert({ cluster_id: clusterId, user_id: a.id, status: 'expired' })
      .select('id')
      .single()
    const { data: round } = await admin
      .from('replacement_rounds')
      .insert({ cluster_id: clusterId, mode: 'exact_birthdate', status: 'inviting', invited_user_id: invitee.id })
      .select('id')
      .single()

    const { error } = await a.client.rpc('decline_invitation', { p_invitation_id: inv!.id })
    expect(error).toBeNull()
    const { data: after } = await admin
      .from('replacement_rounds')
      .select('status, invited_user_id')
      .eq('id', round!.id)
      .single()
    expect(after).toEqual({ status: 'inviting', invited_user_id: invitee.id })
  })

  it('refuses direct queue, message, signal and reaction writes', async () => {
    const a = await member('wph-direct-a')
    const clusterId = await cluster([a.id])

    const { error: queue } = await a.client
      .from('queue_entries')
      .insert({ user_id: a.id, mode: 'birth_year', queue_key: 'attacker-chosen' })
    expect(queue).not.toBeNull()

    const { error: message } = await a.client
      .from('messages')
      .insert({ cluster_id: clusterId, author_id: a.id, content: 'direct' })
    expect(message).not.toBeNull()

    const { error: signal } = await a.client
      .from('signals')
      .insert({ cluster_id: clusterId, author_id: a.id, prompt: 'direct' })
    expect(signal).not.toBeNull()

    const { data: msgId } = await a.client.rpc('send_message', { p_cluster_id: clusterId, p_content: 'hi' })
    const { error: reaction } = await a.client
      .from('message_reactions')
      .insert({ message_id: msgId as string, user_id: a.id, emoji: 'x', cluster_id: clusterId })
    expect(reaction).not.toBeNull()
  })

  it('keeps profile email in sync with the sign-in address', async () => {
    const a = await member('wph-email-a')
    await a.client.from('profiles').update({ email: 'new.moderator@example.com' }).eq('id', a.id)
    const { data } = await admin.from('profiles').select('email').eq('id', a.id).single()
    expect(data?.email).toBe(a.email.toLowerCase())
  })

  it('refuses foreign image paths and never purges a co-member object', async () => {
    const a = await member('wph-img-a')
    const b = await member('wph-img-b')
    const clusterId = await cluster([a.id, b.id])
    const victim = `${clusterId}/${crypto.randomUUID()}.png`
    const { error: upErr } = await b.client.storage
      .from('posts-images')
      .upload(victim, TINY_PNG, { contentType: 'image/png' })
    expect(upErr).toBeNull()

    const { error: foreign } = await a.client.rpc('create_post', {
      p_cluster_id: clusterId,
      p_content: 'x',
      p_image_url: `other-cluster/${crypto.randomUUID()}.png`,
    })
    expect(foreign?.message).toBe('image_path_invalid')

    // Same-cluster path that A did not upload: the post is allowed, but
    // deleting it must leave B's object alone.
    const { data: postId, error: postErr } = await a.client.rpc('create_post', {
      p_cluster_id: clusterId,
      p_content: 'x',
      p_image_url: victim,
    })
    expect(postErr).toBeNull()
    const { error: delErr } = await a.client.rpc('delete_post', { p_post_id: postId as string })
    expect(delErr).toBeNull()

    const { data: signed } = await b.client.storage.from('posts-images').createSignedUrl(victim, 60)
    expect(signed?.signedUrl).toBeTruthy()
  })

  it('lists only objects the account uploaded for account deletion', async () => {
    const a = await member('wph-acct-a')
    const b = await member('wph-acct-b')
    const clusterId = await cluster([a.id, b.id])
    const mine = `${clusterId}/${crypto.randomUUID()}.png`
    const theirs = `${clusterId}/${crypto.randomUUID()}.png`
    await a.client.storage.from('chat-images').upload(mine, TINY_PNG, { contentType: 'image/png' })
    await b.client.storage.from('chat-images').upload(theirs, TINY_PNG, { contentType: 'image/png' })
    // A message by A that names B's object must not put it on A's list.
    await a.client.rpc('send_message', { p_cluster_id: clusterId, p_image_url: theirs })

    const { data, error } = await admin.rpc('get_storage_objects_for_account', {
      p_user_id: a.id,
      p_offset: 0,
      p_limit: 1000,
    })
    expect(error).toBeNull()
    const paths = (data as { bucket: string; path: string }[]).map((r) => `${r.bucket}:${r.path}`)
    expect(paths).toContain(`chat-images:${mine}`)
    expect(paths).not.toContain(`chat-images:${theirs}`)
  })

  it('accepts Klipy GIFs and refuses other hosts', async () => {
    const a = await member('wph-gif-a')
    const clusterId = await cluster([a.id])

    const { error: ok } = await a.client.rpc('send_message', {
      p_cluster_id: clusterId,
      p_content: 'gif:https://static.klipy.com/ii/abc/def.gif',
    })
    expect(ok).toBeNull()

    const { error: bad } = await a.client.rpc('send_message', {
      p_cluster_id: clusterId,
      p_content: 'gif:https://tracker.example.com/pixel.gif',
    })
    expect(bad?.message).toBe('gif_not_allowed')

    const { error: badPost } = await a.client.rpc('create_post', {
      p_cluster_id: clusterId,
      p_gif_url: 'http://static.klipy.com/insecure.gif',
    })
    expect(badPost?.message).toBe('gif_not_allowed')
  })

  it('caps vote names and reaction text', async () => {
    const a = await member('wph-len-a')
    const clusterId = await cluster([a.id])

    const { error: name } = await a.client.rpc('start_name_vote', {
      p_cluster_id: clusterId,
      p_name: 'x'.repeat(51),
    })
    expect(name?.message).toBe('invalid_name')

    const { data: msgId } = await a.client.rpc('send_message', { p_cluster_id: clusterId, p_content: 'hi' })
    const { error: emoji } = await a.client.rpc('toggle_message_reaction', {
      p_message_id: msgId as string,
      p_emoji: 'y'.repeat(33),
    })
    expect(emoji?.message).toBe('emoji_too_long')
  })

  it('rate limits raising signals', async () => {
    const a = await member('wph-sig-a')
    const clusterId = await cluster([a.id])
    for (let i = 0; i < 10; i++) {
      const { error } = await a.client.rpc('raise_signal', { p_cluster_id: clusterId, p_prompt: `need ${i}` })
      expect(error).toBeNull()
    }
    const { error } = await a.client.rpc('raise_signal', { p_cluster_id: clusterId, p_prompt: 'one more' })
    expect(error?.message).toMatch(/rate/)
  })

  it('does not let a moderator warn staff', async () => {
    const mod = await member('wph-warn-mod')
    const otherMod = await member('wph-warn-other')
    await assignPlatformRole(admin, mod.id, 'moderator')
    await assignPlatformRole(admin, otherMod.id, 'moderator')
    const { error } = await mod.client.rpc('issue_warning', {
      p_user_id: otherMod.id,
      p_reason: 'test',
    })
    expect(error?.message).toBe('cannot_restrict_staff')
    await admin.from('user_roles').delete().in('user_id', [mod.id, otherMod.id])
  })
})
