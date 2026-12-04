import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { CaseHeader } from './CaseHeader'
import type { ModerationCaseV2Row } from '../../../features/admin-moderation'

vi.mock('../../../features/notifications', () => ({
  timeAgo: () => 'just now',
  timeUntil: () => 'in 3 hours',
}))

const baseRow = {
  id: 'r-1',
  cluster_id: 'c-1',
  cluster_name: 'Aurora',
  reason: 'spam',
  details: 'seed details',
  target_kind: 'member',
  message_id: null,
  post_id: null,
  comment_id: null,
  status: 'reviewing',
  severity: 'low',
  priority_score: 25,
  due_at: null,
  last_activity_at: '2026-08-01T00:00:00Z',
  assigned_to: 'mod-1',
  assigned_to_display_name: 'Mara',
  reviewed_by: null,
  resolution_note: null,
  evidence: null,
  escalated_at: null,
  escalated_by: null,
  escalation_reason: null,
  created_at: '2026-08-01T00:00:00Z',
  updated_at: '2026-08-01T00:00:00Z',
  prior_reports: 0,
  reporter: { display_name: 'Diya Sharma' },
  target: { display_name: 'Rio Mendez' },
  target_user_id: 'u-1',
} as unknown as ModerationCaseV2Row

function renderHeader(overrides: Partial<ModerationCaseV2Row> = {}, extra: Record<string, unknown> = {}) {
  const noop = vi.fn()
  return render(
    <MemoryRouter>
      <CaseHeader
        onBack={noop}
        data={{ ...baseRow, ...overrides }}
        {...extra}
      />
    </MemoryRouter>,
  )
}

describe('CaseHeader', () => {
  it('titles the case by reason and target, with cluster and report time below', () => {
    renderHeader({ reason: 'hate_speech' } as Partial<ModerationCaseV2Row>)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('hate speech report about Rio Mendez')
    expect(screen.getByText('Aurora')).toBeInTheDocument()
    expect(screen.getByText('Reported just now')).toBeInTheDocument()
  })

  it('renders the facts it is given beside the title', () => {
    renderHeader({}, { facts: <p>facts slot</p> })
    expect(screen.getByText('facts slot')).toBeInTheDocument()
  })

  it('shows the resolution once closed', () => {
    renderHeader({ status: 'dismissed', resolution_note: 'no action taken' } as Partial<ModerationCaseV2Row>)
    expect(screen.getByText('Resolution note: no action taken')).toBeInTheDocument()
  })

  it('gives the escalation reason', () => {
    renderHeader({ escalated_at: '2026-08-01T00:00:00Z', escalation_reason: 'threats' } as Partial<ModerationCaseV2Row>)
    expect(screen.getByText('Escalated just now: threats')).toBeInTheDocument()
  })
})
