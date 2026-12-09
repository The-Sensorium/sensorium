import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { PrivacyPolicyPage } from './PrivacyPolicyPage'
import { PRIVACY_DOCUMENT } from './legal/content'

const useDocumentTitle = vi.hoisted(() => vi.fn())

vi.mock('../lib/use-document-title', () => ({ useDocumentTitle }))

describe('PrivacyPolicyPage', () => {
  beforeEach(() => {
    useDocumentTitle.mockClear()
  })

  it('sets the document title and renders every privacy section', () => {
    render(
      <MemoryRouter>
        <PrivacyPolicyPage />
      </MemoryRouter>,
    )

    expect(useDocumentTitle).toHaveBeenCalledWith('Privacy Policy')
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeVisible()
    expect(screen.getByText(PRIVACY_DOCUMENT.intro)).toBeVisible()
    expect(screen.getByText(`Last updated: ${PRIVACY_DOCUMENT.updated}`)).toBeVisible()
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(PRIVACY_DOCUMENT.sections.length)
    expect(screen.getByRole('heading', { level: 2, name: '1. What Sensorium collects' })).toBeVisible()
    expect(screen.getByRole('heading', { level: 2, name: '12. Contact' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to Sensorium' })).toHaveAttribute('href', '/')
  })
})
