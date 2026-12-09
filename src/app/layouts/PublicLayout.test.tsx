import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { PublicLayout } from './PublicLayout'

vi.mock('../../components/FixedThemeToggle', () => ({ FixedThemeToggle: () => null }))

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={['/auth/login']}>
      <Routes>
        <Route element={<PublicLayout />}>
          <Route path="/auth/login" element={<div>Sign in form</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

describe('PublicLayout', () => {
  it('renders the brand link and the routed outlet content', () => {
    renderLayout()

    expect(screen.getByRole('link', { name: 'Sensorium' })).toHaveAttribute('href', '/')
    expect(screen.getByText('Sign in form')).toBeVisible()
  })
})
