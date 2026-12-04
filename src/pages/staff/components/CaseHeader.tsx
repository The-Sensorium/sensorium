import type { ReactNode } from 'react'
import { ArrowLeft, CalendarClock, Users } from 'lucide-react'
import { targetSummary, type ModerationCaseV2Row } from '../../../features/admin-moderation'
import { timeAgo } from '../../../features/notifications'

export function CaseHeader({
  onBack,
  data,
  facts,
}: {
  onBack: () => void
  data: ModerationCaseV2Row
  facts?: ReactNode
}) {
  const target = targetSummary(data).display_name ?? 'an unknown member'

  return (
    <header className="space-y-4 pt-2">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-pill border border-outline-variant/60 text-on-surface-variant transition-colors hover:bg-surface-container"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold text-on-surface">
              <span className="capitalize">{data.reason.replace(/_/g, ' ')}</span> report about {target}
            </h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-on-surface-variant">
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                {data.cluster_name}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                Reported {timeAgo(data.created_at)}
              </span>
            </p>
          </div>
        </div>
        {facts}
      </div>

      {data.escalated_at && data.escalation_reason ? (
        <p className="text-sm text-on-surface-variant">
          Escalated {timeAgo(data.escalated_at)}: {data.escalation_reason}
        </p>
      ) : null}
      {data.resolution_note ? (
        <p className="rounded-md bg-surface-container/60 p-3 text-sm leading-6 text-on-surface-variant">
          Resolution note: {data.resolution_note}
        </p>
      ) : null}
    </header>
  )
}
