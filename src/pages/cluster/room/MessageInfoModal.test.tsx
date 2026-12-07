import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { MessageInfoModal } from './MessageInfoModal'
import { READ_RECEIPTS_EXPIRED_COPY } from './seen-by'

const reader = { id: 'u2', display_name: 'Bo', avatar_url: null, read_at: '2026-01-01T11:00:00Z' }
const unread = { id: 'u3', display_name: 'Cy', avatar_url: null, read_at: null }

function renderModal(receiptsExpired?: boolean) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <MessageInfoModal
          open
          onClose={() => {}}
          clusterId="c1"
          seen={[reader]}
          notSeen={[unread]}
          receiptsExpired={receiptsExpired}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('MessageInfoModal', () => {
  it('lists who has and has not seen a recent message', () => {
    renderModal()
    expect(screen.getByRole('region', { name: 'Seen by' })).toHaveTextContent('Bo')
    expect(screen.getByRole('region', { name: 'Not seen yet' })).toHaveTextContent('Cy')
    expect(screen.queryByText(READ_RECEIPTS_EXPIRED_COPY)).toBeNull()
  })

  it('shows the retention note instead of the lists once receipts have expired', () => {
    renderModal(true)
    expect(screen.getByText(READ_RECEIPTS_EXPIRED_COPY)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Not seen yet' })).toBeNull()
    expect(screen.queryByText('Cy')).toBeNull()
  })
})
