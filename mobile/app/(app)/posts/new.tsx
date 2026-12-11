import { useState } from 'react'
import { Redirect, useLocalSearchParams } from 'expo-router'
import { useMyClusters } from '../../../src/features/matching'
import { usePostPublications } from '../../../src/features/post-publishing'
import { PostComposer } from '../../../src/components/PostComposer'

export default function NewPostScreen() {
  const { clusterId, draftId } = useLocalSearchParams<{ clusterId?: string; draftId?: string }>()
  const clusters = useMyClusters()
  const publications = usePostPublications()
  // Read once: publishing changes the entry while this screen is still closing.
  const [unsent] = useState(() => publications.find((p) => p.input.draftId === draftId)?.input)
  if (!clusterId || (draftId && !unsent)) return <Redirect href="/posts" />
  const name = clusters.data?.find((c) => c.cluster.id === clusterId)?.cluster.name
  return <PostComposer clusterId={clusterId} clusterName={name ?? unsent?.clusterName} unsent={unsent} />
}
