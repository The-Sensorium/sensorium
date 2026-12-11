import { useState, type RefObject } from 'react'
import { Pressable, Text, View, type ViewInstance } from 'react-native'
import { ArrowBendUpLeftIcon, DotsThreeVerticalIcon, HeartIcon } from 'phosphor-react-native'
import Animated, { FadeOut } from 'react-native-reanimated'
import { useAuth } from '../auth-context'
import { Avatar } from './Avatar'
import { MentionText } from './room/MentionText'
import type { MentionMember } from '../features/mentions'
import { PostActionsSheet } from './PostActionsSheet'
import { PostMedia } from './PostMedia'
import { ConfirmDialog } from './ConfirmDialog'
import { openReport } from '../lib/report-navigation'
import { useDeleteComment, type PostComment } from '../features/posts'
import { toErrorMessage } from '../lib/error'
import { lightHaptic } from '../lib/haptics'
import { dateTimeFormatter } from './room/format'
import { radii, withAlpha } from '../lib/theme-tokens'
import { useTheme } from '../lib/use-theme'

export function CommentItem({
  comment,
  clusterId,
  author,
  members,
  repliedToName,
  onReply,
  onLike,
  onEdit,
  likeCount = 0,
  likedByMe = false,
  highlighted,
  innerRef,
}: {
  comment: PostComment
  clusterId: string
  author: { id: string; display_name: string; avatar_url: string | null; avatar_thumb_url?: string | null } | undefined
  members: MentionMember[]
  repliedToName?: string
  onReply?: (comment: PostComment) => void
  onLike?: (commentId: string) => void
  onEdit?: (comment: PostComment) => void
  likeCount?: number
  likedByMe?: boolean
  highlighted?: boolean
  innerRef?: RefObject<ViewInstance | null>
}) {
  const t = useTheme()
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const isMine = comment.author_id === userId
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const del = useDeleteComment(clusterId)

  async function handleDelete() {
    setDeleteError(null)
    try {
      await del.mutateAsync(comment.id)
      setConfirmOpen(false)
    } catch (e) {
      setDeleteError(toErrorMessage(e, 'Could not delete this comment. Try again.'))
    }
  }

  return (
    <View
      ref={innerRef}
      style={{
        flexDirection: 'row',
        gap: 12,
      }}
    >
      {/* First child, so it sits behind the whole comment. It reaches past the
          row without taking layout space, and fades once it is cleared. */}
      {highlighted ? (
        <Animated.View
          exiting={FadeOut.duration(300)}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            position: 'absolute',
            top: -8,
            bottom: -4,
            start: -8,
            end: -8,
            borderRadius: radii.md,
            backgroundColor: withAlpha(t.primary, 0.12),
          }}
        />
      ) : null}
      <Avatar name={author?.display_name ?? 'Member'} src={author?.avatar_url} thumbSrc={author?.avatar_thumb_url ?? author?.avatar_url} size={32} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurface }}>
            {author?.display_name ?? 'Member'}
          </Text>
          {isMine ? <Text style={{ fontSize: 12, color: t.onSurfaceVariant }}>(you)</Text> : null}
          <Text style={{ fontSize: 12, color: t.onSurfaceVariant }}>
            · {dateTimeFormatter.format(new Date(comment.created_at))}
            {comment.edited_at ? ' · edited' : ''}
          </Text>
        </View>
        {comment.content || comment.image_url || comment.gif_url ? (
          <View style={{ paddingVertical: 6 }}>
            {comment.content ? (
              <Text style={{ marginTop: 2, fontSize: 14, lineHeight: 20, color: t.onSurface }}>
                {repliedToName ? (
                  <Text style={{ fontWeight: '600', color: t.primary }}>@{repliedToName} </Text>
                ) : null}
                <MentionText content={comment.content} members={members} clusterId={clusterId} fontSize={14} lineHeight={20} />
              </Text>
            ) : null}
            <PostMedia imageUrl={comment.image_url} gifUrl={comment.gif_url} alt={comment.content ?? 'Comment media'} />
          </View>
        ) : null}
        {/* Primary actions stay grouped near the content, overflow inline after Reply. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginLeft: -8 }}>
          {onLike ? (
            <Pressable
              accessibilityLabel="Like comment"
              accessibilityRole="button"
              accessibilityState={{ selected: likedByMe }}
              onPress={() => {
                lightHaptic()
                onLike(comment.id)
              }}
              hitSlop={8}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 8, minHeight: 44 }}
            >
              <HeartIcon
                size={22}
                color={likedByMe ? t.like : t.onSurfaceVariant}
                weight={likedByMe ? 'fill' : 'bold'}
              />
              <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurfaceVariant }}>
                {likeCount}
              </Text>
            </Pressable>
          ) : null}
          {onReply ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reply to comment"
              onPress={() => onReply(comment)}
              hitSlop={8}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 8, minHeight: 44 }}
            >
              <ArrowBendUpLeftIcon size={20} color={t.onSurfaceVariant} />
              <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurfaceVariant }}>Reply</Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Comment actions"
            onPress={() => setMenuOpen(true)}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 8, minHeight: 44 }}
          >
            <DotsThreeVerticalIcon size={20} weight="bold" color={t.onSurfaceVariant} />
          </Pressable>
        </View>
      </View>
      <PostActionsSheet
        open={menuOpen}
        mine={isMine}
        label="Comment actions"
        onClose={() => setMenuOpen(false)}
        onEdit={
          onEdit && comment.content
            ? () => {
                setMenuOpen(false)
                onEdit(comment)
              }
            : undefined
        }
        onDelete={() => {
          setMenuOpen(false)
          setDeleteError(null)
          setConfirmOpen(true)
        }}
        onReport={() => {
          setMenuOpen(false)
          if (author) {
            openReport({
              clusterId,
              targetId: author.id,
              targetName: author.display_name,
              content: { kind: 'comment', id: comment.id },
            })
          }
        }}
      />
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => { if (!del.isPending) setConfirmOpen(false) }}
        title="Delete comment?"
        body="This removes this comment and any replies to it. This action can't be undone."
        error={deleteError}
        confirmTitle="Delete"
        confirmLoadingTitle="Deleting…"
        loading={del.isPending}
        tone="error"
        onConfirm={() => void handleDelete()}
      />
    </View>
  )
}
