import { useState } from 'react'
import { useLocation, useParams } from 'react-router'
import { Loader2 } from 'lucide-react'
import { useDocumentTitle } from '../../lib/use-document-title'
import { useBackOr } from '../../lib/use-back-or'
import {
  formatError,
  reporterSummary,
  targetSummary,
  useCaseTimeline,
  useHideMessage,
  useModeratedMessage,
  useModerationCaseV2,
  useRestoreMessage,
} from '../../features/admin-moderation'
import { useMyAccess, type Capability } from '../../features/access'
import { useStaffBase } from '../../features/admin-accounts'
import { CaseHeader } from './components/CaseHeader'
import { EvidencePanel } from './components/EvidencePanel'
import { ReporterPanel } from './components/ReporterPanel'
import { TargetPanel } from './components/TargetPanel'
import { CaseTimeline } from './components/CaseTimeline'
import { CaseDecisionPanel } from './components/CaseDecisionPanel'
import { CaseFacts } from './components/CaseFacts'
import { PeopleCard } from './components/Signal'

function has(access: ReturnType<typeof useMyAccess>['data'], cap: Capability) {
  return access?.capabilities.includes(cap) ?? false
}

export function ModerationCasePage() {
  useDocumentTitle('Report case')
  const { reportId } = useParams<{ reportId: string }>()
  const { pathname } = useLocation()
  const base = useStaffBase()
  const goBack = useBackOr(pathname.replace(/\/[^/]+$/, ''))
  const report = useModerationCaseV2(reportId)
  const messageQuery = useModeratedMessage(reportId)
  const timeline = useCaseTimeline(reportId)
  const access = useMyAccess()
  const data = report.data
  const msg = messageQuery.data

  const hideMessage = useHideMessage()
  const restoreMessage = useRestoreMessage()

  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  if (report.isLoading) {
    return (
      <div className="grid place-items-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden />
      </div>
    )
  }

  if (report.isError || !data) {
    return (
      <div className="rounded-lg border border-error/30 bg-error/10 p-10 text-center">
        <p className="text-sm font-semibold text-error">Could not load this report.</p>
        <button
          type="button"
          onClick={() => void report.refetch()}
          className="mt-4 rounded-pill bg-primary px-6 py-2.5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container"
        >
          Try Again
        </button>
      </div>
    )
  }

  const reporter = reporterSummary(data)
  const target = targetSummary(data)
  const reporterHref = reporter.id ? `${base}/accounts/${reporter.id}` : null
  const targetHref = target.id ? `${base}/accounts/${target.id}` : null

  const claimedByMe = data.assigned_to === access.data?.user_id
  const isModerator = has(access.data, 'can_moderate')
  const isAdmin = has(access.data, 'can_apply_permanent_restriction')
  const open = data.status === 'pending' || data.status === 'reviewing'
  const contentBusy = hideMessage.isPending || restoreMessage.isPending
  const lockedHint = open && !claimedByMe ? 'Claim the case to hide this content.' : null

  async function run<A extends object>(mut: { mutateAsync: (args: A) => Promise<unknown> }, args: A, message: string) {
    setError(null)
    setSuccess(null)
    try {
      await mut.mutateAsync(args)
      setSuccess(message)
    } catch (e) {
      setError(formatError(e))
    }
  }

  return (
    <div className="space-y-6">
      <CaseHeader
        onBack={goBack}
        data={data}
        facts={<CaseFacts key={data.id} data={data} claimedByMe={claimedByMe} open={open} isAdmin={isAdmin} />}
      />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4">
          {error && <p role="alert" className="rounded-md border border-error/30 bg-error/10 p-3 text-sm text-error">{error}</p>}
          {success && <p role="status" className="rounded-md border border-primary/30 bg-primary-container/10 p-3 text-sm text-on-surface">{success}</p>}

          <EvidencePanel
            data={data}
            msg={msg ?? null}
            canAct={claimedByMe && open}
            canRestore={isModerator}
            busy={contentBusy}
            hidePending={hideMessage.isPending}
            restorePending={restoreMessage.isPending}
            lockedHint={lockedHint}
            onHide={() =>
              msg &&
              void run(
                hideMessage,
                { p_message_id: msg.message_id, p_reason: 'reported content', p_report_id: data.id },
                'Message hidden from the cluster.',
              )
            }
            onRestore={() =>
              msg &&
              void run(
                restoreMessage,
                { p_message_id: msg.message_id, p_reason: 'false positive review', p_report_id: data.id },
                'Message restored to the cluster.',
              )
            }
          />
          <PeopleCard>
            <ReporterPanel reporter={reporter} accountHref={reporterHref} />
            <TargetPanel target={target} accountHref={targetHref} />
          </PeopleCard>

          <CaseTimeline
            reportId={data.id}
            entries={timeline.data ?? []}
            isLoading={timeline.isLoading}
            isError={timeline.isError}
            onRetry={() => void timeline.refetch()}
            myUserId={access.data?.user_id ?? null}
            isAdmin={isAdmin}
            canNote={open && (claimedByMe || isAdmin)}
          />
        </div>

        <aside className="min-w-0 lg:sticky lg:top-20">
          <CaseDecisionPanel
            key={data.id}
            data={data}
            claimedByMe={claimedByMe}
            isModerator={isModerator}
            isAdmin={isAdmin}
            queueHref={`${base}/reports`}
          />
        </aside>
      </div>
    </div>
  )
}
