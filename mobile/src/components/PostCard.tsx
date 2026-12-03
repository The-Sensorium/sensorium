import { useEffect, useState, type ReactNode } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { Link } from 'expo-router'
import { ChatCenteredTextIcon, DotsThreeVerticalIcon, HeartIcon } from 'phosphor-react-native'
import { useAuth } from '../auth-context'
import { PREVIEW_LINES, splitPostPreview, type PostPreview } from '../lib/post-preview'
import { Avatar } from './Avatar'
import { LinkifiedText } from './LinkifiedText'
import { PostActionsSheet } from './PostActionsSheet'
import { PostMedia } from './PostMedia'
import { Modal } from './Modal'
import { ConfirmDialog } from './ConfirmDialog'
import { ReportModal } from './ReportModal'
import { useDeletePost, useEditPost, type Post } from '../features/posts'
import { toErrorMessage } from '../lib/error'
import { errorHaptic, lightHaptic, mediumHaptic, successHaptic } from '../lib/haptics'
import { formatPostAge, formatPostTimestamp } from './room/format'
import { fonts, radii, shadowShape } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'
import { PrimaryButton } from './ui'

/** One action in the post action row, sized to its icon, word and count.
 * Without an onPress it is a plain label, not a control. */
function PostAction({
  icon,
  label,
  count,
  accessibilityLabel,
  selected,
  onPress,
}: {
  icon: ReactNode
  label: string
  count: number
  accessibilityLabel: string
  selected?: boolean
  onPress?: () => void
}) {
  const t = useTheme()
  const textStyle = { fontSize: 14, lineHeight: 20, fontWeight: '600', color: t.onSurfaceVariant } as const
  const content = (
    <>
      {icon}
      <Text style={{ ...textStyle, flexShrink: 1 }} numberOfLines={1} maxFontSizeMultiplier={1.4}>
        {`${label} · ${count}`}
      </Text>
    </>
  )
  const rowStyle = { flexShrink: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, paddingHorizontal: 16, borderRadius: radii.pill } as const

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel} style={rowStyle}>
        {content}
      </View>
    )
  }

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : { selected }}
      onPress={onPress}
      style={({ pressed }) => ({ ...rowStyle, backgroundColor: pressed ? t.surfaceHigh : 'transparent' })}
    >
      {content}
    </Pressable>
  )
}

export function PostCard({
  post,
  clusterId,
  author,
  likeCount,
  likedByMe,
  commentCount,
  onLike,
  onDeleted,
  clusterName,
  compact,
  onReady,
}: {
  post: Post
  clusterId: string
  author: { id: string; display_name: string; avatar_url: string | null; avatar_thumb_url?: string | null } | undefined
  likeCount: number
  likedByMe: boolean
  commentCount: number
  onLike: (postId: string) => void
  onDeleted?: () => void
  clusterName?: string
  compact?: boolean
  onReady?: () => void
}) {
  const t = useTheme()
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const isMine = post.author_id === userId

  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(post.content ?? '')
  const [titleDraft, setTitleDraft] = useState(post.title ?? '')
  const [editError, setEditError] = useState<string | null>(null)
  const [reportOpen, setReportOpen] = useState(false)

  const edit = useEditPost(clusterId)
  const del = useDeletePost(clusterId)

  const hasMedia = Boolean(post.image_url || post.gif_url)
  // Measured for the text it was taken from, so an edit falls back to the
  // plain truncated body until the new text has been laid out.
  const [measured, setMeasured] = useState<{ text: string; preview: PostPreview | null } | null>(null)
  const previewBody = compact && !hasMedia ? post.content : null
  const preview = previewBody && measured?.text === previewBody ? measured.preview : null

  // Text-only cards have nothing to fetch, so they are ready as soon as they
  // render. Media cards signal from PostMedia once the image has loaded.
  useEffect(() => {
    if (!hasMedia) onReady?.()
  }, [hasMedia, onReady])

  async function handleDelete() {
    setDeleteError(null)
    try {
      await del.mutateAsync(post.id)
      successHaptic()
      setConfirmOpen(false)
      onDeleted?.()
    } catch (e) {
      errorHaptic()
      setDeleteError(toErrorMessage(e, 'Could not delete your post. Try again.'))
    }
  }

  async function handleEdit() {
    const content = draft.trim()
    if (!content || edit.isPending) return
    setEditError(null)
    try {
      await edit.mutateAsync({ postId: post.id, content, title: titleDraft.trim() || null })
      setEditing(false)
    } catch (e) {
      setEditError(toErrorMessage(e, 'Could not edit your post. Try again.'))
    }
  }

  // Feeds show a short age; the post detail view (not compact) keeps the
  // exact date and time so a post can still be referenced precisely.
  const fullTimestamp = formatPostTimestamp(post.created_at)
  const shownTime = compact ? formatPostAge(post.created_at) : fullTimestamp
  const metaLabel = [clusterName, fullTimestamp, post.edited_at ? 'edited' : null].filter(Boolean).join(', ')

  return (
    <View
      style={{ backgroundColor: t.surfacePost, borderRadius: radii.xl, marginBottom: 12, ...shadowShape, shadowColor: t.shadowColor }}
    >
      {/* The card's padding lives on the Pressable so the action row can pull
          its 48px buttons into it (aligning icons with the text edge) while
          staying inside the Pressable's bounds, where Android accepts touches. */}
      <Link href={{ pathname: '/posts/[postId]', params: { postId: post.id } }} asChild>
        <Pressable
          onLongPress={() => {
            mediumHaptic()
            setMenuOpen(true)
          }}
          delayLongPress={350}
          style={{ padding: 16 }}
        >
          {/* Header is shared by compact and full cards so the avatar,
              author, date, and cluster label match on every page. The right
              padding leaves room for the actions button above the Pressable. */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 36 }}>
            <Avatar name={author?.display_name ?? 'Member'} src={author?.avatar_url} thumbSrc={author?.avatar_thumb_url ?? author?.avatar_url} size={40} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontSize: 15, lineHeight: 20, color: t.onSurface }} numberOfLines={1} maxFontSizeMultiplier={1.4}>
                <Text style={{ fontWeight: '600' }}>{author?.display_name ?? 'Member'}</Text>
                {isMine ? <Text style={{ fontSize: 13, color: t.onSurfaceVariant }}> (you)</Text> : null}
              </Text>
              <Text
                style={{ marginTop: 2, fontSize: 13, lineHeight: 18, color: t.onSurfaceVariant }}
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
                accessibilityLabel={metaLabel}
              >
                {clusterName ? (
                  <>
                    <Text style={{ fontWeight: '600', color: t.primary }}>{clusterName}</Text>
                    {' · '}
                  </>
                ) : null}
                {shownTime}
                {post.edited_at ? ' · edited' : null}
              </Text>
            </View>
          </View>
          {post.title ? (
            <Text
              style={{ marginTop: 12, fontFamily: fonts.displaySemiBold, fontSize: 17, lineHeight: 24, letterSpacing: -0.2, color: t.onSurface }}
              numberOfLines={compact ? 2 : undefined}
            >
              {post.title}
            </Text>
          ) : null}
          {post.content && !(compact && hasMedia) ? (
            <View style={{ marginTop: post.title ? 4 : 12 }}>
              {preview ? (
                <>
                  {preview.head ? <LinkifiedText text={preview.head} fontSize={15} lineHeight={22} /> : null}
                  {/* The card is the link to the full post, so "more" is a
                      cue at the end of the last line, not a second control. */}
                  <View style={{ flexDirection: 'row' }}>
                    <View style={{ flexShrink: 1 }}>
                      <LinkifiedText text={preview.last} fontSize={15} lineHeight={22} numberOfLines={1} />
                    </View>
                    <Text style={{ marginLeft: 4, fontSize: 15, lineHeight: 22, fontWeight: '600', color: t.primary }}>
                      more
                    </Text>
                  </View>
                </>
              ) : (
                <LinkifiedText text={post.content} fontSize={15} lineHeight={22} numberOfLines={compact ? PREVIEW_LINES : undefined} />
              )}
            </View>
          ) : null}
          {previewBody ? (
            // Off-screen copy at full length and the same width and styling
            // as the body, to read where the platform breaks its lines.
            <View style={{ height: 0, overflow: 'hidden' }} accessible={false} aria-hidden>
              <LinkifiedText
                text={previewBody}
                fontSize={15}
                lineHeight={22}
                hiddenFromAccessibility
                onTextLayout={(e) =>
                  setMeasured({ text: previewBody, preview: splitPostPreview(e.nativeEvent.lines.map((l) => l.text)) })
                }
              />
            </View>
          ) : null}
          <PostMedia imageUrl={post.image_url} gifUrl={post.gif_url} alt={post.content ?? 'Post media'} compact={compact} onReady={onReady} />
          {/* Like and Comment are spaced evenly, so the gap before Like,
              between them, and after Comment is the same even though the
              labels differ in width. The negative bottom margin pulls the 48px
              buttons into the card padding so no extra space trails the row. */}
          <View style={{ marginTop: 8, marginBottom: -8, flexDirection: 'row', justifyContent: 'space-evenly' }}>
            <PostAction
              icon={
                <HeartIcon
                  size={22}
                  color={likedByMe ? t.like : t.onSurfaceVariant}
                  weight={likedByMe ? 'fill' : 'bold'}
                />
              }
              label="Like"
              count={likeCount}
              accessibilityLabel={`Like post, ${likeCount}`}
              selected={likedByMe}
              onPress={() => {
                lightHaptic()
                onLike(post.id)
              }}
            />
            <PostAction
              icon={<ChatCenteredTextIcon size={22} color={t.onSurfaceVariant} weight="bold" />}
              label="Comment"
              count={commentCount}
              accessibilityLabel={`${commentCount} comments`}
            />
          </View>
        </Pressable>
      </Link>

      {/* Outside the card's Pressable so it is not a control nested in a
          link, and positioned inside the card so its full 48px target is
          within bounds. Centered on the 40px avatar (16 + 20 = 36). */}
      <Pressable
        accessibilityLabel="Post actions"
        accessibilityRole="button"
        onPress={() => setMenuOpen(true)}
        style={{ position: 'absolute', top: 12, right: 4, width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}
      >
        <DotsThreeVerticalIcon size={20} weight="bold" color={t.onSurfaceVariant} />
      </Pressable>

      <PostActionsSheet
        open={menuOpen}
        mine={isMine}
        onClose={() => setMenuOpen(false)}
        onEdit={() => {
          setMenuOpen(false)
          setEditing(true)
        }}
        onDelete={() => {
          setMenuOpen(false)
          setConfirmOpen(true)
        }}
        onReport={() => {
          setMenuOpen(false)
          setReportOpen(true)
        }}
      />

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => { if (!del.isPending) setConfirmOpen(false) }}
        title="Delete post?"
        body="This removes your post from the cluster. This action can't be undone."
        error={deleteError}
        confirmTitle="Delete"
        confirmLoadingTitle="Deleting…"
        loading={del.isPending}
        tone="error"
        onConfirm={() => void handleDelete()}
      />

      <Modal open={editing} onClose={() => setEditing(false)} title="Edit post">
        <View style={{ marginTop: 12, gap: 12 }}>
          <TextInput
            value={titleDraft}
            onChangeText={setTitleDraft}
            maxLength={200}
            placeholder="Post title (optional)"
            placeholderTextColor={t.onSurfaceVariant}
            style={{
              backgroundColor: t.surface,
              borderWidth: 1,
              borderColor: t.outline,
              borderRadius: radii.md,
              paddingHorizontal: 16,
              paddingVertical: 10,
              fontSize: 16,
              fontWeight: '600',
              minHeight: 48,
              color: t.onSurface,
            }}
          />
          <TextInput
            value={draft}
            onChangeText={setDraft}
            maxLength={2000}
            multiline
            numberOfLines={4}
            autoFocus
            style={{
              backgroundColor: t.surface,
              borderWidth: 1,
              borderColor: t.outline,
              borderRadius: radii.md,
              paddingHorizontal: 16,
              paddingVertical: 12,
              fontSize: 16,
              lineHeight: 24,
              minHeight: 104,
              textAlignVertical: 'top',
              color: t.onSurface,
            }}
          />
          {editError ? <Text style={{ fontSize: 12, lineHeight: 16, color: t.error }}>{editError}</Text> : null}
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            <Pressable onPress={() => setEditing(false)} hitSlop={8} style={{ paddingHorizontal: 16, paddingVertical: 12, minHeight: 48, justifyContent: 'center' }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurfaceVariant }}>Cancel</Text>
            </Pressable>
            <PrimaryButton
              title="Save"
              loading={edit.isPending}
              disabled={!draft.trim()}
              onPress={() => void handleEdit()}
            />
          </View>
        </View>
      </Modal>

      {author ? (
        <ReportModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          clusterId={clusterId}
          target={{ id: author.id, name: author.display_name }}
          contentTarget={{ kind: 'post', id: post.id }}
        />
      ) : null}
    </View>
  )
}
