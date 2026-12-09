import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { LandingPage } from './LandingPage'
import { useDocumentTitle } from '../lib/use-document-title'
import { AVAILABLE_MATCHING_MODES, HIDDEN_MODES } from '../lib/mode-availability'

vi.mock('../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../components/FixedThemeToggle', () => ({
  FixedThemeToggle: () => <div data-testid="theme-toggle" />,
}))

const useDocumentTitleMock = vi.mocked(useDocumentTitle)

function renderPage() {
  return render(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  useDocumentTitleMock.mockClear()
})

describe('LandingPage', () => {
  it('clears the document title and renders the hero with auth links', () => {
    renderPage()

    expect(useDocumentTitleMock).toHaveBeenCalledWith('')
    expect(screen.getByRole('heading', { name: 'A new way to make friends.' })).toBeInTheDocument()
    expect(screen.getByText('Build meaningful friendships through small, lasting groups.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Join Sensorium' })).toHaveAttribute('href', '/auth/signup')
    expect(screen.getByRole('link', { name: 'Sign In' })).toHaveAttribute('href', '/auth/login')
    expect(screen.getByTestId('theme-toggle')).toBeInTheDocument()
  })

  it('renders the three how-it-works steps', () => {
    renderPage()

    expect(screen.getByRole('heading', { name: 'How It Works' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Choose How You Want to Match' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Join a Cluster' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Complete Introductions' })).toBeInTheDocument()
    expect(screen.getByText('01')).toBeInTheDocument()
    expect(screen.getByText('02')).toBeInTheDocument()
    expect(screen.getByText('03')).toBeInTheDocument()
  })

  it('lists only the available cluster types', () => {
    renderPage()

    expect(screen.getByRole('heading', { name: 'Cluster Types' })).toBeInTheDocument()
    for (const mode of AVAILABLE_MATCHING_MODES) {
      expect(screen.getByRole('heading', { name: mode.label })).toBeInTheDocument()
    }
    for (const hidden of HIDDEN_MODES) {
      const info = AVAILABLE_MATCHING_MODES.find((m) => m.value === hidden)
      expect(info).toBeUndefined()
    }
    expect(screen.queryByText('Local Radius')).toBeNull()
  })

  it('renders the FAQ entries and footer legal links', () => {
    renderPage()

    expect(screen.getByRole('heading', { name: 'FAQ' })).toBeInTheDocument()
    expect(screen.getByText('What is a Cluster?')).toBeInTheDocument()
    expect(screen.getByText('Why exactly 8 people?')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy-policy')
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms')
    expect(screen.getByRole('link', { name: 'Child Safety' })).toHaveAttribute('href', '/child-safety')
  })
})
