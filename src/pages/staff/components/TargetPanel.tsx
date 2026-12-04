import { Flag, Gavel, ShieldUser, UserRound, Users } from 'lucide-react'
import type { TargetSummary } from '../../../features/admin-moderation'
import { timeUntil } from '../../../features/notifications'
import { PersonCard, Signal } from './Signal'

export function TargetPanel({ target, accountHref }: { target: TargetSummary; accountHref?: string | null }) {
  const restricted = target.account_status !== 'active'
  const notable = restricted || target.roles.length > 0 || target.prior_reports > 0 || target.prior_actions > 0

  return (
    <PersonCard
      icon={UserRound}
      label="Reported member"
      name={target.display_name ?? 'Deleted account'}
      href={accountHref}
      clusters={target.cluster_names.length > 0 ? <Signal icon={Users}>In {target.cluster_names.join(', ')}</Signal> : null}
      notes={
        notable ? (
          <>
            {restricted && (
              <Signal tone="alert" icon={Gavel} role="alert">
                <span className="capitalize">{target.account_status}</span>
                {target.restriction_reason ? `: ${target.restriction_reason}` : ''}
                {target.restriction_expires_at ? ` (ends ${timeUntil(target.restriction_expires_at)})` : ''}
              </Signal>
            )}
            {target.roles.map((role) => (
              <Signal key={role} tone="caution" icon={ShieldUser} info="Only an admin can take action on staff accounts.">
                <span className="capitalize">{role}</span> account
              </Signal>
            ))}
            {target.prior_reports > 0 && (
              <Signal tone="caution" icon={Flag}>
                {target.prior_reports} prior {target.prior_reports === 1 ? 'report' : 'reports'}
              </Signal>
            )}
            {target.prior_actions > 0 && (
              <Signal tone="alert" icon={Gavel}>
                {target.prior_actions} past {target.prior_actions === 1 ? 'action' : 'actions'}
              </Signal>
            )}
          </>
        ) : null
      }
    />
  )
}
