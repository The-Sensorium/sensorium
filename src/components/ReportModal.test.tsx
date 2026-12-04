import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ReportModal } from './ReportModal'

const hooks = vi.hoisted(() => {
  const mutation = () => ({ mutateAsync: vi.fn(), mutate: vi.fn(), reset: vi.fn(), isPending: false, isSuccess: false, isError: false })
  return { member: mutation(), post: mutation(), comment: mutation(), mute: mutation(), block: mutation() }
})

vi.mock('../app/auth-context', () => ({ useAuth: () => ({ state: 'signedIn', userId: 'me' }) }))
vi.mock('../features/moderation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../features/moderation')>()
  return {
    ...actual,
    useReportMember: () => hooks.member,
    useIsMuted: () => false,
    useMuteUser: () => hooks.mute,
    useIsBlocked: () => false,
    useBlockUser: () => hooks.block,
  }
})
vi.mock('../features/posts', () => ({
  useReportPost: () => hooks.post,
  useReportComment: () => hooks.comment,
}))

function renderModal() {
  return render(
    <MemoryRouter>
      <ReportModal open onClose={vi.fn()} clusterId="c-1" target={{ id: 'u-2', name: 'Rio' }} />
    </MemoryRouter>,
  )
}

describe('ReportModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('requires both a reason and details before submitting', () => {
    renderModal()
    const submit = screen.getByRole('button', { name: 'Submit report' })
    expect(submit).toBeDisabled()
    fireEvent.click(screen.getByRole('radio', { name: 'Harassment' }))
    expect(submit).toBeDisabled()
    fireEvent.change(screen.getByRole('textbox', { name: 'Details' }), { target: { value: '   ' } })
    expect(submit).toBeDisabled()
    fireEvent.change(screen.getByRole('textbox', { name: 'Details' }), { target: { value: 'Repeated insults in chat' } })
    expect(submit).toBeEnabled()
  })

  it('sends the trimmed details with the report', () => {
    renderModal()
    fireEvent.click(screen.getByRole('radio', { name: 'Harassment' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Details' }), { target: { value: '  Repeated insults  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit report' }))
    expect(hooks.member.mutateAsync).toHaveBeenCalledWith(
      expect.objectContaining({ targetUserId: 'u-2', reason: 'harassment', details: 'Repeated insults' }),
    )
  })
})
