import { View } from 'react-native'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../../../../src/auth-context'
import { useMyClusters } from '../../../../src/features/matching'
import { usePost } from '../../../../src/features/posts'
import { PostComposer } from '../../../../src/components/PostComposer'
import { LoadingView } from '../../../../src/components/ui'
import { useTheme } from '../../../../src/lib/use-theme'

export default function EditPostScreen() {
  const t = useTheme()
  const { postId } = useLocalSearchParams<{ postId: string }>()
  const auth = useAuth()
  const userId = auth.state === 'signedIn' ? auth.userId : null
  const post = usePost(postId ?? null)
  const clusters = useMyClusters()

  if (post.isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: t.background }}>
        <LoadingView label="Loading post…" />
      </View>
    )
  }
  // Only the author can edit; anything else (gone, hidden, someone else's)
  // falls back to the post page, which explains what happened.
  const loaded = post.data
  if (!loaded || loaded.author_id !== userId) {
    return <Redirect href={{ pathname: '/posts/[postId]', params: { postId } }} />
  }
  const name = clusters.data?.find((c) => c.cluster.id === loaded.cluster_id)?.cluster.name
  // Keyed by post so the composer seeds its fields from the loaded post once.
  return <PostComposer key={loaded.id} clusterId={loaded.cluster_id} clusterName={name} post={loaded} />
}
