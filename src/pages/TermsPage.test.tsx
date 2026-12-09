import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { TermsPage } from './TermsPage'
import { TERMS_DOCUMENT } from './legal/content'

const useDocumentTitle = vi.hoisted(() => vi.fn())

vi.mock('../lib/use-document-title', () => ({ useDocumentTitle }))

describe('TermsPage', () => {
  beforeEach(() => {
    useDocumentTitle.mockClear()
  })

  it('sets the document title and renders the terms sections and bullets', () => {
    render(
      <MemoryRouter>
        <TermsPage />
      </MemoryRouter>,
    )

    expect(useDocumentTitle).toHaveBeenCalledWith('Terms of Service')
    expect(screen.getByRole('heading', { level: 1, name: 'Terms of Service' })).toBeVisible()
    expect(screen.getByText(TERMS_DOCUMENT.intro)).toBeVisible()
    expect(screen.getByText(`Last updated: ${TERMS_DOCUMENT.updated}`)).toBeVisible()
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(TERMS_DOCUMENT.sections.length)
    expect(screen.getByRole('heading', { level: 2, name: '3. Acceptable use' })).toBeVisible()
    expect(screen.getByText('harass, threaten, or impersonate others;')).toBeVisible()
    expect(screen.getByRole('heading', { level: 2, name: '10. Changes & contact' })).toBeVisible()
  })
})
