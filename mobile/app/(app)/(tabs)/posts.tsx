import { useCallback, useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { NewspaperIcon, PlusIcon } from 'phosphor-react-native'
import { Link, useFocusEffect } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuth } from '../../../src/auth-context'
import { useClusterMembers, useMyClusters } from '../../../src/features/matching'
import {
  useLoadEarlierPosts,
  POSTS_PAGE_SIZE,
  sortPostsForFeed,
  type PostSort,
} from '../../../src/features/posts'
import {
  useClusterPosts,
  useMyClusterPostLikes,
  usePostCounts,
  useTogglePostLike,
} from '../../../src/features/posts'
import { useClusterChannel } from '../../../src/features/realtime'
import { useMarkPostsSeen, useNewPostsCounts } from '../../../src/features/posts-badge'
import { isMutedAuthor, mutedIds, toggleRevealedId, useMyMutes } from '../../../src/features/moderation'
import { MutedHideBar, MutedPlaceholder } from '../../../src/components/MutedPlaceholder'
import { PostCard } from '../../../src/components/PostCard'
import { PostPublications } from '../../../src/components/PostPublications'
import { usePostPublications } from '../../../src/features/post-publishing'
import { radii, shadowShape, spacing } from '../../../src/lib/theme-tokens'
import { useTheme } from '../../../src/lib/use-theme'
import { Card, EmptyState, ErrorText, FeedSkeleton, SegmentedControl } from '../../../src/components/ui'
import { usePullToRefresh } from '../../../src/lib/use-pull-to-refresh'
import { CLUSTER_SIZE } from '../../../src/lib/constants'
import { badgeLabel } from '../../../src/lib/tab-badge'
import { buildFeedEngagement, isFeedPending, resolveFeedClusterId } from '../../../src/lib/posts-feed'

export default function PostsFeedScreen() {
  const t = useTheme()
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null

  const clusters = useMyClusters()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [sort, setSort] = useState<PostSort>('new')

  const clusterIds = useMemo(() => (clusters.data ?? []).map((c) => c.cluster.id), [clusters.data])
  const clusterId = resolveFeedClusterId(selectedId, clusterIds)
  const posts = useClusterPosts(clusterId)
  const newPosts = useNewPostsCounts(clusterIds)
  const markSeen = useMarkPostsSeen()
  const [focused, setFocused] = useState(false)
  useFocusEffect(
    useCallback(() => {
      setFocused(true)
      return () => setFocused(false)
    }, []),
  )
  // Clear only the cluster whose feed is actually open. The other chips keep
  // their counts until the user switches to them, and the tab badge keeps
  // counting posts elsewhere.
  const newestPostId = posts.data?.[0]?.id
  useEffect(() => {
    if (!focused || !clusterId) return
    void markSeen(clusterId)
  }, [focused, clusterId, newestPostId, markSeen])
  const members = useClusterMembers(clusterId)
  const likes = useMyClusterPostLikes(clusterId)
  const counts = usePostCounts(clusterId)
  const toggle = useTogglePostLike(clusterId)
  const loadEarlier = useLoadEarlierPosts(clusterId)
  const myMutes = useMyMutes(clusterId != null)
  const mutedSet = useMemo(() => mutedIds(myMutes.data), [myMutes.data])
  const pull = usePullToRefresh([
    () => clusters.refetch(),
    // Never force-fetch the per-cluster queries while clusterless:
    // refetch() on a disabled query runs its queryFn, which throws
    // 'No cluster' and would surface as a feed error.
    () => (clusterId ? posts.refetch() : Promise.resolve()),
    () => (clusterId ? members.refetch() : Promise.resolve()),
    () => (clusterId ? likes.refetch() : Promise.resolve()),
    () => (clusterId ? counts.refetch() : Promise.resolve()),
    () => myMutes.refetch(),
  ])
  const [revealed, setRevealed] = useState<Set<string>>(new Set())
  function toggleReveal(id: string) {
    setRevealed((prev) => toggleRevealedId(prev, id))
  }

  useClusterChannel(clusterId)

  // A post just sent belongs at the top, which only the New sort guarantees.
  // Only a higher id is a new send; dismissing a row must not undo a Top sort.
  const latestSend = Math.max(0, ...usePostPublications().map((p) => p.mutationId))
  const [sortedFor, setSortedFor] = useState(latestSend)
  if (latestSend > sortedFor) {
    setSortedFor(latestSend)
    setSort('new')
  }

  const memberById = useMemo(
    () => new Map((members.data ?? []).map((m) => [m.id, m])),
    [members.data],
  )
  // Counts come from the cluster-wide aggregate, so earlier pages and live
  // arrivals are covered without refetching likes or comments per page.
  const engagement = useMemo(
    () => buildFeedEngagement(counts.data, likes.data, userId),
    [counts.data, likes.data, userId],
  )

  const sorted = useMemo(
    () => sortPostsForFeed(posts.data ?? [], sort, (p) => engagement(p.id)),
    [posts.data, sort, engagement],
  )

  const selected = (clusters.data ?? []).find((c) => c.cluster.id === clusterId)
  const hasMore =
    (posts.data?.length ?? 0) >= POSTS_PAGE_SIZE && loadEarlier.data?.hasMore !== false
  const hasClusters = (clusters.data ?? []).length > 0
  const inCluster = !clusters.isPending && hasClusters
  const feedLoading = isFeedPending({
    clusters,
    hasClusters,
    clusterId,
    card: [posts, myMutes, members, counts, likes],
  })

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: t.background }}>
      <FlatList
        data={inCluster && !feedLoading ? sorted : []}
        keyExtractor={(post) => post.id}
        windowSize={5}
        initialNumToRender={6}
        maxToRenderPerBatch={10}
        removeClippedSubviews={false}
        renderItem={({ item: post }) => {
          const postMuted = isMutedAuthor(mutedSet, post.author_id)
          if (postMuted && !revealed.has(post.id)) {
            const author = memberById.get(post.author_id)
            return (
              <MutedPlaceholder
                name={author?.display_name ?? 'Member'}
                onToggle={() => toggleReveal(post.id)}
                kind="post"
              />
            )
          }
          const e = engagement(post.id)
          return (
            <View style={{ gap: 8 }}>
              {postMuted ? (
                <MutedHideBar
                  name={memberById.get(post.author_id)?.display_name ?? 'Member'}
                  onToggle={() => toggleReveal(post.id)}
                  kind="post"
                />
              ) : null}
              <PostCard
                post={post}
                clusterId={clusterId!}
                compact
                author={memberById.get(post.author_id)}
                likeCount={e.likes}
                likedByMe={e.mine}
                commentCount={e.comments}
                onLike={(postId) => void toggle.mutateAsync(postId)}
              />
            </View>
          )
        }}
        ListHeaderComponent={
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, rowGap: 12, marginBottom: 16 }}>
              <Text style={{ fontSize: 24, lineHeight: 30, letterSpacing: -0.2, fontWeight: '600', color: t.onSurface }} accessibilityRole="header">Posts</Text>
              <View style={{ marginLeft: 'auto' }}>
                <SegmentedControl
                  accessibilityLabel="Sort posts"
                  value={sort}
                  onChange={setSort}
                  options={[
                    { value: 'new', label: 'New' },
                    { value: 'top', label: 'Top' },
                  ]}
                />
              </View>
            </View>
            <ErrorText message={clusters.isError || posts.isError || myMutes.isError ? null : pull.error} />
            {inCluster ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                {(clusters.data ?? []).map((c) => {
                  const active = c.cluster.id === clusterId
                  // The open cluster is being read right now, so hide its count
                  // even before the mark-seen refetch lands.
                  const newCount = active ? 0 : (newPosts.data?.get(c.cluster.id) ?? 0)
                  return (
                    <Pressable
                      key={c.cluster.id}
                      onPress={() => setSelectedId(c.cluster.id)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={
                        newCount > 0
                          ? `${c.cluster.name}, ${newCount} new ${newCount === 1 ? 'post' : 'posts'}`
                          : c.cluster.name
                      }
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radii.pill, paddingHorizontal: 16, paddingVertical: 12, minHeight: 48, justifyContent: 'center', backgroundColor: active ? t.surfaceContainer : 'transparent' }}
                    >
                      <Text style={{ fontSize: 14, lineHeight: 20, fontWeight: '600', color: active ? t.primary : t.onSurfaceVariant }} numberOfLines={1}>
                        {c.cluster.name}
                      </Text>
                      {newCount > 0 && (
                        <View
                          testID={`cluster-new-posts-${c.cluster.id}`}
                          style={{ minWidth: 20, minHeight: 20, borderRadius: 10, backgroundColor: t.error, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}
                        >
                          <Text style={{ fontSize: 11, lineHeight: 16, fontWeight: '600', color: t.onError }} maxFontSizeMultiplier={1.4}>
                            {badgeLabel(newCount)}
                          </Text>
                        </View>
                      )}
                    </Pressable>
                  )
                })}
              </View>
            ) : null}
            {inCluster && clusterId ? (
              <Link href={{ pathname: '/posts/new', params: { clusterId } }} asChild>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="New post"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.primary, borderRadius: radii.pill, paddingHorizontal: 16, paddingVertical: 12, minHeight: 48, alignSelf: 'flex-start', marginBottom: 16, ...shadowShape, shadowColor: t.shadowColor }}
                >
                  <PlusIcon size={16} color={t.onPrimary} weight="bold" />
                  <Text style={{ fontSize: 16, lineHeight: 24, fontWeight: '600', color: t.onPrimary }}>New post</Text>
                </Pressable>
              </Link>
            ) : null}
            <PostPublications />
          </>
        }
        ListEmptyComponent={
          feedLoading ? (
            <FeedSkeleton />
          ) : clusters.isError ? (
            <Card>
              <Text accessibilityRole="alert" style={{ fontSize: 14, lineHeight: 20, textAlign: 'center', color: t.error }}>
                Couldn’t load your clusters. Please try again.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Try loading posts again"
                hitSlop={8}
                onPress={() => pull.onRefresh()}
                style={{ marginTop: 4, paddingVertical: 8, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: t.primary }}>
                  Try again
                </Text>
              </Pressable>
            </Card>
          ) : !inCluster ? (
            <EmptyState
              icon={NewspaperIcon}
              title="Your cluster’s posts show up here"
              body={`Photos and updates from the ${CLUSTER_SIZE - 1} people you’re matched with.`}
              action={{ title: 'Find your cluster', href: '/clusters' }}
            />
          ) : posts.isError || myMutes.isError ? (
            <Card>
              <Text accessibilityRole="alert" style={{ fontSize: 14, lineHeight: 20, textAlign: 'center', color: t.error }}>
                Couldn’t load posts. Please try again.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Try loading posts again"
                hitSlop={8}
                onPress={() => pull.onRefresh()}
                style={{ marginTop: 4, paddingVertical: 8, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: t.primary }}>
                  Try again
                </Text>
              </Pressable>
            </Card>
          ) : (
            <Card plain>
              <View style={{ alignItems: 'center', padding: 16 }}>
                <NewspaperIcon size={28} color={t.onSurfaceVariant} />
                <Text style={{ marginTop: 12, fontSize: 14, textAlign: 'center', color: t.onSurfaceVariant }}>
                  No posts in {selected?.cluster.name ?? 'this cluster'} yet. Share the first one.
                </Text>
              </View>
            </Card>
          )
        }
        ListFooterComponent={
          inCluster && hasMore && sorted.length > 0 ? (
            <Pressable
              onPress={() => void loadEarlier.mutate()}
              disabled={loadEarlier.isPending}
              style={{ backgroundColor: t.surfaceContainer, borderRadius: radii.pill, paddingVertical: 12, paddingHorizontal: 24, minHeight: 48, justifyContent: 'center', alignItems: 'center', opacity: loadEarlier.isPending ? 0.6 : 1 }}
            >
              {loadEarlier.isPending ? (
                <ActivityIndicator size="small" color={t.onSurfaceVariant} />
              ) : (
                <Text style={{ fontSize: 14, fontWeight: '600', color: t.onSurfaceVariant }}>
                  Load earlier posts
                </Text>
              )}
            </Pressable>
          ) : undefined
        }
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1, padding: spacing.containerMargin, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={pull.refreshing}
            onRefresh={pull.onRefresh}
            tintColor={t.primary}
            colors={[t.primary]}
            progressBackgroundColor={t.surfaceContainer}
          />
        }
      />
    </SafeAreaView>
  )
}
