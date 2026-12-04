import { Redirect, useLocalSearchParams } from 'expo-router'
import { useMyClusters } from '../../../src/features/matching'
import { PostComposer } from '../../../src/components/PostComposer'

export default function NewPostScreen() {
  const { clusterId } = useLocalSearchParams<{ clusterId?: string }>()
  const clusters = useMyClusters()
  if (!clusterId) return <Redirect href="/posts" />
  const name = clusters.data?.find((c) => c.cluster.id === clusterId)?.cluster.name
  return <PostComposer clusterId={clusterId} clusterName={name} />
}
