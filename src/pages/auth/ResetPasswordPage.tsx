import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { useDocumentTitle } from '../../lib/use-document-title'
import { requireSupabase } from '../../lib/supabase'
import { authErrorMessage, isAuthSessionMissing } from '../../lib/error'
import { PasswordInput } from '../../components/PasswordInput'

export function ResetPasswordPage() {
  useDocumentTitle('Reset Password')
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    setSubmitting(true)
    try {
      const supabase = requireSupabase()
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      // Lock out every other session (mobile, other browsers) now that the
      // password changed; this session stays alive to finish the flow.
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'others' })
      if (signOutError) throw signOutError
      setDone(true)
    } catch (err) {
      setError(
        isAuthSessionMissing(err) ? 'Your reset link expired. Request a new one.' : authErrorMessage(err),
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (done) return <Navigate to="/auth/login" replace />

  return (
    <div className="rounded-2xl bg-surface-lowest p-8 shadow-soft">
      <h1 className="text-2xl font-semibold">Choose a new password</h1>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <PasswordInput
          label="New Password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          required
          minLength={8}
        />
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-pill bg-primary px-6 py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-60"
        >
          {submitting ? 'Updating…' : 'Update password'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-on-surface-variant">
        <Link to="/auth/login" className="font-semibold text-primary hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  )
}
