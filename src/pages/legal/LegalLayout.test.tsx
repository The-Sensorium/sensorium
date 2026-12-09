import { describe, expect, it } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { LegalBlocks, LegalLayout, Section } from './LegalLayout'
import type { LegalBlock } from './content'

function renderLegal(ui: ReactNode) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

describe('LegalLayout', () => {
  it('renders the back link, title, updated date, and children', () => {
    renderLegal(
      <LegalLayout title="Privacy Policy" updated="December 3, 2026">
        <p>Body copy</p>
      </LegalLayout>,
    )

    expect(screen.getByRole('link', { name: 'Back to Sensorium' })).toHaveAttribute('href', '/')
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeVisible()
    expect(screen.getByText('Last updated: December 3, 2026')).toBeVisible()
    expect(screen.getByText('Body copy')).toBeVisible()
  })
})

describe('Section', () => {
  it('renders a section heading and its children', () => {
    render(
      <Section title="1. The service">
        <p>Terms body</p>
      </Section>,
    )

    expect(screen.getByRole('heading', { level: 2, name: '1. The service' })).toBeVisible()
    expect(screen.getByText('Terms body')).toBeVisible()
  })
})

describe('LegalBlocks', () => {
  it('renders paragraph, bullets, email, and table blocks', () => {
    const blocks: LegalBlock[] = [
      { kind: 'p', text: 'A paragraph' },
      { kind: 'bullets', items: ['First bullet', 'Second bullet'] },
      { kind: 'email', before: 'Write to ', address: 'safety@example.com', after: ' anytime.' },
      {
        kind: 'table',
        columns: ['Data', 'Purpose'],
        rows: [
          ['Email', 'Sign in'],
          ['Birth date', 'Matching'],
        ],
      },
    ]

    render(<LegalBlocks blocks={blocks} />)

    expect(screen.getByText('A paragraph')).toBeVisible()
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('First bullet')).toBeVisible()
    expect(screen.getByText('Second bullet')).toBeVisible()

    const email = screen.getByRole('link', { name: 'safety@example.com' })
    expect(email).toHaveAttribute('href', 'mailto:safety@example.com')
    expect(screen.getByText(/Write to/)).toHaveTextContent('Write to safety@example.com anytime.')

    expect(screen.getByRole('columnheader', { name: 'Data' })).toBeVisible()
    expect(screen.getByRole('columnheader', { name: 'Purpose' })).toBeVisible()
    expect(screen.getByRole('cell', { name: 'Email' })).toBeVisible()
    expect(screen.getByRole('cell', { name: 'Matching' })).toBeVisible()
  })

  it('renders an empty block list without error', () => {
    const { container } = render(<LegalBlocks blocks={[]} />)
    expect(container).toBeEmptyDOMElement()
  })
})
