import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Check, Loader2 } from 'lucide-react'
import { cn } from '../lib/utils'
import { useDocumentTitle } from '../lib/use-document-title'
import { useAuth } from '../app/auth-context'
import { useMemberIntroAnswers } from '../features/cluster'
import {
  useCluster,
  useMyMembership,
  useIntroQuestions,
  usePreviousIntroAnswers,
  useSubmitIntroAnswers,
} from '../features/introductions'

export function IntroductionsPage() {
  useDocumentTitle('Introductions')
  const { clusterId = '' } = useParams()
  const auth = useAuth()
  const authUserId = auth.state === 'signedIn' ? auth.userId : null
  const cluster = useCluster(clusterId)
  const membership = useMyMembership(clusterId)
  const questions = useIntroQuestions(clusterId !== '')
  const ownAnswers = useMemberIntroAnswers(clusterId || null, authUserId)
  const previousAnswers = usePreviousIntroAnswers(clusterId || null, ownAnswers.data?.length === 0)

  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [prefilled, setPrefilled] = useState(false)
  const [savedArrivedLate, setSavedArrivedLate] = useState(false)
  const [formShown, setFormShown] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = useSubmitIntroAnswers()
  const navigate = useNavigate()
  const seededRef = useRef(false)
  const touchedRef = useRef(false)

  useEffect(() => {
    seededRef.current = false
    touchedRef.current = false
    setAnswers({})
    setPrefilled(false)
    setSavedArrivedLate(false)
    setFormShown(false)
  }, [clusterId])

  useEffect(() => {
    if (seededRef.current) return
    const own = ownAnswers.data ?? []
    if (touchedRef.current) {
      if (own.length > 0) setSavedArrivedLate(true)
      return
    }
    const previous = previousAnswers.data ?? []
    const rows = own.length > 0 ? own : previous
    if (rows.length === 0) return
    setAnswers(Object.fromEntries(rows.map((r) => [r.question_id, r.answer])))
    setPrefilled(own.length === 0)
    // Only this cluster's answers settle the form, so they still win if they arrive late.
    seededRef.current = own.length > 0
  }, [ownAnswers.data, previousAnswers.data])

  const loading = cluster.isLoading || membership.isLoading || questions.isLoading || ownAnswers.isLoading

  // Earlier answers are optional: once the form is on screen, a late fetch
  // (such as after a reconnect) must not swap it for the loader mid-typing.
  useEffect(() => {
    if (!loading && !previousAnswers.isLoading) setFormShown(true)
  }, [clusterId, loading, previousAnswers.isLoading])

  if (loading || (previousAnswers.isLoading && !formShown)) {
    return (
      <div className="flex items-center gap-2 text-sm text-on-surface-variant">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
      </div>
    )
  }

  if (!cluster.data) {
    return (
      <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container/40 p-10 text-center text-sm text-on-surface-variant">
        This cluster isn’t available to you.
      </div>
    )
  }

  // The form doubles as an edit form: completed members revisit the same
  // route, see their answers prefilled, and re-save. Saving returns to the
  // room (never a waiting screen).
  const isEdit = (ownAnswers.data ?? []).length > 0
  const allAnswered =
    (questions.data?.length ?? 0) > 0 &&
    (questions.data ?? []).every((q) => (answers[q.id] ?? '').trim().length > 0)

  function restoreSaved() {
    setAnswers(Object.fromEntries((ownAnswers.data ?? []).map((r) => [r.question_id, r.answer])))
    seededRef.current = true
    setSavedArrivedLate(false)
  }

  // Saving refetches this cluster's answers too; those are not a conflict.
  const offerSaved = savedArrivedLate && !submit.isPending && !submit.isSuccess

  async function handleSubmit() {
    if (!allAnswered || !clusterId) return
    setError(null)
    try {
      await submit.mutateAsync({ clusterId, answers })
      navigate(`/cluster/${clusterId}`, { replace: true })
    } catch {
      setError('Something went wrong saving your answers. Please try again.')
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-6 pt-2">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide text-primary">
          Introductions · {cluster.data.name}
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-on-surface">
          {isEdit ? 'Edit your introductions' : 'Tell your cluster who you are'}
        </h1>
        {prefilled && !isEdit && (
          <p className="mt-2 text-sm text-on-surface-variant">
            We filled in your answers from another cluster. Change anything you like before you save.
          </p>
        )}
      </header>

      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault()
          void handleSubmit()
        }}
      >
        {(questions.data ?? []).map((q, i) => (
          <div key={q.id} className="rounded-2xl border border-outline-variant/60 bg-surface p-5 shadow-soft">
            <label htmlFor={`intro-${q.id}`} className="block text-sm font-semibold text-on-surface">
              {i + 1}. {q.prompt}{' '}
              <span aria-hidden="true" className="text-error">
                *
              </span>
              <span className="sr-only">(required)</span>
            </label>
            <textarea
              id={`intro-${q.id}`}
              rows={3}
              maxLength={1000}
              value={answers[q.id] ?? ''}
              onChange={(e) => {
                touchedRef.current = true
                setAnswers((a) => ({ ...a, [q.id]: e.target.value }))
              }}
              placeholder="Write a few honest sentences…"
              aria-required="true"
              className="mt-3 w-full resize-none rounded-xl border border-outline-variant/70 bg-surface-lowest px-4 py-3 text-base leading-6 text-on-surface outline-none transition-colors placeholder:text-on-surface-variant/60 focus:border-primary sm:text-sm"
            />
            <p
              className={cn(
                'mt-2 text-xs',
                (answers[q.id] ?? '').trim() ? 'text-on-surface-variant/70' : 'text-error',
              )}
            >
              {answers[q.id]?.trim() ? 'Answered' : 'Required'}
            </p>
          </div>
        ))}

        {offerSaved && (
          <div role="status" className="text-sm text-on-surface-variant">
            <p>You already answered these for this cluster. Saving now replaces those answers.</p>
            <button
              type="button"
              onClick={restoreSaved}
              className="min-h-[44px] font-semibold text-primary hover:underline"
            >
              Use my saved answers
            </button>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={!allAnswered || submit.isPending}
          className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-pill bg-primary px-6 py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-60"
        >
          {submit.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Check className="h-4 w-4" strokeWidth={2} aria-hidden />
          )}
          {submit.isPending
            ? 'Saving…'
            : isEdit ? 'Save changes' : 'Save introductions'}
        </button>
      </form>
    </div>
  )
}
