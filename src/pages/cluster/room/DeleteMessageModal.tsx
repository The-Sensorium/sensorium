import { Loader2 } from 'lucide-react'
import { Modal } from '../../../components/Modal'

export function DeleteMessageModal({
  open,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  open: boolean
  pending: boolean
  error: string | null
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!pending) onClose()
      }}
      title="Delete message?"
    >
      <p className="mt-3 text-sm text-on-surface-variant">
        This removes your message from the cluster chat. This action can&apos;t be undone.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-error">
          {error}
        </p>
      )}
      <div className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          disabled={pending}
          className="min-h-[44px] rounded-pill px-5 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={pending}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-pill bg-primary px-5 py-3 text-sm font-semibold text-on-primary transition-colors hover:bg-primary-container disabled:opacity-60"
        >
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          {pending ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </Modal>
  )
}
