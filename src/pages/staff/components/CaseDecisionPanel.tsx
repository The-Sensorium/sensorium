import { useState } from 'react'
import { Link } from 'react-router'
import {
  ArrowRight,
  Ban,
  CircleCheck,
  CircleSlash,
  Clock,
  Gavel,
  Hand,
  Loader2,
  TriangleAlert,
  Undo2,
  UserRound,
  UserRoundCheck,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '../../../lib/utils'
import { Modal } from '../../../components/Modal'
import {
  REPORT_STATUS_LABELS,
  formatError,
  targetSummary,
  useAddCaseNote,
  useApplyRestriction,
  useClaimReport,
  useIssueWarning,
  useModerationQueueV2,
  useReleaseReport,
  useResolveReport,
  type ModerationCaseV2Row,
} from '../../../features/admin-moderation'
import { PolicySelector, type PolicyChoice } from './PolicySelector'

export type CaseOutcome = 'dismiss' | 'warn' | 'suspend' | 'ban'

const OUTCOMES: Record<CaseOutcome, { label: string; hint: string; icon: LucideIcon }> = {
  dismiss: { label: 'No action', hint: 'The report closes and the account is not touched.', icon: CircleSlash },
  warn: { label: 'Warning', hint: 'The member gets a formal warning. Their account stays active.', icon: TriangleAlert },
  suspend: { label: 'Suspension', hint: 'The account is restricted until the suspension ends.', icon: Clock },
  ban: { label: 'Ban', hint: 'The account is removed from the platform permanently.', icon: Ban },
}

const inputClass =
  'mt-1.5 w-full rounded-lg border border-outline-variant/70 bg-surface-lowest px-3 py-2.5 text-sm font-normal text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none'

function dayWord(days: number): string {
  return days === 1 ? 'day' : 'days'
}

function useNextCaseId(currentId: string): string | null {
  const next = useModerationQueueV2({ sla: 'open', assignee: 'unassigned', order: 'due' }, 2)
  return next.data?.pages.flat().find((row) => row.id !== currentId)?.id ?? null
}

function NextCaseLink({ currentId, queueHref }: { currentId: string; queueHref: string }) {
  const nextId = useNextCaseId(currentId)
  return (
    <div className="flex flex-wrap gap-2">
      {nextId ? (
        <Link
          to={`${queueHref}/${nextId}`}
          data-e2e="case-next"
          className="inline-flex items-center gap-1.5 rounded-pill bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container"
        >
          Next case
          <ArrowRight className="h-4 w-4" strokeWidth={1.5} aria-hidden />
        </Link>
      ) : null}
      <Link
        to={queueHref}
        className="rounded-pill border border-outline-variant/60 px-4 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container"
      >
        Back to queue
      </Link>
    </div>
  )
}

function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null
  return <p role="alert" className="mt-3 rounded-md border border-error/30 bg-error/10 p-3 text-sm text-error">{message}</p>
}

export function CaseDecisionPanel({
  data,
  claimedByMe,
  isModerator,
  isAdmin,
  queueHref,
}: {
  data: ModerationCaseV2Row
  claimedByMe: boolean
  isModerator: boolean
  isAdmin: boolean
  queueHref: string
}) {
  const target = targetSummary(data)
  const targetName = target.display_name ?? 'this member'
  const open = data.status === 'pending' || data.status === 'reviewing'
  const unclaimed = data.status === 'pending' && !data.assigned_to
  const targetUserId = data.target_user_id ?? ''
  const canEnforce = isModerator && targetUserId !== ''

  const claim = useClaimReport()
  const release = useReleaseReport()
  const resolve = useResolveReport()
  const warn = useIssueWarning()
  const restrict = useApplyRestriction()
  const addNote = useAddCaseNote()

  const [outcome, setOutcome] = useState<CaseOutcome | null>(null)
  const [reason, setReason] = useState('')
  const [internalNote, setInternalNote] = useState('')
  const [policy, setPolicy] = useState<PolicyChoice>({ categoryCode: data.reason, template: null })
  const [expiryDays, setExpiryDays] = useState(3)
  const [confirmQuickDismiss, setConfirmQuickDismiss] = useState(false)
  const [confirmRelease, setConfirmRelease] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<string | null>(null)

  const busy =
    claim.isPending || release.isPending || resolve.isPending || warn.isPending || restrict.isPending
  const maxExpiryDays = isAdmin ? 999 : 7
  const expiryValid = Number.isInteger(expiryDays) && expiryDays >= 1 && expiryDays <= maxExpiryDays
  const needsReason = outcome !== null && outcome !== 'dismiss'
  const outcomes: CaseOutcome[] = canEnforce
    ? isAdmin
      ? ['dismiss', 'warn', 'suspend', 'ban']
      : ['dismiss', 'warn', 'suspend']
    : ['dismiss']

  async function attempt(action: () => Promise<unknown>, message?: string): Promise<boolean> {
    setError(null)
    try {
      await action()
      if (message) setResult(message)
      return true
    } catch (e) {
      setError(formatError(e))
      return false
    }
  }

  async function saveNote() {
    const note = internalNote.trim()
    if (!note) return
    try {
      await addNote.mutateAsync({ p_report_id: data.id, p_note: note })
      setInternalNote('')
    } catch (e) {
      setError(formatError(e))
    }
  }

  function choose(next: CaseOutcome) {
    setError(null)
    setOutcome(next)
  }

  function closeDialog() {
    if (busy) return
    setOutcome(null)
    setError(null)
  }

  function dismiss(): Promise<boolean> {
    return attempt(
      () =>
        resolve.mutateAsync({
          p_report_id: data.id,
          p_status: 'dismissed',
          p_note: internalNote.trim() || 'no action taken',
        }),
      'Report dismissed. No action was taken on the account.',
    )
  }

  async function submit() {
    if (!outcome) return
    let ok = false
    if (outcome === 'dismiss') {
      ok = await dismiss()
    } else {
      const userReason = reason.trim()
      const policyCode = policy.categoryCode ?? undefined
      if (outcome === 'warn') {
        ok = await attempt(
          () => warn.mutateAsync({ p_user_id: targetUserId, p_reason: userReason, p_report_id: data.id, p_policy_code: policyCode }),
          `Warning sent to ${targetName}. The case is closed.`,
        )
      } else {
        const suspend = outcome === 'suspend'
        ok = await attempt(
          () =>
            restrict.mutateAsync({
              p_user_id: targetUserId,
              p_status: suspend ? 'suspended' : 'banned',
              p_reason: userReason,
              ...(suspend ? { p_expires_at: new Date(Date.now() + expiryDays * 86_400_000).toISOString() } : {}),
              p_report_id: data.id,
              p_policy_code: policyCode,
            }),
          suspend
            ? `${targetName} is suspended for ${expiryDays} ${dayWord(expiryDays)}. The case is closed.`
            : `${targetName} is permanently banned. The case is closed.`,
        )
      }
      if (ok) await saveNote()
    }
    if (ok) setOutcome(null)
  }

  const dialogTitle =
    outcome === 'dismiss'
      ? 'Close without action'
      : outcome === 'warn'
        ? `Warn ${targetName}`
        : outcome === 'suspend'
          ? `Suspend ${targetName}`
          : `Ban ${targetName}`
  const submitLabel =
    outcome === 'dismiss'
      ? 'Dismiss report'
      : outcome === 'warn'
        ? 'Send warning'
        : outcome === 'suspend'
          ? `Suspend for ${expiryDays} ${dayWord(expiryDays)}`
          : 'Ban permanently'
  const submitDisabled = busy || (needsReason && !reason.trim()) || (outcome === 'suspend' && !expiryValid)

  return (
    <section
      aria-labelledby="case-decision-title"
      data-e2e="case-decision"
      className="rounded-lg border-2 border-primary/50 bg-primary-container/5 p-4"
    >
      <h2 id="case-decision-title" className="flex items-center gap-2 text-sm font-semibold text-on-surface">
        <Gavel className="h-4 w-4 text-primary" strokeWidth={1.5} aria-hidden />
        Decision
      </h2>

      {outcome === null && !confirmRelease && <ErrorNote message={error} />}

      {!open ? (
        <div className="mt-3 space-y-3">
          <p role="status" className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary-container/10 p-3 text-sm text-on-surface">
            <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" strokeWidth={1.75} aria-hidden />
            {result ?? `This case is closed: ${REPORT_STATUS_LABELS[data.status].toLowerCase()}.`}
          </p>
          <NextCaseLink currentId={data.id} queueHref={queueHref} />
        </div>
      ) : data.assigned_to && !claimedByMe ? (
        <p className="mt-3 flex items-start gap-2 text-sm text-on-surface-variant">
          <UserRound className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
          <span>
          {data.assigned_to_display_name ?? 'Another moderator'} is reviewing this case. Decisions open up once it is
          released or reassigned to you.
          </span>
        </p>
      ) : unclaimed ? (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-on-surface-variant">Claim the case to review it and take action.</p>
          <button
            type="button"
            onClick={() => void attempt(() => claim.mutateAsync({ p_report_id: data.id }))}
            disabled={busy}
            className="inline-flex w-full items-center justify-center gap-2 rounded-pill bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-50"
          >
            {claim.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Hand className="h-4 w-4" strokeWidth={1.75} aria-hidden />}
            {claim.isPending ? 'Claiming…' : 'Claim case'}
          </button>
          {confirmQuickDismiss ? (
            <div className="rounded-md bg-surface-container/60 p-3">
              <p className="text-sm font-semibold text-on-surface">Dismiss without review?</p>
              <p className="mt-1 text-xs leading-5 text-on-surface-variant">The report closes with no account action.</p>
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmQuickDismiss(false)}
                  className="rounded-pill px-3 py-1.5 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void dismiss()}
                  disabled={busy}
                  className="rounded-pill bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-40"
                >
                  Confirm dismiss
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmQuickDismiss(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-pill px-4 py-2 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
            >
              <CircleSlash className="h-4 w-4" strokeWidth={1.75} aria-hidden />
              Dismiss without claiming
            </button>
          )}
        </div>
      ) : (
        <div className="mt-3 space-y-3">
          <p className="flex items-center gap-2 rounded-md bg-surface-container/60 px-3 py-2 text-sm text-on-surface">
            <UserRoundCheck className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden />
            You are reviewing this case.
          </p>
          <p className="text-sm font-semibold text-on-surface">Choose an outcome for {targetName}</p>
          <div className="grid grid-cols-2 gap-2">
            {outcomes.map((key) => {
              const Icon = OUTCOMES[key].icon
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => choose(key)}
                  aria-haspopup="dialog"
                  className={cn(
                    'flex flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-sm font-semibold transition-colors',
                    key === 'ban'
                      ? 'border-error/40 bg-error/10 text-error hover:bg-error/15'
                      : 'border-outline-variant/60 bg-surface text-on-surface hover:border-primary/40 hover:bg-surface-container',
                  )}
                >
                  <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden />
                  {OUTCOMES[key].label}
                </button>
              )
            })}
          </div>
          <p className="text-center text-xs text-on-surface-variant">Every decision is recorded in the audit log.</p>
          <div className="border-t border-outline-variant/40 pt-3">
            <button
              type="button"
              onClick={() => setConfirmRelease(true)}
              disabled={busy}
              aria-haspopup="dialog"
              className="inline-flex w-full items-center justify-center gap-2 rounded-pill border border-outline-variant px-4 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-50"
            >
              <Undo2 className="h-4 w-4" strokeWidth={1.75} aria-hidden />
              Release case
            </button>
          </div>
        </div>
      )}

      <Modal open={confirmRelease && open && claimedByMe} onClose={() => setConfirmRelease(false)} title="Release this case?">
        <div className="mt-2 space-y-4">
          <p className="text-sm text-on-surface-variant">
            The case goes back to the queue unclaimed so another moderator can pick it up. Notes on the timeline stay.
          </p>
          <ErrorNote message={error} />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmRelease(false)}
              className="rounded-pill px-4 py-2 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
            >
              Keep reviewing
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void attempt(() => release.mutateAsync({ p_report_id: data.id })).then((ok) => {
                  if (ok) setConfirmRelease(false)
                })
              }
              className="inline-flex items-center gap-2 rounded-pill bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-50"
            >
              {release.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              Release case
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={outcome !== null && open && claimedByMe} onClose={closeDialog} title={dialogTitle}>
        {outcome !== null && (
          <div className="mt-2 space-y-4" data-e2e="case-decision-dialog">
            <p className="text-sm text-on-surface-variant">{OUTCOMES[outcome].hint}</p>
            {data.details ? (
              <p className="rounded-md bg-surface-container/60 p-3 text-sm text-on-surface" title={data.details}>
                <span className="line-clamp-2">{data.details}</span>
              </p>
            ) : null}

            {needsReason && (
              <>
                <PolicySelector choice={policy} onChange={setPolicy} onUseNotice={(notice) => setReason(notice)} />
                <label className="block text-sm font-semibold text-on-surface" htmlFor="moderation-reason">
                  Message to the member
                  <textarea
                    id="moderation-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="What the member will be told"
                    maxLength={500}
                    rows={3}
                    className={inputClass}
                  />
                </label>
              </>
            )}

            {outcome === 'suspend' && (
              <label className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                Length
                <input
                  type="number"
                  min={1}
                  max={maxExpiryDays}
                  value={expiryDays}
                  onChange={(e) => setExpiryDays(Number(e.target.value) || 0)}
                  aria-label="Suspension duration in days"
                  className="w-20 rounded-lg border border-outline-variant/70 bg-surface-lowest px-2 py-1.5 text-center text-sm font-normal text-on-surface focus:border-primary focus:outline-none"
                />
                <span className="font-normal text-on-surface-variant">{isAdmin ? 'days' : 'days (max 7)'}</span>
              </label>
            )}

            <label className="block text-sm font-semibold text-on-surface" htmlFor="moderation-internal-note">
              Internal note <span className="font-normal text-on-surface-variant">(staff only, optional)</span>
              <input
                id="moderation-internal-note"
                value={internalNote}
                onChange={(e) => setInternalNote(e.target.value)}
                placeholder="Rationale for the audit trail…"
                maxLength={2000}
                className={inputClass}
              />
            </label>

            {outcome === 'ban' && (
              <p className="rounded-md border border-error/30 bg-error/5 p-3 text-xs leading-5 text-on-surface-variant">
                A permanent ban revokes all roles, removes the account from active clusters, starts replacements, and
                cannot be reverted from this screen.
              </p>
            )}

            <ErrorNote message={error} />

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={closeDialog}
                disabled={busy}
                className="rounded-pill px-4 py-2 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={submitDisabled}
                title={needsReason && !reason.trim() ? 'Write the message to the member first' : undefined}
                data-e2e="case-submit"
                className={cn(
                  'inline-flex items-center gap-2 rounded-pill px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-40',
                  outcome === 'ban'
                    ? 'bg-error text-on-error hover:opacity-90'
                    : 'bg-primary text-on-primary hover:bg-primary-container',
                )}
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                {submitLabel}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  )
}
