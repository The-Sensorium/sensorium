import { useState } from 'react'
import { Ban, Loader2 } from 'lucide-react'
import { useAuth } from '../app/auth-context'
import { useBlockUser, useIsBlocked, useUnblockUser } from '../features/moderation'
import { Modal } from './Modal'

export function BlockButton({
  targetUserId,
  targetName,
  fullWidth = false,
  menuItem = false,
  onDialogClose,
}: {
  targetUserId: string
  targetName: string
  fullWidth?: boolean
  menuItem?: boolean
  onDialogClose?: () => void
}) {
  const auth = useAuth()
  const selfId = auth.state === 'signedIn' ? auth.userId : null
  const blocked = useIsBlocked(targetUserId)
  const block = useBlockUser()
  const unblock = useUnblockUser()
  const pending = block.isPending || unblock.isPending
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [confirmKind, setConfirmKind] = useState<'block' | 'unblock' | null>(null)

  if (selfId !== null && targetUserId === selfId) return null

  const label = blocked ? 'Unblock' : 'Block'
  const error = block.error ?? unblock.error
  const dialogUnblock = (confirmKind ?? (blocked ? 'unblock' : 'block')) === 'unblock'
  const dialogTitle = dialogUnblock ? `Unblock ${targetName}?` : `Block ${targetName}?`
  const dialogLabel = dialogUnblock ? 'Unblock' : 'Block'

  function openConfirm() {
    setConfirmError(null)
    setConfirmKind(blocked ? 'unblock' : 'block')
    setConfirmOpen(true)
  }

  function closeConfirm() {
    setConfirmOpen(false)
    setConfirmError(null)
    setConfirmKind(null)
    onDialogClose?.()
  }

  async function handleConfirm() {
    setConfirmError(null)
    try {
      if (dialogUnblock) {
        await unblock.mutateAsync({ targetUserId })
      } else {
        await block.mutateAsync({ targetUserId, displayName: targetName })
      }
      closeConfirm()
    } catch {
      setConfirmError("Couldn't update. Try again.")
    }
  }

  return (
    <span
      className={
        menuItem
          ? 'contents'
          : fullWidth
            ? 'flex w-full items-center gap-2'
            : 'inline-flex items-center gap-2'
      }
    >
      <button
        type="button"
        disabled={pending}
        onClick={() => openConfirm()}
        aria-label={`${label} ${targetName}`}
        aria-haspopup="dialog"
        {...(menuItem ? { role: 'menuitem' } : {})}
        className={
          menuItem
            ? 'flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60'
            : fullWidth
              ? 'inline-flex min-h-[44px] w-full flex-1 items-center justify-center gap-1.5 rounded-pill border border-outline-variant/60 px-4 py-2 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-60'
              : 'inline-flex min-h-[44px] items-center gap-1.5 rounded-pill border border-outline-variant/60 px-4 py-2 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-60'
        }
      >
        <Ban className="h-4 w-4" strokeWidth={1.5} aria-hidden />
        {label}
      </button>
      {!menuItem && error && (
        <span role="alert" className="text-xs text-error">
          Couldn&apos;t update. Try again.
        </span>
      )}
      <Modal
        open={confirmOpen}
        onClose={() => {
          if (!pending) {
            closeConfirm()
          }
        }}
        title={dialogTitle}
      >
        {dialogUnblock ? (
          <p className="mt-3 text-sm text-on-surface-variant">
            Unblocking {targetName} shows each of you the other&apos;s content again right away.
          </p>
        ) : (
          <p className="mt-3 text-sm text-on-surface-variant">
            Blocking {targetName} hides their messages, posts, comments, and signals from you,
            and yours from them, in every shared cluster. You stay in the same clusters. They
            are not told. You can unblock anytime.
          </p>
        )}
        {confirmError && (
          <p role="alert" className="mt-3 text-sm text-error">
            {confirmError}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => closeConfirm()}
            disabled={pending}
            className="min-h-[44px] rounded-pill px-5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={pending}
            aria-label={`${dialogLabel} ${targetName} now`}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-pill bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-60"
          >
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Ban className="h-4 w-4" strokeWidth={1.5} aria-hidden />
            )}
            {pending ? 'Saving...' : dialogLabel}
          </button>
        </div>
      </Modal>
    </span>
  )
}
