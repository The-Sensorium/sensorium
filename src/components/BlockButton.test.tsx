import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { BlockButton } from './BlockButton'

const hooks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useIsBlocked: vi.fn(),
  useBlockUser: vi.fn(),
  useUnblockUser: vi.fn(),
}))

vi.mock('../app/auth-context', () => ({ useAuth: hooks.useAuth }))
vi.mock('../features/moderation', () => ({
  useIsBlocked: hooks.useIsBlocked,
  useBlockUser: hooks.useBlockUser,
  useUnblockUser: hooks.useUnblockUser,
}))

const block = { mutateAsync: vi.fn(), isPending: false, error: null as Error | null }
const unblock = { mutateAsync: vi.fn(), isPending: false, error: null as Error | null }

beforeEach(() => {
  block.mutateAsync.mockReset()
  block.mutateAsync.mockResolvedValue(undefined)
  block.isPending = false
  block.error = null
  unblock.mutateAsync.mockReset()
  unblock.mutateAsync.mockResolvedValue(undefined)
  unblock.isPending = false
  unblock.error = null

  hooks.useAuth.mockReturnValue({ state: 'signedIn', userId: 'u1', email: 'a@b.test' })
  hooks.useIsBlocked.mockReturnValue(false)
  hooks.useBlockUser.mockReturnValue(block)
  hooks.useUnblockUser.mockReturnValue(unblock)
})

describe('BlockButton', () => {
  it('renders nothing for your own user', () => {
    const { container } = render(<BlockButton targetUserId="u1" targetName="Ally" />)
    expect(container).toBeEmptyDOMElement()
  })

  it('shows Block and asks for confirmation before blocking', () => {
    const onDialogClose = vi.fn()
    render(<BlockButton targetUserId="u2" targetName="Bo" onDialogClose={onDialogClose} />)

    expect(screen.getByRole('button', { name: 'Block Bo' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Block Bo' }))

    const dialog = screen.getByRole('dialog', { name: 'Block Bo?' })
    expect(within(dialog).getByText(/Blocking Bo hides their messages/)).toBeVisible()
    expect(block.mutateAsync).not.toHaveBeenCalled()
    expect(onDialogClose).not.toHaveBeenCalled()
  })

  it('blocks on confirm and closes the dialog', async () => {
    const onDialogClose = vi.fn()
    render(<BlockButton targetUserId="u2" targetName="Bo" onDialogClose={onDialogClose} />)

    fireEvent.click(screen.getByRole('button', { name: 'Block Bo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Block Bo now' }))

    await waitFor(() =>
      expect(block.mutateAsync).toHaveBeenCalledWith({ targetUserId: 'u2', displayName: 'Bo' }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(onDialogClose).toHaveBeenCalledTimes(1)
  })

  it('cancels the block confirmation without blocking', () => {
    const onDialogClose = vi.fn()
    render(<BlockButton targetUserId="u2" targetName="Bo" onDialogClose={onDialogClose} />)

    fireEvent.click(screen.getByRole('button', { name: 'Block Bo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(block.mutateAsync).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onDialogClose).toHaveBeenCalledTimes(1)
  })

  it('shows Unblock and unblocks on confirm when already blocked', async () => {
    hooks.useIsBlocked.mockReturnValue(true)
    render(<BlockButton targetUserId="u2" targetName="Bo" />)

    fireEvent.click(screen.getByRole('button', { name: 'Unblock Bo' }))
    const dialog = screen.getByRole('dialog', { name: 'Unblock Bo?' })
    expect(within(dialog).getByText(/Unblocking Bo shows each of you/)).toBeVisible()

    fireEvent.click(screen.getByRole('button', { name: 'Unblock Bo now' }))
    await waitFor(() => expect(unblock.mutateAsync).toHaveBeenCalledWith({ targetUserId: 'u2' }))
  })

  it('shows an inline error from the block mutation', () => {
    block.error = new Error('nope')
    render(<BlockButton targetUserId="u2" targetName="Bo" />)

    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't update. Try again.")
  })

  it('shows a dialog error when confirming fails', async () => {
    block.mutateAsync.mockRejectedValue(new Error('nope'))
    render(<BlockButton targetUserId="u2" targetName="Bo" />)

    fireEvent.click(screen.getByRole('button', { name: 'Block Bo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Block Bo now' }))

    const dialog = screen.getByRole('dialog', { name: 'Block Bo?' })
    await waitFor(() =>
      expect(within(dialog).getByRole('alert')).toHaveTextContent("Couldn't update. Try again."),
    )
    expect(screen.getByRole('dialog', { name: 'Block Bo?' })).toBeVisible()
  })

  it('renders a menu item variant and suppresses the inline error there', () => {
    block.error = new Error('nope')
    render(<BlockButton targetUserId="u2" targetName="Bo" menuItem />)

    expect(screen.getByRole('menuitem', { name: 'Block Bo' })).toBeVisible()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('disables the trigger while a toggle is pending', () => {
    block.isPending = true
    render(<BlockButton targetUserId="u2" targetName="Bo" />)

    expect(screen.getByRole('button', { name: 'Block Bo' })).toBeDisabled()
  })

  it('disables actions and shows Saving while confirming', () => {
    const { rerender } = render(<BlockButton targetUserId="u2" targetName="Bo" />)
    fireEvent.click(screen.getByRole('button', { name: 'Block Bo' }))

    block.isPending = true
    rerender(<BlockButton targetUserId="u2" targetName="Bo" />)

    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    const confirm = screen.getByRole('button', { name: 'Block Bo now' })
    expect(confirm).toBeDisabled()
    expect(confirm).toHaveTextContent('Saving...')
  })
})
