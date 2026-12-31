import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { IntroductionsPage } from './IntroductionsPage'

const hooks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useCluster: vi.fn(),
  useMyMembership: vi.fn(),
  useIntroQuestions: vi.fn(),
  useSubmitIntroAnswers: vi.fn(),
  useMemberIntroAnswers: vi.fn(),
  usePreviousIntroAnswers: vi.fn(),
}))

const navigateMock = vi.hoisted(() => vi.fn())

vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>()
  return {
    ...actual,
    useParams: () => ({ clusterId: 'c1' }),
    useNavigate: () => navigateMock,
  }
})
vi.mock('../app/auth-context', () => ({ useAuth: hooks.useAuth }))
vi.mock('../features/introductions', () => ({
  useCluster: hooks.useCluster,
  useMyMembership: hooks.useMyMembership,
  useIntroQuestions: hooks.useIntroQuestions,
  useSubmitIntroAnswers: hooks.useSubmitIntroAnswers,
  usePreviousIntroAnswers: hooks.usePreviousIntroAnswers,
}))
vi.mock('../features/cluster', () => ({
  useMemberIntroAnswers: hooks.useMemberIntroAnswers,
}))

const PREFILL_NOTE = /We filled in your answers from another cluster/

const QUESTIONS = [1, 2, 3, 4, 5].map((id) => ({ id, prompt: `Question ${id}` }))

function queryStub(data: unknown) {
  return { data, isLoading: false, isError: false }
}

function renderPage() {
  return render(
    <MemoryRouter>
      <IntroductionsPage />
    </MemoryRouter>,
  )
}

describe('IntroductionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    navigateMock.mockClear()
    hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'u1' })
    hooks.useCluster.mockReturnValue(queryStub({ id: 'c1', name: 'Aurora' }))
    hooks.useMyMembership.mockReturnValue(queryStub({ intro_completed_at: null }))
    hooks.useIntroQuestions.mockReturnValue(queryStub(QUESTIONS))
    hooks.useMemberIntroAnswers.mockReturnValue(queryStub([]))
    hooks.usePreviousIntroAnswers.mockReturnValue(queryStub([]))
    hooks.useSubmitIntroAnswers.mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue(undefined),
      isPending: false,
    })
  })

  it('renders the first-run form with empty answers', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: 'Tell your cluster who you are' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save introductions' })).toBeDisabled()
    expect(screen.queryByText(PREFILL_NOTE)).not.toBeInTheDocument()
  })

  it('prefills a first-run form from another cluster and leaves the cluster question blank', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined)
    hooks.useSubmitIntroAnswers.mockReturnValue({ mutateAsync, isPending: false })
    hooks.usePreviousIntroAnswers.mockReturnValue(
      queryStub([1, 2, 3, 4].map((id) => ({ question_id: id, answer: `before ${id}` }))),
    )
    renderPage()
    expect(screen.getByRole('heading', { name: 'Tell your cluster who you are' })).toBeInTheDocument()
    expect(screen.getByText(PREFILL_NOTE)).toBeInTheDocument()
    expect(screen.getByLabelText(/1\. Question 1/)).toHaveValue('before 1')
    expect(screen.getByLabelText(/5\. Question 5/)).toHaveValue('')
    const save = screen.getByRole('button', { name: 'Save introductions' })
    expect(save).toBeDisabled()

    fireEvent.change(screen.getByLabelText(/5\. Question 5/), { target: { value: 'friends' } })
    fireEvent.click(save)
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        clusterId: 'c1',
        answers: { 1: 'before 1', 2: 'before 2', 3: 'before 3', 4: 'before 4', 5: 'friends' },
      }),
    )
  })

  it('lets this cluster’s own answers replace a prefill when they arrive late', () => {
    hooks.usePreviousIntroAnswers.mockReturnValue(queryStub([{ question_id: 1, answer: 'before 1' }]))
    const view = renderPage()
    expect(screen.getByLabelText(/1\. Question 1/)).toHaveValue('before 1')

    hooks.useMemberIntroAnswers.mockReturnValue(
      queryStub(QUESTIONS.map((q) => ({ question_id: q.id, answer: `own ${q.id}` }))),
    )
    view.rerender(
      <MemoryRouter>
        <IntroductionsPage />
      </MemoryRouter>,
    )
    expect(screen.getByLabelText(/1\. Question 1/)).toHaveValue('own 1')
    expect(screen.queryByText(PREFILL_NOTE)).not.toBeInTheDocument()
  })

  it('never overwrites what the member already typed', () => {
    const view = renderPage()
    fireEvent.change(screen.getByLabelText(/1\. Question 1/), { target: { value: 'typed' } })
    hooks.usePreviousIntroAnswers.mockReturnValue(queryStub([{ question_id: 1, answer: 'before 1' }]))
    view.rerender(
      <MemoryRouter>
        <IntroductionsPage />
      </MemoryRouter>,
    )
    expect(screen.getByLabelText(/1\. Question 1/)).toHaveValue('typed')
  })

  it('keeps the form on screen when earlier answers start loading after it is shown', () => {
    const view = renderPage()
    fireEvent.change(screen.getByLabelText(/1\. Question 1/), { target: { value: 'typed' } })
    const field = screen.getByLabelText(/1\. Question 1/)
    hooks.usePreviousIntroAnswers.mockReturnValue({ data: undefined, isLoading: true, isError: false })
    view.rerender(
      <MemoryRouter>
        <IntroductionsPage />
      </MemoryRouter>,
    )
    expect(screen.getByLabelText(/1\. Question 1/)).toBe(field)
    expect(field).toHaveValue('typed')
  })

  it('waits for earlier answers before first showing the form', () => {
    hooks.usePreviousIntroAnswers.mockReturnValue({ data: undefined, isLoading: true, isError: false })
    renderPage()
    expect(screen.getByText(/Loading/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/1\. Question 1/)).not.toBeInTheDocument()
  })

  it('offers this cluster’s saved answers when they arrive after typing', () => {
    hooks.usePreviousIntroAnswers.mockReturnValue(queryStub([{ question_id: 1, answer: 'before 1' }]))
    const view = renderPage()
    fireEvent.change(screen.getByLabelText(/2\. Question 2/), { target: { value: 'typed' } })
    expect(screen.queryByRole('button', { name: 'Use my saved answers' })).not.toBeInTheDocument()

    hooks.useMemberIntroAnswers.mockReturnValue(
      queryStub(QUESTIONS.map((q) => ({ question_id: q.id, answer: `own ${q.id}` }))),
    )
    view.rerender(
      <MemoryRouter>
        <IntroductionsPage />
      </MemoryRouter>,
    )
    expect(screen.queryByText(PREFILL_NOTE)).not.toBeInTheDocument()
    expect(screen.getByText(/Saving now replaces those answers/)).toBeInTheDocument()
    expect(screen.getByLabelText(/2\. Question 2/)).toHaveValue('typed')

    fireEvent.click(screen.getByRole('button', { name: 'Use my saved answers' }))
    expect(screen.getByLabelText(/1\. Question 1/)).toHaveValue('own 1')
    expect(screen.getByLabelText(/2\. Question 2/)).toHaveValue('own 2')
    expect(screen.queryByRole('button', { name: 'Use my saved answers' })).not.toBeInTheDocument()
  })

  it('does not treat answers refetched after saving as a conflict', () => {
    const view = renderPage()
    fireEvent.change(screen.getByLabelText(/1\. Question 1/), { target: { value: 'typed' } })
    hooks.useSubmitIntroAnswers.mockReturnValue({ mutateAsync: vi.fn(), isPending: false, isSuccess: true })
    hooks.useMemberIntroAnswers.mockReturnValue(queryStub([{ question_id: 1, answer: 'typed' }]))
    view.rerender(
      <MemoryRouter>
        <IntroductionsPage />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('button', { name: 'Use my saved answers' })).not.toBeInTheDocument()
  })

  it('does not redirect completed members and prefills answers for editing', () => {
    hooks.useMyMembership.mockReturnValue(queryStub({ intro_completed_at: '2026-01-01' }))
    hooks.useMemberIntroAnswers.mockReturnValue(
      queryStub(QUESTIONS.map((q) => ({ question_id: q.id, answer: `old ${q.id}` }))),
    )
    renderPage()
    expect(screen.getByRole('heading', { name: 'Edit your introductions' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled()
    expect(screen.getByLabelText(/1\. Question 1/)).toHaveValue('old 1')
  })

  it('saves edited answers and returns to the room', async () => {
    const mutateAsync = vi.fn().mockResolvedValue(undefined)
    hooks.useMemberIntroAnswers.mockReturnValue(
      queryStub(QUESTIONS.map((q) => ({ question_id: q.id, answer: `old ${q.id}` }))),
    )
    hooks.useSubmitIntroAnswers.mockReturnValue({ mutateAsync, isPending: false })
    renderPage()
    const first = screen.getByLabelText(/1\. Question 1/)
    fireEvent.change(first, { target: { value: 'updated answer' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(mutateAsync).toHaveBeenCalled())
    expect(mutateAsync).toHaveBeenCalledWith({
      clusterId: 'c1',
      answers: expect.objectContaining({ 1: 'updated answer' }),
    })
    expect(navigateMock).toHaveBeenCalledWith('/cluster/c1', { replace: true })
  })
})
