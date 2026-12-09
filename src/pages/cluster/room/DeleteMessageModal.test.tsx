import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { DeleteMessageModal } from './DeleteMessageModal'

vi.mock('../../../lib/cluster-appearance', () => ({
  useScopedClusterAppearance: () => 'default',
}))

function setup(overrides: Partial<Parameters<typeof DeleteMessageModal>[0]> = {}) {
  const props = {
    open: true,
    pending: false,
    error: null as string | null,
    onClose: vi.fn(),
    onConfirm: vi.fn(),
    ...overrides,
  }
  render(<DeleteMessageModal {...props} />)
  return props
}

describe('DeleteMessageModal', () => {
  it('renders nothing while closed', () => {
    setup({ open: false })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows the confirmation copy and both actions', () => {
    setup()
    expect(screen.getByRole('dialog', { name: 'Delete message?' })).toBeVisible()
    expect(screen.getByText(/This action can't be undone\./)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled()
  })

  it('surfaces the error and still allows retry or cancel', () => {
    setup({ error: 'Could not delete' })
    expect(screen.getByRole('alert')).toHaveTextContent('Could not delete')
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled()
  })

  it('wires Cancel and Delete to their callbacks', () => {
    const props = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(props.onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(props.onConfirm).toHaveBeenCalledTimes(1)
  })

  it('locks the dialog while a delete is pending', () => {
    const props = setup({ pending: true })
    expect(screen.getByRole('button', { name: /Deleting/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }))
    expect(props.onClose).not.toHaveBeenCalled()
  })
})
