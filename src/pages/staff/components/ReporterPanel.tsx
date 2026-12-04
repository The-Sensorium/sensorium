import { Megaphone, RotateCcw, TrendingUp, Users } from 'lucide-react'
import type { ReporterSummary } from '../../../features/admin-moderation'
import { PersonCard, Signal } from './Signal'

export function ReporterPanel({ reporter, accountHref }: { reporter: ReporterSummary; accountHref?: string | null }) {
  const dismissedShare = reporter.total_reports > 0 ? reporter.dismissed_reports / reporter.total_reports : 0
  const clusters = reporter.cluster_names ?? []
  const busy = reporter.reports_30d > 1
  const dismissed = reporter.total_reports > 1 && reporter.dismissed_reports > 0

  return (
    <PersonCard
      icon={Megaphone}
      label="Reporter"
      name={reporter.display_name ?? 'Deleted account'}
      href={accountHref}
      clusters={clusters.length > 0 ? <Signal icon={Users}>In {clusters.join(', ')}</Signal> : null}
      notes={
        busy || dismissed ? (
          <>
            {busy && (
              <Signal tone={reporter.reports_30d >= 3 ? 'caution' : 'neutral'} icon={TrendingUp}>
                {reporter.reports_30d} reports this month
              </Signal>
            )}
            {dismissed && (
              <Signal tone={dismissedShare >= 0.5 ? 'caution' : 'neutral'} icon={RotateCcw} info="Earlier reports from this member that staff dismissed.">
                {reporter.dismissed_reports} of {reporter.total_reports} dismissed
              </Signal>
            )}
          </>
        ) : null
      }
    />
  )
}
