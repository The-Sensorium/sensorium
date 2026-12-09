import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { CaseTimeline } from './CaseTimeline'
import type { CaseTimelineEntry } from '../../../features/admin-moderation'

const hooks = vi.hoisted(() => ({
  addNote: { mutateAsync: vi.fn(), isPending: false },
  editNote: { mutateAsync: vi.fn(), isPending: false },
  deleteNote: { mutateAsync: vi.fn(), isPending: false },
}))

vi.mock('../../../features/admin-moderation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../features/admin-moderation')>()
  return {
    ...actual,
    useAddCaseNote: () => hooks.addNote,
    useEditCaseNote: () => hooks.editNote,
    useDeleteCaseNote: () => hooks.deleteNote,
  }
})
vi.mock('../../../features/notifications', () => ({
  timeAgo: () => 'just now',
}))

const actionEntry: CaseTimelineEntry = {
  entry_id: 'a-1',
  kind: 'action',
  created_at: '2026-08-01T00:00:00Z',
  actor_id: 'mod-1',
  actor_display_name: 'Mara',
  action: 'report_claimed',
  body: 'Report claimed',
  metadata: {},
} as unknown as CaseTimelineEntry

const noteEntry: CaseTimelineEntry = {
  entry_id: 'n-1',
  kind: 'note',
  created_at: '2026-08-01T01:00:00Z',
  actor_id: 'me',
  actor_display_name: 'Me',
  action: 'note',
  body: 'Handoff: waiting on cluster context.',
  metadata: {},
} as unknown as CaseTimelineEntry

function renderTimeline(
  entries: CaseTimelineEntry[] = [actionEntry, noteEntry],
  options: { canNote?: boolean; isLoading?: boolean; isError?: boolean; myUserId?: string | null; isAdmin?: boolean; onRetry?: () => void } = {},
) {
  return render(
    <CaseTimeline
      reportId="r-1"
      entries={entries}
      isLoading={options.isLoading ?? false}
      isError={options.isError ?? false}
      onRetry={options.onRetry ?? vi.fn()}
      myUserId={options.myUserId === undefined ? 'me' : options.myUserId}
      isAdmin={options.isAdmin ?? false}
      canNote={options.canNote ?? true}
    />,
  )
}

beforeEach(() => {
  hooks.addNote.mutateAsync.mockReset()
  hooks.addNote.mutateAsync.mockResolvedValue(undefined)
  hooks.addNote.isPending = false
  hooks.editNote.mutateAsync.mockReset()
  hooks.editNote.mutateAsync.mockResolvedValue(undefined)
  hooks.editNote.isPending = false
  hooks.deleteNote.mutateAsync.mockReset()
  hooks.deleteNote.mutateAsync.mockResolvedValue(undefined)
  hooks.deleteNote.isPending = false
})

describe('CaseTimeline states', () => {
  it('renders actions and notes newest first', () => {
    renderTimeline()
    const rows = screen.getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Handoff: waiting on cluster context.')
    expect(rows[rows.length - 1]).toHaveTextContent('Report claimed')
    expect(screen.getByText(/by Mara/)).toBeInTheDocument()
  })

  it('shows the loading spinner instead of an empty state', () => {
    const { container } = renderTimeline([], { isLoading: true })
    expect(container.querySelector('svg.animate-spin')).toBeInTheDocument()
    expect(screen.queryByText(/No activity yet/)).not.toBeInTheDocument()
  })

  it('shows the error state and retries', () => {
    const onRetry = vi.fn()
    renderTimeline([], { isError: true, onRetry })
    expect(screen.getByText(/Couldn’t load the timeline/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('says there is no activity yet for an empty successful list', () => {
    renderTimeline([])
    expect(screen.getByText(/No activity yet/)).toBeInTheDocument()
  })

  it('describes severity changes with their before and after labels', () => {
    renderTimeline([
      {
        ...actionEntry,
        entry_id: 'a-2',
        action: 'severity_changed',
        body: 'repeat harassment',
        metadata: { from: 'high', to: 'urgent' },
      } as unknown as CaseTimelineEntry,
    ])
    expect(screen.getByText('Severity changed from high to urgent')).toBeInTheDocument()
    expect(screen.getByText('Reason: repeat harassment')).toBeInTheDocument()
  })

  it('shows a severity target without a source label', () => {
    renderTimeline([
      {
        ...actionEntry,
        entry_id: 'a-3',
        action: 'severity_changed',
        body: 'triage',
        metadata: { to: 'low' },
      } as unknown as CaseTimelineEntry,
    ])
    expect(screen.getByText('Severity changed to low')).toBeInTheDocument()
  })

  it('folds away bodies that repeat the action name', () => {
    renderTimeline([actionEntry])
    expect(screen.getByText('Report claimed', { selector: 'span' })).toBeInTheDocument()
    expect(screen.queryByText('Report claimed', { selector: 'p' })).not.toBeInTheDocument()
  })

  it('hides the note_added audit echo next to the note itself', () => {
    const echo = {
      ...actionEntry,
      entry_id: 'a-2',
      created_at: '2026-08-01T02:00:00Z',
      actor_id: 'me',
      actor_display_name: 'Me',
      action: 'note_added',
      body: 'Case note added',
    } as unknown as CaseTimelineEntry
    renderTimeline([actionEntry, noteEntry, echo])
    expect(screen.queryByText('Case note added')).not.toBeInTheDocument()
    expect(screen.getByText('Handoff: waiting on cluster context.')).toBeInTheDocument()
  })

  it('marks edited notes', () => {
    renderTimeline([{ ...noteEntry, metadata: { edited_at: '2026-08-02T00:00:00Z' } } as unknown as CaseTimelineEntry])
    expect(screen.getByText(/· edited/)).toBeInTheDocument()
  })
})

describe('CaseTimeline notes', () => {
  it('hides the composer when notes are not allowed', () => {
    renderTimeline([], { canNote: false })
    expect(screen.queryByRole('button', { name: 'Add a note' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Add an internal note')).not.toBeInTheDocument()
  })

  it('keeps Save disabled until the draft has content', () => {
    renderTimeline()
    fireEvent.click(screen.getByRole('button', { name: 'Add a note' }))
    const save = screen.getByRole('button', { name: 'Save note' })
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Add an internal note'), { target: { value: '   ' } })
    expect(save).toBeDisabled()
    fireEvent.change(screen.getByLabelText('Add an internal note'), { target: { value: ' Useful context ' } })
    expect(save).toBeEnabled()
  })

  it('submits a trimmed note and closes the composer', async () => {
    renderTimeline()
    fireEvent.click(screen.getByRole('button', { name: 'Add a note' }))
    fireEvent.change(screen.getByLabelText('Add an internal note'), { target: { value: '  New context  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    await waitFor(() =>
      expect(hooks.addNote.mutateAsync).toHaveBeenCalledWith({ p_report_id: 'r-1', p_note: 'New context' }),
    )
    await waitFor(() => expect(screen.queryByLabelText('Add an internal note')).not.toBeInTheDocument())
  })

  it('shows terminology from the server when saving a note fails', async () => {
    hooks.addNote.mutateAsync.mockRejectedValue(new Error('note_too_long'))
    renderTimeline()
    fireEvent.click(screen.getByRole('button', { name: 'Add a note' }))
    fireEvent.change(screen.getByLabelText('Add an internal note'), { target: { value: 'Too long' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Notes are limited to 2,000 characters.')
  })

  it('closes and clears the composer on cancel', () => {
    renderTimeline()
    fireEvent.click(screen.getByRole('button', { name: 'Add a note' }))
    fireEvent.change(screen.getByLabelText('Add an internal note'), { target: { value: 'Draft' } })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(screen.queryByLabelText('Add an internal note')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add a note' }))
    expect(screen.getByLabelText('Add an internal note')).toHaveValue('')
  })

  it('offers edit and delete only on your own notes', () => {
    renderTimeline([noteEntry])
    expect(screen.getByRole('button', { name: 'Edit note' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete note' })).toBeInTheDocument()
  })

  it('lets an admin manage another moderator note', () => {
    renderTimeline([{ ...noteEntry, actor_id: 'someone-else' }], { isAdmin: true })
    expect(screen.getByRole('button', { name: 'Edit note' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete note' })).toBeInTheDocument()
  })

  it('hides note controls from a moderator who does not own the note', () => {
    renderTimeline([{ ...noteEntry, actor_id: 'someone-else' }], { myUserId: 'me' })
    expect(screen.queryByRole('button', { name: 'Edit note' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete note' })).not.toBeInTheDocument()
  })

  it('edits a note and closes the editor', async () => {
    renderTimeline([noteEntry])
    fireEvent.click(screen.getByRole('button', { name: 'Edit note' }))
    fireEvent.change(screen.getByLabelText('Edit note'), { target: { value: 'Updated context' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    await waitFor(() =>
      expect(hooks.editNote.mutateAsync).toHaveBeenCalledWith({ p_note_id: 'n-1', p_note: 'Updated context' }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Edit note' })).not.toBeInTheDocument(),
    )
  })

  it('disables saving an empty edit and cancels cleanly', () => {
    renderTimeline([noteEntry])
    fireEvent.click(screen.getByRole('button', { name: 'Edit note' }))
    fireEvent.change(screen.getByLabelText('Edit note'), { target: { value: '  ' } })
    expect(screen.getByRole('button', { name: 'Save note' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('textbox', { name: 'Edit note' })).not.toBeInTheDocument()
    expect(hooks.editNote.mutateAsync).not.toHaveBeenCalled()
  })

  it('surfaces an edit failure', async () => {
    hooks.editNote.mutateAsync.mockRejectedValue(new Error('note_not_found'))
    renderTimeline([noteEntry])
    fireEvent.click(screen.getByRole('button', { name: 'Edit note' }))
    fireEvent.change(screen.getByLabelText('Edit note'), { target: { value: 'Updated' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('That note could not be found.')
  })

  it('asks for confirmation before deleting a note', async () => {
    renderTimeline([noteEntry])
    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }))
    expect(screen.getByRole('button', { name: 'Confirm delete' })).toBeInTheDocument()
    expect(hooks.deleteNote.mutateAsync).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
    await waitFor(() => expect(hooks.deleteNote.mutateAsync).toHaveBeenCalledWith({ p_note_id: 'n-1' }))
  })

  it('can cancel a pending delete', () => {
    renderTimeline([noteEntry])
    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('button', { name: 'Confirm delete' })).not.toBeInTheDocument()
    expect(hooks.deleteNote.mutateAsync).not.toHaveBeenCalled()
  })

  it('surfaces a delete failure', async () => {
    hooks.deleteNote.mutateAsync.mockRejectedValue(new Error('note_deleted'))
    renderTimeline([noteEntry])
    fireEvent.click(screen.getByRole('button', { name: 'Delete note' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('That note has already been deleted.')
  })
})
