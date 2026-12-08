import { useEffect, useRef, useState } from 'react'
import type { EmailOtpType } from '@supabase/supabase-js'
import { Link, useLocation, useNavigate } from 'react-router'
import { useDocumentTitle } from '../../lib/use-document-title'
import { requireSupabase } from '../../lib/supabase'
import { authErrorMessage } from '../../lib/error'

const LINK_TYPES = new Set<EmailOtpType>(['email', 'signup', 'recovery', 'email_change', 'invite', 'magiclink'])

type EmailLink = { tokenHash: string; type: EmailOtpType }

function readEmailLink(search: string): EmailLink | null {
  const params = new URLSearchParams(search)
  const tokenHash = params.get('token_hash')
  const type = params.get('type')
  if (!tokenHash || !type || !LINK_TYPES.has(type as EmailOtpType)) return null
  return { tokenHash, type: type as EmailOtpType }
}

/**
 * Email confirmation and recovery links land here with a one-time token_hash.
 * The token is only spent when the user presses the button, so mail scanners
 * that prefetch the link cannot consume it.
 */
export function ConfirmEmailLinkPage() {
  useDocumentTitle('Confirm')
  const location = useLocation()
  const navigate = useNavigate()
  const incoming = readEmailLink(location.search)
  const [link, setLink] = useState(incoming)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const busy = useRef(false)

  // A second email link opened while this page is mounted replaces the first
  // before paint, so the button never spends a stale token.
  if (incoming && (incoming.tokenHash !== link?.tokenHash || incoming.type !== link.type)) {
    setLink(incoming)
    setError(null)
  }

  useEffect(() => {
    if (location.search) navigate(location.pathname, { replace: true })
  }, [location.pathname, location.search, navigate])

  const recovery = link?.type === 'recovery'

  async function confirm() {
    if (!link || busy.current) return
    busy.current = true
    setError(null)
    setSubmitting(true)
    try {
      const { error } = await requireSupabase().auth.verifyOtp({ token_hash: link.tokenHash, type: link.type })
      if (error) throw error
      navigate(recovery ? '/auth/reset-password' : '/entry', { replace: true })
    } catch (err) {
      setError(authErrorMessage(err))
      setSubmitting(false)
      busy.current = false
    }
  }

  if (!link) {
    return (
      <div className="rounded-2xl bg-surface-lowest p-8 text-center shadow-soft">
        <h1 className="text-2xl font-semibold">This link is not valid</h1>
        <p className="mt-3 text-sm leading-6 text-on-surface-variant">
          Open the most recent email from us, or request a new link.
        </p>
        <p className="mt-6 text-sm text-on-surface-variant">
          <Link to="/auth/login" className="font-semibold text-primary hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl bg-surface-lowest p-8 text-center shadow-soft">
      <h1 className="text-2xl font-semibold">{recovery ? 'Reset your password' : 'Confirm your email'}</h1>
      <p className="mt-3 text-sm leading-6 text-on-surface-variant">
        {recovery ? 'Continue to choose a new password.' : 'Confirm your email address to activate your account.'}
      </p>
      <button
        type="button"
        onClick={confirm}
        disabled={submitting}
        className="mt-6 w-full rounded-pill bg-primary px-6 py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-60"
      >
        {submitting ? 'Confirming…' : recovery ? 'Continue' : 'Confirm email'}
      </button>
      {error && (
        <p role="alert" className="mt-4 text-sm text-error">
          {error}
        </p>
      )}
      <p className="mt-6 text-sm text-on-surface-variant">
        <Link
          to={recovery ? '/auth/forgot-password' : '/auth/login'}
          className="font-semibold text-primary hover:underline"
        >
          {recovery ? 'Request a new link' : 'Back to sign in'}
        </Link>
      </p>
    </div>
  )
}
