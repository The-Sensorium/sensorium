import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { QueryErrorState } from './QueryErrorState'

describe('QueryErrorState', () => {
  it('announces the failure and retries', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    render(<QueryErrorState message="Couldn’t load your clusters." onRetry={onRetry} />)

    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load your clusters.')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
