import { router } from 'expo-router'

export interface ReportTarget {
  clusterId: string
  targetId: string
  targetName: string
  /** Reports a specific post or comment instead of the member. */
  content?: { kind: 'post' | 'comment'; id: string }
  /** Ties a member report to a chat message. */
  messageId?: string
}

/** Opens the report sheet, a transparent screen over the current one. */
export function openReport(target: ReportTarget) {
  router.push({
    pathname: '/report',
    params: {
      clusterId: target.clusterId,
      targetId: target.targetId,
      targetName: target.targetName,
      ...(target.content ? { contentKind: target.content.kind, contentId: target.content.id } : {}),
      ...(target.messageId ? { messageId: target.messageId } : {}),
    },
  })
}
