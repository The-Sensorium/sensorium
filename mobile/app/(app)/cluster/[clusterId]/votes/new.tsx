import { Redirect, useLocalSearchParams } from 'expo-router'
import { RenameClusterSheet, ReplaceMemberSheet } from '../../../../../src/components/votes/StartVoteSheet'
import { ClusterThemeProvider } from '../../../../../src/lib/cluster-theme'
import { useClusterBack } from '../../../../../src/lib/use-cluster-back'

/** Transparent route for starting a vote: `type` is `replace` or `name`. */
export default function StartVoteScreen() {
  const { clusterId = '', type } = useLocalSearchParams<{ clusterId: string; type?: string }>()
  const close = useClusterBack({ pathname: '/cluster/[clusterId]/votes', params: { clusterId } })
  if (!clusterId) return <Redirect href="/" />
  if (type !== 'replace' && type !== 'name') {
    return <Redirect href={{ pathname: '/cluster/[clusterId]/votes', params: { clusterId } }} />
  }
  return (
    <ClusterThemeProvider clusterId={clusterId}>
      {type === 'replace' ? (
        <ReplaceMemberSheet clusterId={clusterId} onClose={close} />
      ) : (
        <RenameClusterSheet clusterId={clusterId} onClose={close} />
      )}
    </ClusterThemeProvider>
  )
}
