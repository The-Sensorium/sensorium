import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { NotFoundPage } from './NotFoundPage'

const useDocumentTitle = vi.hoisted(() => vi.fn())

vi.mock('../lib/use-document-title', () => ({ useDocumentTitle }))
vi.mock('../components/FixedThemeToggle', () => ({ FixedThemeToggle: () => null }))

describe('NotFoundPage', () => {
  beforeEach(() => {
    useDocumentTitle.mockClear()
  })

  it('sets the title and renders the 404 copy and home link', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    )

    expect(useDocumentTitle).toHaveBeenCalledWith('Page Not Found')
    expect(screen.getByText('404')).toBeVisible()
    expect(screen.getByRole('heading', { level: 1, name: 'This page doesn’t exist' })).toBeVisible()
    expect(
      screen.getByText('The link may be broken, or the page may have moved. Head back home to keep going.'),
    ).toBeVisible()
    expect(screen.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/')
  })
})
