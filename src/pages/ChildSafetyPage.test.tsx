import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { ChildSafetyPage } from './ChildSafetyPage'
import { SAFETY_DOCUMENT } from './legal/content'

const useDocumentTitle = vi.hoisted(() => vi.fn())

vi.mock('../lib/use-document-title', () => ({ useDocumentTitle }))

describe('ChildSafetyPage', () => {
  beforeEach(() => {
    useDocumentTitle.mockClear()
  })

  it('sets the document title and renders the child safety standards', () => {
    render(
      <MemoryRouter>
        <ChildSafetyPage />
      </MemoryRouter>,
    )

    expect(useDocumentTitle).toHaveBeenCalledWith('Child Safety Standards')
    expect(screen.getByRole('heading', { level: 1, name: 'Child Safety Standards' })).toBeVisible()
    expect(screen.getByText(SAFETY_DOCUMENT.intro)).toBeVisible()
    expect(screen.getByText(`Last updated: ${SAFETY_DOCUMENT.updated}`)).toBeVisible()
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(SAFETY_DOCUMENT.sections.length)
    expect(screen.getByRole('heading', { level: 2, name: '1. 18+ only' })).toBeVisible()
    expect(screen.getByRole('heading', { level: 2, name: '6. Contact' })).toBeVisible()
  })
})
