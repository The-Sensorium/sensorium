import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../app/auth-context'
import type { Database, Json } from '../lib/database.types'
import { requireSupabase, type MatchingMode } from '../lib/supabase'
import { prepareImage } from '../lib/image'

type Message = Database['public']['Tables']['messages']['Row']
type Profile = Database['public']['Tables']['profiles']['Row']
type Reaction = Database['public']['Tables']['message_reactions']['Row']
export type MessageRead = Database['public']['Functions']['get_message_reads']['Returns'][number]

export const CHAT_PAGE_SIZE = 100

// Deterministic tie-break for messages sharing a created_at (same-transaction
// inserts): the fetch orders by id, so the cache sort must match.
const byCreatedIdAsc = (a: Message, b: Message) =>
  a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)

/**
 * The room's newest messages, oldest first. A cluster outlives its members and
 * can accumulate thousands of rows, so the room loads only the latest page and
 * fetches earlier pages on demand (useLoadEarlierMessages).
 *
 * A refetch only returns the newest page. The query keeps any earlier pages the
 * user already loaded, so invalidations from send/edit/delete don't truncate
 * the timeline, while rows inside the fresh window stay authoritative.
 */
export function useClusterMessages(clusterId: string | null, enabled = true) {
  const queryClient = useQueryClient()

  return useQuery({
    queryKey: ['cluster-messages', clusterId ?? 'none'],
    enabled: enabled && clusterId !== null,
    queryFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const key: ['cluster-messages', string] = ['cluster-messages', clusterId]
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .eq('cluster_id', clusterId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(CHAT_PAGE_SIZE)
      if (error) throw error
      const fresh = ((data ?? []) as Message[]).sort(byCreatedIdAsc)
      if (fresh.length === 0) return queryClient.getQueryData<Message[]>(key) ?? []
      const oldestFresh = fresh[0]!
      const newestFresh = fresh[fresh.length - 1]!
      // Keep cached rows outside the fresh window: strictly older rows are
      // earlier pages, strictly newer rows may have arrived via the live
      // channel while this refetch was in flight.
      const fromExisting = (queryClient.getQueryData<Message[]>(key) ?? []).filter((m) => {
        if (m.created_at < oldestFresh.created_at) return true
        if (m.created_at > newestFresh.created_at) return true
        if (m.created_at === oldestFresh.created_at) return m.id < oldestFresh.id
        if (m.created_at === newestFresh.created_at) return m.id > newestFresh.id
        return false
      })
      const byId = new Map<string, Message>()
      for (const m of [...fromExisting, ...fresh]) byId.set(m.id, m)
      return [...byId.values()].sort(byCreatedIdAsc)
    },
  })
}

/**
 * Load one earlier page of messages and prepend it to the cache. The cursor is
 * inclusive on created_at with a client-side dedupe, so messages sharing the
 * oldest timestamp aren't skipped at a page boundary. The live channel keeps
 * appending new messages, so the cache can grow past the initial page cap while
 * the room is open. Returns how many rows were added and whether a full page
 * came back (i.e. more may exist before the cursor).
 */
export function useLoadEarlierMessages(clusterId: string | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (): Promise<{ added: number; hasMore: boolean }> => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const key: ['cluster-messages', string] = ['cluster-messages', clusterId]
      const current = queryClient.getQueryData<Message[]>(key) ?? []
      const oldest = current[0]
      let query = supabase
        .from('messages')
        .select('*')
        .eq('cluster_id', clusterId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(CHAT_PAGE_SIZE)
      if (oldest) query = query.lte('created_at', oldest.created_at)
      const { data, error } = await query
      if (error) throw error
      const older = ((data ?? []) as Message[]).sort(byCreatedIdAsc)
      // Functional update so a message appended by the live channel while this
      // query is in flight isn't clobbered by a stale snapshot.
      queryClient.setQueryData<Message[]>(key, (existing) => {
        const byId = new Map<string, Message>()
        for (const m of [...older, ...(existing ?? current)]) byId.set(m.id, m)
        return [...byId.values()].sort(byCreatedIdAsc)
      })
      const added = older.filter((m) => !current.some((c) => c.id === m.id)).length
      // A full page means older history may remain, but only when it made
      // progress: the inclusive cursor can return the same full page twice
      // when many rows share a timestamp, and that must read as exhausted.
      return { added, hasMore: older.length === CHAT_PAGE_SIZE && added > 0 }
    },
  })
}

export interface SendVoiceNote {
  audioUrl: string
  audioDurationSec: number
  audioWaveform: number[] | null
  audioMime: string
}

export function useSendMessage() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({
      clusterId,
      content,
      imageUrl,
      replyToId,
      voice,
    }: {
      clusterId: string
      content: string | null
      imageUrl?: string
      replyToId?: string
      voice?: SendVoiceNote
    }) => {
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('send_message', {
        p_cluster_id: clusterId,
        p_content: content ?? undefined,
        p_image_url: imageUrl ?? undefined,
        p_reply_to_id: replyToId ?? undefined,
        p_audio_url: voice?.audioUrl ?? undefined,
        p_audio_duration_sec: voice?.audioDurationSec ?? undefined,
        p_audio_waveform: (voice?.audioWaveform ?? undefined) as Json | undefined,
        p_audio_mime: voice?.audioMime ?? undefined,
      })
      if (error) throw error
      return data as string
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ['cluster-messages', variables.clusterId] })
    },
  })
}

/** Rows per reactions request: PostgREST caps a response at max_rows (1000). */
export const REACTIONS_PAGE_SIZE = 1000

const quoteFilterValue = (value: string) => `"${value.replace(/[\\"]/g, '\\$&')}"`

/**
 * PostgREST `or` filter for rows strictly after `last` in primary key order
 * (message_id, user_id, emoji). Paging by key instead of offset keeps a page
 * from skipping or repeating rows when reactions change between requests.
 */
export function afterReactionKey(last: Pick<Reaction, 'message_id' | 'user_id' | 'emoji'>) {
  const emoji = quoteFilterValue(last.emoji)
  return [
    `message_id.gt.${last.message_id}`,
    `and(message_id.eq.${last.message_id},user_id.gt.${last.user_id})`,
    `and(message_id.eq.${last.message_id},user_id.eq.${last.user_id},emoji.gt.${emoji})`,
  ].join(',')
}

/**
 * Reactions on the messages the room has loaded (RLS: active members). A busy
 * cluster collects reactions without bound, so the query covers only messages
 * at or after the oldest cached one, and reads it in pages so no response is
 * cut off at the PostgREST row cap. The room refetches this when an earlier
 * page of messages loads, and the live channel patches new reactions in.
 */
export function useClusterReactions(clusterId: string | null) {
  const queryClient = useQueryClient()

  return useQuery({
    queryKey: ['cluster-reactions', clusterId ?? 'none'],
    enabled: clusterId !== null,
    queryFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const loaded = queryClient.getQueryData<Message[]>(['cluster-messages', clusterId])
      const since = loaded?.[0]?.created_at
      if (!since) return [] as Reaction[]
      const supabase = requireSupabase()
      const reactions: Reaction[] = []
      let last: Reaction | undefined
      for (;;) {
        let query = supabase
          .from('message_reactions')
          .select('message_id,user_id,emoji,cluster_id,created_at,messages!inner(created_at)')
          .eq('cluster_id', clusterId)
          .gte('messages.created_at', since)
        if (last) query = query.or(afterReactionKey(last))
        const { data, error } = await query
          .order('message_id')
          .order('user_id')
          .order('emoji')
          .limit(REACTIONS_PAGE_SIZE)
        if (error) throw error
        const rows = data ?? []
        for (const { messages: _message, ...reaction } of rows) reactions.push(reaction as Reaction)
        if (rows.length < REACTIONS_PAGE_SIZE) break
        last = reactions[reactions.length - 1]
      }
      return reactions
    },
  })
}

/**
 * Members who read a message, with the immutable per-message read time
 * (message_reads, 0049). The room calls this for the message in the Info dialog;
 * the cluster_members UPDATE realtime handler invalidates it as members read.
 */
export function useMessageReads(clusterId: string | null, messageId: string | null) {
  return useQuery({
    queryKey: ['message-reads', clusterId ?? 'none', messageId ?? 'none'],
    enabled: clusterId !== null && messageId !== null,
    queryFn: async () => {
      if (!clusterId || !messageId) throw new Error('No cluster or message')
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_message_reads', { p_message_id: messageId })
      if (error) throw error
      return (data ?? []) as MessageRead[]
    },
  })
}

/**
 * Messages referenced by reply_to_id that aren't already in the room's loaded
 * window (a reply can point at an older message that scrolled out of the first
 * page). Bounded to the missing ids; returns a map so callers can merge it with
 * the loaded messages and render a reply preview.
 */
export function useReplyTargets(clusterId: string | null, parentIds: string[]) {
  return useQuery({
    queryKey: ['cluster-reply-targets', clusterId ?? 'none', [...parentIds].sort()],
    enabled: clusterId !== null && parentIds.length > 0,
    queryFn: async () => {
      if (!clusterId) throw new Error('No cluster')
      const supabase = requireSupabase()
      const ids = [...new Set(parentIds)]
      const map = new Map<string, Message>()
      for (let i = 0; i < ids.length; i += 50) {
        const { data, error } = await supabase
          .from('messages')
          .select('*')
          .in('id', ids.slice(i, i + 50))
        if (error) throw error
        for (const m of data ?? []) map.set(m.id, m as Message)
      }
      return map
    },
  })
}

/** Toggle the caller's reaction on a message optimistically: the emoji
 * appears/disappears immediately, rolls back on error, then reconciles with
 * the server. The write is the atomic toggle_message_reaction RPC (0106), so
 * a fast double-tap cannot double-write. Mirrors useTogglePostLike. */
export function useToggleReaction(clusterId: string | null) {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ messageId, emoji }: { messageId: string; emoji: string }) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('toggle_message_reaction', {
        p_message_id: messageId,
        p_emoji: emoji,
      })
      if (error) throw error
    },
    onMutate: async ({ messageId, emoji }) => {
      if (!clusterId || !userId) return
      await queryClient.cancelQueries({ queryKey: ['cluster-reactions', clusterId] })
      const prev = queryClient.getQueryData<Reaction[]>(['cluster-reactions', clusterId])
      queryClient.setQueryData<Reaction[]>(['cluster-reactions', clusterId], (cur) => {
        const base = cur ?? prev ?? []
        const mine = (r: Reaction) =>
          r.message_id === messageId && r.user_id === userId && r.emoji === emoji
        if (base.some(mine)) return base.filter((r) => !mine(r))
        return [
          ...base,
          { message_id: messageId, user_id: userId, emoji, cluster_id: clusterId, created_at: new Date().toISOString() },
        ]
      })
      return { prev }
    },
    onError: (_e, _vars, ctx) => {
      if (clusterId && ctx?.prev) {
        queryClient.setQueryData(['cluster-reactions', clusterId], ctx.prev)
      }
    },
    onSettled: () => {
      if (clusterId) {
        void queryClient.invalidateQueries({ queryKey: ['cluster-reactions', clusterId] })
      }
    },
  })
}

/** Edit own message: author-only RLS update of content + edited_at. */
export function useEditMessage(clusterId: string | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async ({ messageId, content }: { messageId: string; content: string }) => {
      const supabase = requireSupabase()
      const { error } = await supabase
        .from('messages')
        .update({ content, edited_at: new Date().toISOString() })
        .eq('id', messageId)
      if (error) throw error
    },
    onSuccess: () => {
      if (clusterId) {
        void queryClient.invalidateQueries({ queryKey: ['cluster-messages', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['cluster-reply-targets', clusterId] })
      }
    },
  })
}

/** Soft-delete own message via the delete_message RPC (0095). A direct UPDATE
 * cannot work: PostgREST always requests RETURNING, and the SELECT policy
 * hides rows with deleted_at set, so the returned row fails RLS. The message's
 * image (if any) becomes unreachable once the row is hidden, so remove the
 * object from chat-images too (member-scoped delete, migration 0050). */
export function useDeleteMessage(clusterId: string | null) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (messageId: string) => {
      const supabase = requireSupabase()
      // The voice object (if any) is removed server-side inside
      // delete_message; only the image path comes back for client cleanup.
      const { data: imageUrl, error } = await supabase.rpc('delete_message', {
        p_message_id: messageId,
      })
      if (error) throw error
      if (imageUrl) await deleteChatImage(imageUrl as string).catch(() => {})
    },
    onSuccess: (_data, messageId) => {
      if (clusterId) {
        // Drop the row from the cache immediately. The messages merge keeps
        // rows strictly newer than the fresh window (live-channel arrivals),
        // which would otherwise resurrect a just-deleted newest message until
        // the next invalidation.
        queryClient.setQueryData<Message[]>(['cluster-messages', clusterId], (cur) =>
          (cur ?? []).filter((m) => m.id !== messageId),
        )
        void queryClient.invalidateQueries({ queryKey: ['cluster-messages', clusterId] })
        void queryClient.invalidateQueries({ queryKey: ['cluster-reply-targets', clusterId] })
        // Other members learn about the delete from the message_deleted
        // broadcast the database sends on the private cluster channel (0219).
      }
    },
  })
}

const CHAT_IMAGE_TTL_SECONDS = 3600
const CHAT_IMAGE_STALE_MS = CHAT_IMAGE_TTL_SECONDS * 1000 - 60_000 // refresh a minute before expiry

/** Recover the storage path of a chat image from a stored value (URL or bare path). */
export function chatImageStoragePath(stored: string | null | undefined): string | null {
  if (!stored) return null
  if (stored.includes('..')) return null
  const pathRe = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\.[a-z0-9]+$/
  const sanitize = (raw: string | null): string | null => {
    if (!raw) return null
    if (raw.includes('..')) return null
    if (!pathRe.test(raw)) return null
    return raw
  }
  if (!stored.includes('/')) return sanitize(stored)
  const marker = '/chat-images/'
  const idx = stored.indexOf(marker)
  if (idx !== -1) {
    const raw = stored.slice(idx + marker.length).split('?')[0].split('#')[0]
    try {
      return sanitize(decodeURIComponent(raw))
    } catch {
      return sanitize(raw)
    }
  }
  return sanitize(stored)
}

/** Delete a chat-image object (member scoped by the 0050 storage policy). */
export async function deleteChatImage(stored: string | null | undefined): Promise<void> {
  const path = chatImageStoragePath(stored)
  if (!path) return
  const supabase = requireSupabase()
  const { error } = await supabase.storage.from('chat-images').remove([path])
  if (error) throw error
}

/** A short-lived signed URL for a chat-image, refreshed before it expires. */
export function useChatImageUrl(path: string) {
  return useQuery({
    queryKey: ['chat-image-url', path],
    queryFn: async () => {
      const supabase = requireSupabase()
      const { data, error } = await supabase.storage
        .from('chat-images')
        .createSignedUrl(path, CHAT_IMAGE_TTL_SECONDS)
      if (error) throw error
      if (!data?.signedUrl) throw new Error('No signed URL')
      return data.signedUrl
    },
    staleTime: CHAT_IMAGE_STALE_MS,
    gcTime: CHAT_IMAGE_TTL_SECONDS * 1000,
    refetchInterval: CHAT_IMAGE_STALE_MS,
    refetchIntervalInBackground: false,
  })
}

const VOICE_TTL_SECONDS = 3600
const VOICE_STALE_MS = VOICE_TTL_SECONDS * 1000 - 60_000

/** Recover the storage path of a voice note from a stored value. */
export function voiceNoteStoragePath(stored: string | null | undefined): string | null {
  if (!stored) return null
  if (stored.includes('..')) return null
  const pathRe = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\.[a-z0-9]+$/
  const sanitize = (raw: string | null): string | null => {
    if (!raw) return null
    if (raw.includes('..')) return null
    if (!pathRe.test(raw)) return null
    return raw
  }
  const marker = '/voice-notes/'
  const idx = stored.indexOf(marker)
  if (idx !== -1) {
    const raw = stored.slice(idx + marker.length).split('?')[0].split('#')[0]
    try {
      return sanitize(decodeURIComponent(raw))
    } catch {
      return sanitize(raw)
    }
  }
  return sanitize(stored)
}

/** Delete a voice-note object (member scoped by the 0200 storage policy). */
export async function deleteVoiceNote(stored: string | null | undefined): Promise<void> {
  const path = voiceNoteStoragePath(stored)
  if (!path) return
  const supabase = requireSupabase()
  const { error } = await supabase.storage.from('voice-notes').remove([path])
  if (error) throw error
}

/**
 * A short-lived signed URL for a voice note, refreshed before it expires.
 * Pass `{ refetch: false }` while playing: rotating the URL rebuilds the
 * audio element and drops the playback position.
 */
export function useVoiceNoteUrl(path: string | null | undefined, opts?: { refetch?: boolean }) {
  const refetch = opts?.refetch ?? true
  return useQuery({
    queryKey: ['voice-note-url', path ?? 'none'],
    enabled: Boolean(path),
    queryFn: async () => {
      if (!path) throw new Error('No voice note')
      const supabase = requireSupabase()
      const { data, error } = await supabase.storage
        .from('voice-notes')
        .createSignedUrl(path, VOICE_TTL_SECONDS)
      if (error) throw error
      if (!data?.signedUrl) throw new Error('No signed URL')
      return data.signedUrl
    },
    staleTime: VOICE_STALE_MS,
    gcTime: VOICE_TTL_SECONDS * 1000,
    refetchInterval: refetch ? VOICE_STALE_MS : false,
    refetchIntervalInBackground: false,
  })
}

/** Upload a recorded voice blob; returns the bare storage path. */
export async function uploadVoiceNote(
  clusterId: string,
  blob: Blob,
  mime: string,
  ext: string,
): Promise<string> {
  const supabase = requireSupabase()
  const safeExt = /^[a-z0-9]+$/.test(ext) ? ext : 'm4a'
  const path = `${clusterId}/${crypto.randomUUID()}.${safeExt}`
  const { error } = await supabase.storage.from('voice-notes').upload(path, blob, {
    contentType: mime,
    upsert: false,
  })
  if (error) throw error
  return path
}

/** Upload an image to the cluster's chat-images bucket; returns the storage path. */
export async function uploadChatImage(clusterId: string, file: File): Promise<string> {
  const supabase = requireSupabase()
  const prepared = await prepareImage(file, { maxDimension: 1600 })
  const ext = (prepared.name.split('.').pop() || 'webp').toLowerCase()
  const path = `${clusterId}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from('chat-images').upload(path, prepared, {
    contentType: prepared.type,
  })
  if (error) throw error
  return path
}

export function useLeaveCluster() {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (clusterId: string) => {
      const supabase = requireSupabase()
      const { error } = await supabase.rpc('leave_cluster', { p_cluster_id: clusterId })
      if (error) throw error
    },
    onSuccess: () => {
      if (userId) {
        void queryClient.invalidateQueries({ queryKey: ['my-clusters', userId] })
      }
    },
  })
}

/** Member's intro answers (RLS: readable by active members once the cluster is unlocked). */
export function useMemberIntroAnswers(
  clusterId: string | null,
  memberId: string | null,
  enabled = true,
) {
  return useQuery({
    queryKey: ['member-intro-answers', clusterId ?? 'none', memberId ?? 'none'],
    enabled: enabled && clusterId !== null && memberId !== null,
    queryFn: async () => {
      if (!clusterId || !memberId) throw new Error('No cluster or member')
      const supabase = requireSupabase()
      const { data, error } = await supabase
        .from('intro_answers')
        .select('question_id, answer, created_at')
        .eq('cluster_id', clusterId)
        .eq('user_id', memberId)
        .order('question_id', { ascending: true })
      if (error) throw error
      return data ?? []
    },
  })
}

export function useIntroQuestionMap() {
  return useQuery({
    queryKey: ['intro-question-map'],
    queryFn: async () => {
      const supabase = requireSupabase()
      const { data, error } = await supabase.rpc('get_intro_questions')
      if (error) throw error
      const map = new Map<number, string>()
      for (const q of data ?? []) map.set(q.id, q.prompt)
      return map
    },
  })
}

export interface ProfilePatch {
  display_name?: string
  bio?: string | null
  avatar_url?: string | null
  avatar_thumb_url?: string | null
  current_status?: string | null
  manual_status?: Database['public']['Enums']['profile_status']
  pronouns?: string | null
  timezone?: string | null
}

/** Update the signed-in user's own profile (RLS: self update). */
export function useUpdateProfile() {
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (patch: ProfilePatch) => {
      if (!userId) throw new Error('Not signed in')
      const supabase = requireSupabase()
      const { error } = await supabase.from('profiles').update(patch).eq('id', userId)
      if (error) throw error
    },
    // Returning the profile refetch keeps the mutation pending until the fresh
    // profile is cached, so forms comparing edits against it never see the
    // stale row between a successful save and the reload.
    onSuccess: () => {
      if (!userId) return
      void queryClient.invalidateQueries({ queryKey: ['cluster-members'] })
      return queryClient.invalidateQueries({ queryKey: ['profile', userId] })
    },
  })
}

export type { Message, Profile, Reaction }
export type { MatchingMode }
