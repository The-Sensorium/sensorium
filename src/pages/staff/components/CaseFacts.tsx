import { useState, type ReactNode } from 'react'
import {
  ChevronDown,
  CircleCheck,
  Clock,
  Gauge,
  Loader2,
  Siren,
  UserRound,
  UserRoundCheck,
  UserRoundX,
  type LucideIcon,
} from 'lucide-react'
import { Modal } from '../../../components/Modal'
import { timeAgo, timeUntil } from '../../../features/notifications'
import { cn } from '../../../lib/utils'
import {
  MODERATION_SEVERITY_LABELS,
  REPORT_STATUS_LABELS,
  formatError,
  isBreached,
  useAssignCase,
  useEscalateCase,
  useSetCaseSeverity,
  useStaffReviewers,
  type ModerationCaseV2Row,
  type ModerationSeverity,
} from '../../../features/admin-moderation'
import { TONE_TEXT, type SignalTone } from './signal-tone'

const SEVERITIES: ModerationSeverity[] = ['urgent', 'high', 'medium', 'low']

type TriageAction = 'severity' | 'escalate' | 'reassign'

const TITLES: Record<TriageAction, string> = {
  severity: 'Change severity',
  escalate: 'Escalate case',
  reassign: 'Reassign case',
}

const inputClass =
  'mt-1.5 w-full rounded-lg border border-outline-variant/70 bg-surface-lowest px-3 py-2.5 text-sm font-normal text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none'

function severityTone(severity: ModerationSeverity): SignalTone {
  if (severity === 'urgent') return 'alert'
  if (severity === 'high') return 'caution'
  return 'neutral'
}

function Fact({
  label,
  icon: Icon,
  tone = 'neutral',
  title,
  onEdit,
  children,
}: {
  label: string
  icon: LucideIcon
  tone?: SignalTone
  title?: string
  onEdit?: () => void
  children: ReactNode
}) {
  const value = (
    <span className={cn('mt-0.5 flex items-center gap-1.5 text-sm font-semibold', tone === 'neutral' ? 'text-on-surface' : TONE_TEXT[tone])}>
      <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
      {children}
      {onEdit ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-on-surface-variant" strokeWidth={2} aria-hidden /> : null}
    </span>
  )
  return (
    <div title={title} className="min-w-0">
      <dt className="sr-only">{label}</dt>
      <dd>
        {onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            aria-haspopup="dialog"
            className="block h-full w-full px-4 py-2.5 text-left transition-colors hover:bg-surface-container"
          >
            <span className="block text-xs text-on-surface-variant">{label}</span>
            {value}
          </button>
        ) : (
          <div className="px-4 py-2.5">
            <span className="block text-xs text-on-surface-variant" aria-hidden>
              {label}
            </span>
            {value}
          </div>
        )}
      </dd>
    </div>
  )
}

function reviewerFact(data: ModerationCaseV2Row, claimedByMe: boolean): { icon: LucideIcon; text: string } {
  if (claimedByMe) return { icon: UserRoundCheck, text: 'You' }
  if (data.assigned_to) return { icon: UserRound, text: data.assigned_to_display_name ?? 'Another moderator' }
  return { icon: UserRoundX, text: 'Unclaimed' }
}

/** The case's key facts. Staff who can triage change severity, escalation and reviewer from here. */
export function CaseFacts({
  data,
  claimedByMe,
  open,
  isAdmin,
}: {
  data: ModerationCaseV2Row
  claimedByMe: boolean
  open: boolean
  isAdmin: boolean
}) {
  const setSeverity = useSetCaseSeverity()
  const escalate = useEscalateCase()
  const assign = useAssignCase()

  const [action, setAction] = useState<TriageAction | null>(null)
  const [severity, setSeverityChoice] = useState<ModerationSeverity>(data.severity)
  const [reason, setReason] = useState('')
  const [assignee, setAssignee] = useState<{ id: string; name: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const reviewers = useStaffReviewers(isAdmin && action === 'reassign')
  const canTriage = open && (claimedByMe || isAdmin)
  const busy = setSeverity.isPending || escalate.isPending || assign.isPending

  function start(next: TriageAction) {
    setAction(next)
    setSeverityChoice(data.severity)
    setReason('')
    setAssignee(null)
    setError(null)
    setSuccess(null)
  }

  async function submit() {
    if (!action) return
    const trimmed = reason.trim()
    setError(null)
    try {
      if (action === 'severity') {
        await setSeverity.mutateAsync({ p_report_id: data.id, p_severity: severity, p_reason: trimmed })
        setSuccess(`Severity set to ${MODERATION_SEVERITY_LABELS[severity].toLowerCase()}.`)
      } else if (action === 'escalate') {
        await escalate.mutateAsync({ p_report_id: data.id, p_reason: trimmed })
        setSuccess('Case escalated.')
      } else if (assignee) {
        await assign.mutateAsync({ p_report_id: data.id, p_assignee: assignee.id, p_reason: trimmed })
        setSuccess(`Case reassigned to ${assignee.name}.`)
      }
      setAction(null)
    } catch (e) {
      setError(formatError(e))
    }
  }

  const currentSeverity = (data.severity as ModerationSeverity) ?? 'medium'
  const breached = isBreached(data.due_at, data.status)
  const due = open && data.due_at ? timeUntil(data.due_at) : null
  const holder = reviewerFact(data, claimedByMe)
  const submitDisabled =
    busy ||
    !reason.trim() ||
    (action === 'severity' && severity === data.severity) ||
    (action === 'reassign' && !assignee)
  const submitLabel = action === 'severity' ? 'Apply severity' : action === 'escalate' ? 'Escalate case' : 'Reassign case'

  return (
    <div data-e2e="case-management" className="flex flex-col items-end gap-2">
      <dl className="flex flex-wrap divide-x divide-outline-variant/40 overflow-hidden rounded-lg border border-outline-variant/60 bg-surface">
        {due ? (
          <Fact label="Deadline" icon={Clock} tone={breached ? 'alert' : 'neutral'}>
            {due === 'due now' || due === 'overdue' ? due.charAt(0).toUpperCase() + due.slice(1) : `Due ${due}`}
          </Fact>
        ) : null}
        <Fact
          label="Severity"
          icon={Gauge}
          tone={severityTone(currentSeverity)}
          title="Severity sets the deadline: urgent 4 hours, high 24 hours, medium 72 hours, low 7 days."
          onEdit={canTriage ? () => start('severity') : undefined}
        >
          {MODERATION_SEVERITY_LABELS[currentSeverity]}
        </Fact>
        {open ? (
          <Fact label="Reviewer" icon={holder.icon} onEdit={canTriage && isAdmin ? () => start('reassign') : undefined}>
            {holder.text}
          </Fact>
        ) : (
          <Fact label="Status" icon={CircleCheck}>
            {REPORT_STATUS_LABELS[data.status]}
          </Fact>
        )}
        {data.escalated_at ? (
          <Fact label="Escalated" icon={Siren} tone="caution">
            {timeAgo(data.escalated_at)}
          </Fact>
        ) : canTriage ? (
          <Fact label="Escalation" icon={Siren} onEdit={() => start('escalate')}>
            None
          </Fact>
        ) : null}
      </dl>
      {success && (
        <p role="status" className="flex items-center gap-1.5 text-sm text-on-surface-variant">
          <CircleCheck className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden />
          {success}
        </p>
      )}

      <Modal open={action !== null} onClose={() => setAction(null)} title={action ? TITLES[action] : ''}>
        {action !== null && (
          <div className="mt-2 space-y-4">
            {action === 'severity' && (
              <div>
                <p className="text-sm text-on-surface-variant">Severity sets the deadline: urgent 4 hours, high 24 hours, medium 72 hours, low 7 days.</p>
                <div role="radiogroup" aria-label="Case severity" className="mt-3 grid grid-cols-4 gap-2">
                  {SEVERITIES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      role="radio"
                      aria-checked={severity === s}
                      onClick={() => setSeverityChoice(s)}
                      className={cn(
                        'rounded-pill border px-3 py-2 text-sm font-semibold transition-colors',
                        severity === s
                          ? 'border-primary bg-primary text-on-primary'
                          : 'border-outline-variant/60 text-on-surface hover:bg-surface-container',
                      )}
                    >
                      {MODERATION_SEVERITY_LABELS[s]}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {action === 'escalate' && (
              <p className="text-sm text-on-surface-variant">
                Flags the case for senior review and raises low or medium severity to high.
              </p>
            )}
            {action === 'reassign' && (
              <div>
                <label className="block text-sm font-semibold text-on-surface" htmlFor="case-new-reviewer">
                  New reviewer
                  <select
                    id="case-new-reviewer"
                    value={assignee?.id ?? ''}
                    disabled={reviewers.isLoading}
                    onChange={(e) => {
                      const person = reviewers.data?.find((r) => r.user_id === e.target.value)
                      setAssignee(person ? { id: person.user_id, name: person.display_name ?? person.email ?? 'Staff member' } : null)
                    }}
                    className={inputClass}
                  >
                    <option value="">{reviewers.isLoading ? 'Loading staff' : 'Choose a staff member'}</option>
                    {(reviewers.data ?? []).map((person) => (
                      <option key={person.user_id} value={person.user_id} disabled={person.user_id === data.assigned_to}>
                        {person.display_name ?? person.email ?? 'Staff member'} ({person.roles.join(', ')})
                        {person.user_id === data.assigned_to ? ', current reviewer' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            <label className="block text-sm font-semibold text-on-surface" htmlFor="case-triage-reason">
              Reason
              <textarea
                id="case-triage-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="Recorded in the audit log"
                className={inputClass}
              />
            </label>
            {error && <p role="alert" className="rounded-md border border-error/30 bg-error/10 p-3 text-sm text-error">{error}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAction(null)}
                className="rounded-pill px-4 py-2 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={submitDisabled}
                className="inline-flex items-center gap-2 rounded-pill bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-40"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {submitLabel}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
