import { useState } from 'react'
import { History, Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import {
  MODERATION_SEVERITY_LABELS,
  formatError,
  useAddCaseNote,
  useDeleteCaseNote,
  useEditCaseNote,
  type CaseTimelineEntry,
  type ModerationSeverity,
} from '../../../features/admin-moderation'
import { timeAgo } from '../../../features/notifications'
import { cn } from '../../../lib/utils'

function actionLabel(action: string): string {
  const words = action.replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

function severityLabel(value: unknown): string | null {
  return typeof value === 'string' && value in MODERATION_SEVERITY_LABELS
    ? MODERATION_SEVERITY_LABELS[value as ModerationSeverity].toLowerCase()
    : null
}

/** What changed, when the action records it, e.g. "from high to urgent". */
function actionDetail(entry: CaseTimelineEntry): string | null {
  if (entry.action !== 'severity_changed' || entry.metadata == null || typeof entry.metadata !== 'object') return null
  const { from, to } = entry.metadata as Record<string, unknown>
  const toLabel = severityLabel(to)
  if (!toLabel) return null
  const fromLabel = severityLabel(from)
  return fromLabel ? `from ${fromLabel} to ${toLabel}` : `to ${toLabel}`
}

export function CaseTimeline({
  reportId,
  entries,
  isLoading,
  isError,
  onRetry,
  myUserId,
  isAdmin,
  canNote,
}: {
  reportId: string
  entries: CaseTimelineEntry[]
  isLoading: boolean
  isError: boolean
  onRetry: () => void
  myUserId: string | null
  isAdmin: boolean
  canNote: boolean
}) {
  const addNote = useAddCaseNote()
  const editNote = useEditCaseNote()
  const deleteNote = useDeleteCaseNote()
  const [draft, setDraft] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [composerOpen, setComposerOpen] = useState(false)

  // The note_added audit echo duplicates the note row itself, and claim/release
  // reasons repeat the action name, so both are folded away for readability.
  const visibleEntries = entries
    .filter((entry) => !(entry.kind === 'action' && entry.action === 'note_added'))
    .reverse()

  async function submitNote() {
    if (!draft.trim()) return
    setError(null)
    try {
      await addNote.mutateAsync({ p_report_id: reportId, p_note: draft.trim() })
      setDraft('')
      setComposerOpen(false)
    } catch (e) {
      setError(formatError(e))
    }
  }

  async function submitEdit(noteId: string) {
    if (!editDraft.trim()) return
    setError(null)
    try {
      await editNote.mutateAsync({ p_note_id: noteId, p_note: editDraft.trim() })
      setEditingId(null)
      setEditDraft('')
    } catch (e) {
      setError(formatError(e))
    }
  }

  async function removeNote(noteId: string) {
    setError(null)
    try {
      await deleteNote.mutateAsync({ p_note_id: noteId })
    } catch (e) {
      setError(formatError(e))
    }
  }

  return (
    <section className="rounded-lg border border-outline-variant/60 bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-on-surface">
          <History className="h-4 w-4 text-primary" strokeWidth={1.5} aria-hidden />
          Timeline and notes
          {!isLoading && !isError && visibleEntries.length === 0 ? (
            <span className="font-normal text-on-surface-variant">· No activity yet</span>
          ) : null}
        </h2>
        {canNote && !composerOpen ? (
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            className="inline-flex items-center gap-1 rounded-pill px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-surface-container"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            Add a note
          </button>
        ) : null}
      </div>
      {canNote && composerOpen && (
        <div className="mt-3 rounded-md bg-surface-container/40 p-3">
          <label className="block text-sm font-semibold text-on-surface" htmlFor="case-note-draft">
            Add an internal note
            <textarea
              id="case-note-draft"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Staff-only context, handoff, or rationale…"
              maxLength={2000}
              rows={3}
              data-e2e="case-note-draft"
              autoFocus
              className="mt-1.5 w-full rounded-lg border border-outline-variant/70 bg-surface-lowest px-3 py-2 text-sm font-normal text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:outline-none"
            />
          </label>
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setComposerOpen(false)
                setDraft('')
              }}
              className="rounded-pill px-4 py-2 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void submitNote()}
              disabled={addNote.isPending || !draft.trim()}
              data-e2e="case-note-save"
              className="rounded-pill bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-40"
            >
              {addNote.isPending ? 'Saving…' : 'Save note'}
            </button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="mt-3 rounded-md border border-error/30 bg-error/10 p-3 text-sm text-error">{error}</p>}

      {isLoading ? (
        <div className="grid place-items-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden />
        </div>
      ) : isError ? (
        <div className="mt-3 rounded-md border border-error/30 bg-error/10 p-4 text-center">
          <p className="text-sm font-semibold text-error">Couldn’t load the timeline.</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded-pill bg-primary px-4 py-1.5 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-container"
          >
            Try Again
          </button>
        </div>
      ) : visibleEntries.length === 0 ? null : (
        <ol className="mt-4">
          {visibleEntries.map((entry, index) => {
            const isNote = entry.kind === 'note'
            const canManageNote = isNote && (entry.actor_id === myUserId || isAdmin)
            const edited =
              isNote &&
              entry.metadata != null &&
              typeof entry.metadata === 'object' &&
              'edited_at' in (entry.metadata as Record<string, unknown>) &&
              (entry.metadata as Record<string, unknown>).edited_at != null
            const bodyRepeatsAction =
              !isNote && entry.body.trim().toLowerCase() === actionLabel(entry.action).toLowerCase()
            return (
              <li
                key={`${entry.kind}-${entry.entry_id}`}
                data-e2e={isNote ? 'case-note-row' : 'case-timeline-row'}
                className="relative pb-4 pl-6 last:pb-0"
              >
                <span
                  aria-hidden
                  className={cn('absolute left-0 top-1.5 h-2.5 w-2.5 rounded-pill', isNote ? 'bg-tertiary' : 'bg-outline')}
                />
                {index < visibleEntries.length - 1 ? (
                  <span aria-hidden className="absolute -bottom-0.5 left-1 top-5 w-0.5 rounded-pill bg-outline-variant" />
                ) : null}
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm text-on-surface-variant">
                    <span className="font-semibold text-on-surface">
                      {isNote ? 'Staff note' : actionLabel(entry.action)}
                      {!isNote && actionDetail(entry) ? ` ${actionDetail(entry)}` : ''}
                    </span>
                    {' by '}
                    {entry.actor_display_name ?? 'Unknown'}
                    <span className="text-xs"> · {timeAgo(entry.created_at)}</span>
                    {edited && <span className="text-xs"> · edited</span>}
                  </p>
                  {canManageNote && editingId !== entry.entry_id && (
                    <div className="-mt-1 flex shrink-0 items-center gap-1">
                      {confirmingDeleteId === entry.entry_id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setConfirmingDeleteId(null)}
                            className="rounded-pill px-2.5 py-1 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmingDeleteId(null)
                              void removeNote(entry.entry_id)
                            }}
                            disabled={deleteNote.isPending}
                            className="rounded-pill bg-error px-2.5 py-1 text-xs font-semibold text-on-error transition-colors hover:opacity-90 disabled:opacity-40"
                          >
                            Confirm delete
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            aria-label="Edit note"
                            title="Edit note"
                            onClick={() => {
                              setEditingId(entry.entry_id)
                              setEditDraft(entry.body)
                            }}
                            className="grid h-7 w-7 place-items-center rounded-pill text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete note"
                            title="Delete note"
                            onClick={() => setConfirmingDeleteId(entry.entry_id)}
                            className="grid h-7 w-7 place-items-center rounded-pill text-on-surface-variant transition-colors hover:bg-error/10 hover:text-error"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
                {isNote && editingId === entry.entry_id ? (
                  <div className="mt-2 space-y-2">
                    <textarea
                      aria-label="Edit note"
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      maxLength={2000}
                      rows={3}
                      className="w-full rounded-lg border border-outline-variant/70 bg-surface-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null)
                          setEditDraft('')
                        }}
                        className="rounded-pill px-3 py-1.5 text-xs font-semibold text-on-surface-variant hover:text-on-surface"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void submitEdit(entry.entry_id)}
                        disabled={editNote.isPending || !editDraft.trim()}
                        className="rounded-pill bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-40"
                      >
                        Save note
                      </button>
                    </div>
                  </div>
                ) : bodyRepeatsAction ? null : (
                  isNote ? (
                    <p className="mt-1.5 whitespace-pre-line rounded-md rounded-tl-none bg-surface-container/60 px-3 py-2 text-sm leading-6 text-on-surface">
                      {entry.body}
                    </p>
                  ) : (
                    <p className="mt-0.5 whitespace-pre-line text-sm text-on-surface-variant">Reason: {entry.body}</p>
                  )
                )}
              </li>
            )
          })}
        </ol>
      )}

    </section>
  )
}
