import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { StepModes } from './step-modes'
import { EMPTY_DRAFT, type OnboardingDraft } from './draft'

function draft(overrides: Partial<OnboardingDraft> = {}): OnboardingDraft {
  return { ...EMPTY_DRAFT, ...overrides }
}

function renderStep(overrides: Partial<OnboardingDraft> = {}, patch = vi.fn()) {
  render(<StepModes draft={draft(overrides)} patch={patch} />)
  return patch
}

describe('StepModes', () => {
  it('lists every available mode and hides the retired local tile', () => {
    renderStep()

    expect(screen.getByRole('heading', { name: 'How do you want to match?' })).toBeVisible()
    expect(
      screen.getByText('Pick at least one. Each mode forms its own independent cluster.'),
    ).toBeVisible()

    expect(screen.getByText('Exact Birthdate')).toBeVisible()
    expect(screen.getByText('Born on the same day, month, and year')).toBeVisible()
    expect(screen.getByText('Birth Year + Month')).toBeVisible()
    expect(screen.getByText('Birth Year')).toBeVisible()
    expect(screen.getByText('Generation')).toBeVisible()
    expect(screen.getByText('Born within the same 5 years')).toBeVisible()
    expect(screen.getByText('Open Mix')).toBeVisible()
    expect(screen.getByText('Meet anyone, with optional age preferences')).toBeVisible()
    expect(screen.queryByText('Local Radius')).toBeNull()
  })

  it('marks the current selections as pressed', () => {
    renderStep({ selectedModes: ['open_mix', 'generation'] })

    expect(screen.getByRole('button', { name: /Open Mix/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: /Generation/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByText('Birth Year').closest('button')).toHaveAttribute(
      'aria-pressed',
      'false',
    )
  })

  it('adds a mode to the selection', () => {
    const patch = renderStep({ selectedModes: ['open_mix'] })
    fireEvent.click(screen.getByRole('button', { name: /Generation/ }))
    expect(patch).toHaveBeenCalledWith({ selectedModes: ['open_mix', 'generation'] })
  })

  it('removes a mode from the selection', () => {
    const patch = renderStep({ selectedModes: ['open_mix', 'generation'] })
    fireEvent.click(screen.getByRole('button', { name: /Open Mix/ }))
    expect(patch).toHaveBeenCalledWith({ selectedModes: ['generation'] })
  })

  it('can clear the final selection', () => {
    const patch = renderStep({ selectedModes: ['open_mix'] })
    fireEvent.click(screen.getByRole('button', { name: /Open Mix/ }))
    expect(patch).toHaveBeenCalledWith({ selectedModes: [] })
  })

  it('explains how birth and open-mix matching differ', () => {
    renderStep()
    expect(
      screen.getByText(
        'Birth modes match around when and where you started out, so they can take a long time to fill. Generation groups you with people born within the same 5 years, same life stage, who you haven’t met yet. Open Mix skips the filter and groups the next 8 people in line - the fastest way to start while you wait on a tighter match.',
      ),
    ).toBeVisible()
  })
})
