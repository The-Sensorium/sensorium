import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, BackHandler, Pressable, Text, TextInput, View, type TextInputInstance } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { ArrowBendUpLeftIcon, CheckIcon, GifIcon, PaperPlaneTiltIcon, PlusIcon, XIcon } from 'phosphor-react-native'
import { AttachMenu } from './AttachMenu'
import { PencilIcon } from './PencilIcon'
import { CollapsibleChrome } from './CollapsibleChrome'
import { GifPicker } from './room/GifPicker'
import { GifBadge } from './GifBadge'
import { AttachmentPreview } from './room/AttachmentPreview'
import { MentionSuggestions, type MentionOption } from './room/MentionSuggestions'
import {
  useCreateComment,
  useEditComment,
  uploadPostImage,
  COMMENT_CONTENT_MAX,
  type PostComment,
} from '../features/posts'
import {
  EVERYONE_NAME,
  filterMentionCandidates,
  matchesEveryone,
  parseMentionQuery,
  type MentionMember,
} from '../features/mentions'
import type { Gif } from '../features/gifs'
import { toErrorMessage } from '../lib/error'
import { errorHaptic, successHaptic } from '../lib/haptics'
import { radii } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { resolveParentCommentId, type ReplyTarget } from './comment-helpers'
import { canCrop, type AttachImage } from '../lib/attach-image'
import { requestCrop } from '../lib/crop-session'
import { pickAttachPhoto, pickFailedMessage, type PhotoSource } from '../lib/pick-attach-photo'

export function CommentComposer({
  clusterId,
  postId,
  comments,
  replyTo,
  editing,
  members,
  selfId,
  onCancelReply,
  onEditDone,
  onPosted,
}: {
  clusterId: string
  postId: string
  comments: PostComment[]
  replyTo: ReplyTarget | null
  editing?: { id: string; content: string } | null
  members: MentionMember[]
  selfId: string | null
  onCancelReply(): void
  onEditDone?(): void
  onPosted(commentId: string): void
}) {
  const t = useTheme()
  const [draft, setDraft] = useState('')
  const [image, setImage] = useState<AttachImage | null>(null)
  const [gif, setGif] = useState<Gif | null>(null)
  const [gifOpen, setGifOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mention, setMention] = useState<{ start: number; end: number; query: string } | null>(null)
  // onChangeText fires before onSelectionChange, so a caret state lags one
  // keystroke. Track the live text in refs and parse from the selection
  // handler, which carries the fresh position for the new text.
  const draftRef = useRef('')
  const editTextRef = useRef('')
  const focusedRef = useRef(false)
  const inputRef = useRef<TextInputInstance>(null)
  const create = useCreateComment(clusterId)
  const edit = useEditComment(clusterId)

  // Edit mode borrows this composer, mirroring the room: the comment draft
  // stays untouched while the original text loads into editText, so realtime
  // updates never clobber an in-progress edit. Loaded only on open/close or
  // when the target comment switches.
  const [editText, setEditText] = useState('')
  const [prevEditingId, setPrevEditingId] = useState<string | null>(null)
  const focusedEditId = useRef<string | null>(null)
  const editingIdNow = editing?.id ?? null
  if (editingIdNow !== prevEditingId) {
    setPrevEditingId(editingIdNow)
    setEditText(editing?.content ?? '')
    if (editingIdNow) {
      setGifOpen(false)
      setMenuOpen(false)
      setMention(null)
    }
  }
  useEffect(() => {
    if (editing && focusedEditId.current !== editing.id) {
      focusedEditId.current = editing.id
      editTextRef.current = editing.content ?? ''
      inputRef.current?.focus()
    }
    if (!editing) focusedEditId.current = null
  })

  // Android Back closes an open photo menu or GIF picker before it leaves the post.
  const panelOpen = menuOpen || gifOpen
  useFocusEffect(
    useCallback(() => {
      if (!panelOpen) return
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        setMenuOpen(false)
        setGifOpen(false)
        return true
      })
      return () => sub.remove()
    }, [panelOpen]),
  )

  const mentionMembers = useMemo(
    () => (selfId ? members.filter((m) => m.id !== selfId) : members),
    [members, selfId],
  )
  const showEveryone = mention !== null && matchesEveryone(mention.query)
  const mentionCandidates = useMemo(() => {
    if (!mention || mentionMembers.length === 0) return []
    return filterMentionCandidates(mention.query, mentionMembers, selfId ?? '').slice(
      0,
      showEveryone ? 7 : 8,
    )
  }, [mention, mentionMembers, selfId, showEveryone])
  const mentionOpen = mention !== null && (showEveryone || mentionCandidates.length > 0)
  const mentionOptions = useMemo<MentionOption[]>(
    () => [
      ...(showEveryone ? [{ key: 'everyone', kind: 'everyone' as const }] : []),
      ...mentionCandidates.map((member) => ({ key: member.id, kind: 'member' as const, member })),
    ],
    [showEveryone, mentionCandidates],
  )

  function insertToken(name: string) {
    if (!mention) return
    const tag = `@${name} `
    if (editing) {
      const next = `${editText.slice(0, mention.start)}${tag}${editText.slice(mention.end)}`
      setEditText(next)
      editTextRef.current = next
    } else {
      const next = `${draft.slice(0, mention.start)}${tag}${draft.slice(mention.end)}`
      setDraft(next)
      draftRef.current = next
    }
    setMention(null)
  }

  function insertMention(member: MentionMember) {
    insertToken(member.display_name)
  }

  function insertEveryone() {
    insertToken(EVERYONE_NAME)
  }

  const replyId = replyTo?.id
  useEffect(() => {
    if (!replyId) return
    // The composer is a single always-mounted input (Instagram pattern), so
    // the ref is stable, but focus must still wait a frame for the
    // "Replying to" chip layout to commit, otherwise Android drops the
    // keyboard open request made against a stale layout frame. A delayed
    // retry covers the cases where the first request still loses the race
    // (observed as Reply taps that set the chip but never open the keyboard).
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus()
    })
    const retry = setTimeout(() => {
      inputRef.current?.focus()
    }, 120)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(retry)
    }
  }, [replyId])

  // The reply target comes from this same list, so a miss is usually a
  // transient refetch gap rather than a deletion. Only cancel once the
  // target was seen in a loaded list and is now gone from a non-empty one.
  // Posting already falls back to top-level via resolveParentCommentId
  // regardless, so a missed notice is harmless.
  const seenReplyRef = useRef<string | null>(null)
  useEffect(() => {
    if (!replyTo) {
      seenReplyRef.current = null
      return
    }
    if (comments.some((c) => c.id === replyTo.id)) {
      seenReplyRef.current = replyTo.id
      return
    }
    if (seenReplyRef.current === replyTo.id && comments.length > 0) {
      onCancelReply()
      setError('The comment you were replying to is no longer available. Posting as a top-level comment instead.')
    }
  }, [comments, replyTo, onCancelReply])

  async function pickPhoto(source: PhotoSource) {
    setMenuOpen(false)
    setError(null)
    try {
      const photo = await pickAttachPhoto(source)
      if (!photo) return
      setGif(null)
      setImage({ uri: photo.uri, mime: photo.mime, width: photo.width, height: photo.height })
    } catch (e) {
      setError(toErrorMessage(e, pickFailedMessage(source)))
    }
  }

  async function handleCrop() {
    if (!image) return
    setError(null)
    try {
      const cropped = await requestCrop(image)
      if (cropped) setImage(cropped)
    } catch (e) {
      setError(toErrorMessage(e, 'Could not crop that image. Try again.'))
    }
  }

  async function handleComment() {
    const content = draft.trim()
    if ((!content && !image && !gif) || create.isPending) return
    setMenuOpen(false)
    setError(null)
    const parentCommentId = resolveParentCommentId(comments, replyTo)
    try {
      let commentId: string
      if (gif) {
        commentId = await create.mutateAsync({ postId, content: content || null, gifUrl: gif.url, parentCommentId })
      } else if (image) {
        const path = await uploadPostImage(clusterId, image.uri, image.mime, image.width, image.height)
        commentId = await create.mutateAsync({ postId, content: content || null, imageUrl: path, parentCommentId })
      } else {
        commentId = await create.mutateAsync({ postId, content: content || null, parentCommentId })
      }
      setDraft('')
      draftRef.current = ''
      setImage(null)
      setGif(null)
      setMention(null)
      onPosted(commentId)
      successHaptic()
    } catch (e) {
      errorHaptic()
      setError(toErrorMessage(e, 'Could not comment. Try again.'))
    }
  }

  async function handleSaveEdit() {
    const content = editText.trim()
    if (!content || edit.isPending || !editing) return
    setError(null)
    try {
      await edit.mutateAsync({ commentId: editing.id, content })
      onEditDone?.()
      successHaptic()
    } catch (e) {
      errorHaptic()
      setError(toErrorMessage(e, 'Could not edit this comment. Try again.'))
    }
  }

  const isEditing = editing != null
  const canSave = editText.trim().length > 0 && !edit.isPending
  const hasContent = Boolean(draft.trim() || image || gif)
  const sendDisabled = !hasContent || create.isPending
  const gifActive = Boolean(gif) || gifOpen
  // While typing, the photo and GIF buttons hide so the text gets the
  // full width; Send stays visible outside the input container.
  // Whitespace alone keeps the chrome: hiding for a lone space would serve
  // nothing since send stays disabled until there is real content.
  const isTyping = draft.trim().length > 0

  function handleDraftChange(value: string) {
    setDraft(value)
    draftRef.current = value
    // Both toggles hide while typing, so neither the menu nor the GIF picker
    // may linger above the composer without its trigger visible.
    if (value.trim().length > 0) {
      setGifOpen(false)
      setMenuOpen(false)
    }
  }

  function handleEditChange(value: string) {
    setEditText(value)
    editTextRef.current = value
  }

  function handleSelectionChange(pos: number) {
    if (!focusedRef.current) return
    setMention(parseMentionQuery(editing ? editTextRef.current : draftRef.current, pos))
  }

  return (
    <View>
      {isEditing ? (
        <View style={{ marginBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.surfaceRaised, borderRadius: radii.md, paddingHorizontal: 12, paddingVertical: 4 }}>
          <PencilIcon size={14} color={t.onSurfaceVariant} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, fontWeight: '600', color: t.onSurface }}>Editing comment</Text>
            <Text style={{ fontSize: 12, color: t.onSurfaceVariant }} numberOfLines={1}>
              {editing?.content.trim() ? editing.content : 'Comment'}
            </Text>
          </View>
          <Pressable
            accessibilityLabel="Cancel edit"
            onPress={onEditDone}
            hitSlop={14}
            style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
          >
            <XIcon size={14} color={t.onSurfaceVariant} />
          </Pressable>
        </View>
      ) : replyTo ? (
        <View style={{ marginBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.surfaceRaised, borderRadius: radii.md, paddingHorizontal: 12, paddingVertical: 4 }}>
          <ArrowBendUpLeftIcon size={14} color={t.onSurfaceVariant} />
          <Text style={{ flex: 1, fontSize: 12, color: t.onSurfaceVariant }} numberOfLines={1}>
            Replying to <Text style={{ fontWeight: '600', color: t.onSurface }}>{replyTo.authorName}</Text>
          </Text>
          <Pressable
            accessibilityLabel="Cancel reply"
            onPress={onCancelReply}
            hitSlop={14}
            style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
          >
            <XIcon size={14} color={t.onSurfaceVariant} />
          </Pressable>
        </View>
      ) : null}
      {!isEditing && image ? (
        // The same preview the chat composer stages, dimmed while it uploads.
        <AttachmentPreview
          image={image}
          uploading={create.isPending}
          onRemove={() => setImage(null)}
          onCrop={canCrop(image) ? () => void handleCrop() : undefined}
        />
      ) : !isEditing && gif ? (
        <View style={{ marginBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.surfaceContainer, borderRadius: radii.pill, paddingHorizontal: 12, paddingVertical: 6 }}>
            <GifIcon size={14} color={t.onSurfaceVariant} />
            <Text style={{ fontSize: 12, color: t.onSurfaceVariant }}>{gif.title || 'GIF'}</Text>
          </View>
          <Pressable
            accessibilityLabel="Remove media"
            onPress={() => {
              setImage(null)
              setGif(null)
            }}
            hitSlop={14}
            style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
          >
            <XIcon size={14} color={t.onSurfaceVariant} />
          </Pressable>
        </View>
      ) : null}
      {!isEditing && gifOpen ? (
        <View style={{ marginBottom: 8 }}>
          <GifPicker
            pending={create.isPending}
            onSelect={(g) => {
              setGif(g)
              setImage(null)
              setGifOpen(false)
            }}
          />
        </View>
      ) : null}
      {!isEditing && menuOpen ? <AttachMenu onPick={(source) => void pickPhoto(source)} /> : null}
      {mentionOpen ? (
        <MentionSuggestions
          options={mentionOptions}
          onSelectEveryone={insertEveryone}
          onSelectMember={insertMention}
        />
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            // Same input surface as the cluster chat composer in both modes.
            backgroundColor: t.surfaceRaised,
            borderWidth: 1,
            borderColor: t.outline,
            borderRadius: radii.md,
            paddingStart: 6,
            paddingEnd: 4,
            paddingVertical: 2,
          }}
        >
          <CollapsibleChrome shown={!isTyping && !isEditing} width={48} height={48}>
            <Pressable
              accessibilityLabel="Add a photo"
              accessibilityRole="button"
              accessibilityState={{ expanded: menuOpen }}
              onPress={() => {
                setGifOpen(false)
                setMenuOpen((o) => !o)
              }}
              hitSlop={8}
              style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
            >
              {menuOpen ? (
                <XIcon size={20} color={t.onSurfaceVariant} />
              ) : (
                <PlusIcon size={20} color={image ? t.primary : t.onSurfaceVariant} />
              )}
            </Pressable>
          </CollapsibleChrome>
          <TextInput
            ref={inputRef}
            value={isEditing ? editText : draft}
            onChangeText={isEditing ? handleEditChange : handleDraftChange}
            onSelectionChange={(e) => handleSelectionChange(e.nativeEvent.selection.start)}
            onFocus={() => {
              focusedRef.current = true
            }}
            onBlur={() => {
              focusedRef.current = false
              setMention(null)
            }}
            maxLength={COMMENT_CONTENT_MAX}
            multiline
            // No numberOfLines: on Android it pins the field to an exact line
            // count, which would stop the composer growing with wrapped text.
            placeholder={isEditing ? 'Edit comment…' : 'Comment...'}
            placeholderTextColor={t.onSurfaceVariant}
            accessibilityLabel={isEditing ? 'Edit comment' : 'Add a comment'}
            style={{
              flex: 1,
              paddingHorizontal: 12,
              paddingVertical: 10,
              fontSize: 16,
              lineHeight: 22,
              maxHeight: 110,
              textAlignVertical: 'center',
              color: t.onSurface,
            }}
          />
          <CollapsibleChrome shown={!isTyping && !isEditing} width={48} height={48}>
            <Pressable
              accessibilityLabel="Add a GIF"
              accessibilityRole="button"
              onPress={() => {
                setMenuOpen(false)
                setGifOpen((o) => !o)
              }}
              hitSlop={8}
              style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
            >
              <GifBadge color={gifActive ? t.primary : t.onSurfaceVariant} />
            </Pressable>
          </CollapsibleChrome>
        </View>
        <CollapsibleChrome shown={isEditing || !gifOpen} width={48} height={48} gap={8} trailing>
        <Pressable
          disabled={isEditing ? !canSave : sendDisabled}
          accessibilityRole="button"
          accessibilityLabel={isEditing ? 'Save edit' : 'Send comment'}
          accessibilityState={{ disabled: isEditing ? !canSave : sendDisabled }}
          onPress={() => (isEditing ? void handleSaveEdit() : void handleComment())}
          style={{
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: t.primary,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: (isEditing ? !canSave : sendDisabled) ? 0.4 : 1,
          }}
        >
          {create.isPending || edit.isPending ? (
            <ActivityIndicator size="small" color={t.onPrimary} />
          ) : isEditing ? (
            <CheckIcon size={20} color={t.onPrimary} weight="bold" />
          ) : (
            <PaperPlaneTiltIcon size={22} color={t.onPrimary} />
          )}
        </Pressable>
        </CollapsibleChrome>
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={{ marginTop: 4, fontSize: 12, color: t.error }}>
          {error}
        </Text>
      ) : null}
    </View>
  )
}
