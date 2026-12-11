import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, Text, View, type ViewInstance } from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { router, useLocalSearchParams } from 'expo-router'
import { ArrowLeftIcon } from 'phosphor-react-native'
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller'
import { useAuth } from '../../../src/auth-context'
import { useClusterMembers } from '../../../src/features/matching'
import { useCluster } from '../../../src/features/introductions'
import type { MentionMember } from '../../../src/features/mentions'
import {
  usePost,
  useMyClusterPostLikes,
  usePostCommentLikes,
  usePostComments,
  usePostCounts,
  useTogglePostLike,
  type PostComment,
} from '../../../src/features/posts'
import { buildFeedEngagement } from '../../../src/lib/posts-feed'
import { useClusterChannel } from '../../../src/features/realtime'
import { PostCard } from '../../../src/components/PostCard'
import { CommentComposer } from '../../../src/components/CommentComposer'
import { CommentThread } from '../../../src/components/CommentThread'
import type { ReplyTarget } from '../../../src/components/comment-helpers'
import { MutedHideBar, MutedPlaceholder } from '../../../src/components/MutedPlaceholder'
import { isMutedAuthor, mutedIds, useMyMutes } from '../../../src/features/moderation'
import { useTheme } from '../../../src/lib/use-theme'
import { useClusterBack } from '../../../src/lib/use-cluster-back'
import { Card, PostDetailSkeleton, Screen } from '../../../src/components/ui'

export default function PostDetailScreen() {
  const t = useTheme()
  const { postId = '', comment: deepLinkCommentId } = useLocalSearchParams<{ postId: string; comment?: string }>()
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null)
  const contentRef = useRef<ViewInstance>(null)
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  const post = usePost(postId || null)
  const clusterId = post.data?.cluster_id ?? null
  const cluster = useCluster(clusterId)
  const members = useClusterMembers(clusterId)
  // Counts and the caller's own likes share the feed's caches, so a post
  // opened from the feed needs no new request for them.
  const counts = usePostCounts(clusterId)
  const myLikes = useMyClusterPostLikes(clusterId)
  const comments = usePostComments(clusterId, postId || null)
  const commentLikes = usePostCommentLikes(clusterId, postId || null)
  const toggle = useTogglePostLike(clusterId)
  const myMutes = useMyMutes(clusterId != null)
  const mutedSet = useMemo(() => mutedIds(myMutes.data), [myMutes.data])
  const [revealed, setRevealed] = useState(false)
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null)
  // Editing borrows the composer (mirrors the room). Only one of reply/edit
  // is active at a time.
  const [editingComment, setEditingComment] = useState<PostComment | null>(null)
  // Notification deep link (?comment=) passes straight through to the
  // thread, which reports back once handled so the param is cleared. Each
  // new value (including a re-tap of the same comment) fires again.
  const scrollToCommentId = typeof deepLinkCommentId === 'string' ? deepLinkCommentId : null
  // A comment just sent is revealed the same way, once the list holds it.
  const [postedId, setPostedId] = useState<string | null>(null)
  const clearRevealed = useCallback(() => {
    setPostedId(null)
    router.setParams({ comment: undefined })
  }, [])
  // Stable identity: the composer's missing-target effect depends on these,
  // so inline arrows would re-run it on every render (each keystroke).
  const clearReply = useCallback(() => setReplyTo(null), [])
  const startEdit = useCallback((comment: PostComment) => {
    setReplyTo(null)
    setEditingComment(comment)
  }, [])
  const startReply = useCallback((target: ReplyTarget) => {
    setEditingComment(null)
    setReplyTo(target)
  }, [])
  const finishEdit = useCallback(() => setEditingComment(null), [])
  const composerHeight = useSharedValue(0)

  useClusterChannel(clusterId)
  const goBack = useClusterBack('/posts')

  // The footer height is measured into a shared value for the chat scroll
  // view. Reset it on post change so the next post does not inherit the
  // previous composer's height (reply chip, image preview, GIF picker).
  useEffect(() => {
    composerHeight.value = 0
    setReplyTo(null)
    setEditingComment(null)
    setPostedId(null)
    setRevealed(false)
  }, [postId, composerHeight])

  const memberById = useMemo(
    () => new Map((members.data ?? []).map((m) => [m.id, m])),
    [members.data],
  )
  // Member list for @-mention autocomplete and rendering. Names can be null in
  // the raw rows; MentionMember needs a string.
  const mentionMembers = useMemo<MentionMember[]>(
    () =>
      (members.data ?? []).map((m) => ({
        id: m.id,
        display_name: m.display_name ?? 'Member',
        avatar_url: m.avatar_url,
        avatar_thumb_url: m.avatar_thumb_url,
      })),
    [members.data],
  )

  // One reveal: wait for everything the post card and thread render (author,
  // counts, comments and their likes) instead of letting them fill in. A
  // failed secondary read settles too and falls back to defaults.
  const loading =
    post.isPending ||
    (post.data != null &&
      [myMutes, members, counts, myLikes, comments, commentLikes].some((q) => q.isPending))
  if (loading) {
    return (
      <Screen>
        <Pressable
          onPress={goBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}
          style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingVertical: 12, minHeight: 48, paddingRight: 16, marginBottom: 12 }}
        >
          <ArrowLeftIcon size={18} color={t.primary} weight="bold" />
          <Text style={{ fontSize: 15, fontWeight: '600', color: t.primary }}>Back</Text>
        </Pressable>
        <PostDetailSkeleton />
      </Screen>
    )
  }

  if (!post.data) {
    return (
      <Screen>
        <Pressable
          onPress={goBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 12, minHeight: 48, alignSelf: 'flex-start', marginBottom: 8 }}
        >
          <ArrowLeftIcon size={18} color={t.primary} weight="bold" />
          <Text style={{ fontSize: 15, lineHeight: 20, fontWeight: '600', color: t.primary }}>Back</Text>
        </Pressable>
        <Card plain>
          <Text style={{ fontSize: 14, textAlign: 'center', color: t.onSurfaceVariant }}>
            This post isn’t available to you.
          </Text>
        </Card>
      </Screen>
    )
  }

  const p = post.data
  const arrivedId = comments.data?.some((c) => c.id === postedId) ? postedId : null
  const likeInfo = buildFeedEngagement(counts.data, myLikes.data, userId)(p.id)

  return (
    <Screen
      avoiding
      scrollRef={scrollRef}
      stickyFooterHeight={composerHeight}
      onStickyFooterLayout={(h) => {
        //Like AnimatedSplash's shared-value writes, this trips
        // react(immutability): writing .value is Reanimated's documented API
        // for feeding measured layout into extraContentPadding.
        composerHeight.value = h
      }}
      footer={
        <CommentComposer
          key={p.id}
          clusterId={clusterId!}
          postId={p.id}
          comments={comments.data ?? []}
          replyTo={replyTo}
          editing={editingComment ? { id: editingComment.id, content: editingComment.content ?? '' } : null}
          members={mentionMembers}
          selfId={userId}
          selfAvatar={{
            display_name: memberById.get(userId!)?.display_name ?? 'Member',
            avatar_url: memberById.get(userId!)?.avatar_url ?? null,
            avatar_thumb_url: memberById.get(userId!)?.avatar_thumb_url ?? null,
          }}
          onCancelReply={clearReply}
          onEditDone={finishEdit}
          onPosted={(commentId) => {
            clearReply()
            setPostedId(commentId)
          }}
        />
      }
    >
      {/* Plain wrapper (unstyled, collapsable off) so the thread can measure
          a deep-linked comment against the scroll content origin. Children
          keep their own margins, so layout is unchanged. */}
      <View ref={contentRef} collapsable={false}>
        <Pressable
          onPress={goBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}
          style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, paddingVertical: 12, minHeight: 48, paddingRight: 16, marginBottom: 12 }}
        >
          <ArrowLeftIcon size={18} color={t.primary} weight="bold" />
          <Text style={{ fontSize: 15, fontWeight: '600', color: t.primary }}>Back</Text>
        </Pressable>

        {isMutedAuthor(mutedSet, p.author_id) && !revealed ? (
          <MutedPlaceholder
            name={memberById.get(p.author_id)?.display_name ?? 'Member'}
            onToggle={() => setRevealed(true)}
            kind="post"
          />
        ) : (
          <View style={{ gap: 8 }}>
            {isMutedAuthor(mutedSet, p.author_id) ? (
              <MutedHideBar
                name={memberById.get(p.author_id)?.display_name ?? 'Member'}
                onToggle={() => setRevealed(false)}
                kind="post"
              />
            ) : null}
            <PostCard
              post={p}
              clusterId={clusterId!}
              author={memberById.get(p.author_id)}
              likeCount={likeInfo.likes}
              likedByMe={likeInfo.mine}
              commentCount={comments.data?.length ?? 0}
              onLike={(id) => void toggle.mutateAsync(id)}
              onDeleted={goBack}
              clusterName={cluster.data?.name}
            />
          </View>
        )}

        <CommentThread
          clusterId={clusterId!}
          comments={comments.data ?? []}
          commentLikes={commentLikes.data ?? []}
          memberById={memberById}
          members={mentionMembers}
          onReply={startReply}
          onEdit={startEdit}
          deepLinkCommentId={arrivedId ?? scrollToCommentId}
          scrollRef={scrollRef}
          contentRef={contentRef}
          onDeepLinkHandled={clearRevealed}
        />
        <View style={{ height: 16 }} />
      </View>
    </Screen>
  )
}
