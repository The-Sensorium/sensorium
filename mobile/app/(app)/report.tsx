import { Redirect, router, useLocalSearchParams } from 'expo-router'
import { ReportSheet } from '../../src/components/ReportSheet'

function close() {
  if (router.canGoBack()) router.back()
  else router.replace('/')
}

/** Transparent route for the report sheet; open it with openReport(). */
export default function ReportScreen() {
  const p = useLocalSearchParams<{
    clusterId?: string
    targetId?: string
    targetName?: string
    contentKind?: string
    contentId?: string
    messageId?: string
  }>()
  if (!p.clusterId || !p.targetId) return <Redirect href="/" />
  const kind: 'post' | 'comment' | null = p.contentKind === 'post' || p.contentKind === 'comment' ? p.contentKind : null
  const contentTarget = kind && p.contentId ? { kind, id: p.contentId } : undefined
  return (
    <ReportSheet
      onClose={close}
      clusterId={p.clusterId}
      target={{ id: p.targetId, name: p.targetName || 'Member' }}
      messageId={p.messageId}
      contentTarget={contentTarget}
    />
  )
}
