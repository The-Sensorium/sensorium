import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { StepProfile } from './step-profile'
import { EMPTY_DRAFT, MIN_AGE, type OnboardingDraft } from './draft'

const hooks = vi.hoisted(() => ({
  detected: 'Europe/Lisbon' as string | null,
  zones: ['Europe/Lisbon', 'UTC'],
}))

vi.mock('../../lib/timezones', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/timezones')>()
  return {
    ...actual,
    defaultTimeZone: () => hooks.detected,
    timeZoneList: () => hooks.zones,
  }
})

function draft(overrides: Partial<OnboardingDraft> = {}): OnboardingDraft {
  return { ...EMPTY_DRAFT, ...overrides }
}

function renderStep(overrides: Partial<OnboardingDraft> = {}, patch = vi.fn()) {
  render(<StepProfile draft={draft(overrides)} patch={patch} />)
  return patch
}

function minDate(): string {
  const d = new Date()
  d.setFullYear(d.getFullYear() - MIN_AGE)
  return d.toISOString().slice(0, 10)
}

beforeEach(() => {
  hooks.detected = 'Europe/Lisbon'
  hooks.zones = ['Europe/Lisbon', 'UTC']
})

describe('StepProfile fields', () => {
  it('renders the profile form with required fields', () => {
    renderStep({ displayName: 'Diya', dob: '1996-07-12', countryCode: 'PT', timezone: 'UTC' })

    expect(screen.getByRole('heading', { name: 'Tell us about yourself' })).toBeVisible()
    const name = screen.getByLabelText(/^Display name/)
    expect(name).toHaveValue('Diya')
    expect(name).toBeRequired()
    expect(name).toHaveAttribute('maxlength', '60')

    const dob = screen.getByLabelText(/^Date of birth/)
    expect(dob).toHaveValue('1996-07-12')
    expect(dob).toBeRequired()
    expect(dob).toHaveAttribute('max', minDate())
    expect(screen.getByText(new RegExp(`You must be at least ${MIN_AGE}`))).toBeVisible()

    expect(screen.getByLabelText(/^Country/)).toHaveValue('PT')
    expect(screen.getByLabelText(/^Timezone/)).toHaveValue('UTC')
  })

  it('patches the display name', () => {
    const patch = renderStep()
    fireEvent.change(screen.getByLabelText(/^Display name/), { target: { value: 'Diya' } })
    expect(patch).toHaveBeenCalledWith({ displayName: 'Diya' })
  })

  it('patches the date of birth', () => {
    const patch = renderStep()
    fireEvent.change(screen.getByLabelText(/^Date of birth/), {
      target: { value: '1990-02-03' },
    })
    expect(patch).toHaveBeenCalledWith({ dob: '1990-02-03' })
  })

  it('patches pronouns from the preset select', () => {
    const patch = renderStep()
    fireEvent.change(screen.getByLabelText('Pronouns'), { target: { value: 'they/them' } })
    expect(patch).toHaveBeenCalledWith({ pronouns: 'they/them' })
  })

  it('reveals and patches custom pronouns', () => {
    const patch = renderStep()
    fireEvent.change(screen.getByLabelText('Pronouns'), { target: { value: '__custom__' } })

    const custom = screen.getByLabelText('Custom pronouns')
    expect(custom).toHaveValue('')
    fireEvent.change(custom, { target: { value: 'ze/zir' } })
    expect(patch).toHaveBeenCalledWith({ pronouns: 'ze/zir' })
  })

  it('patches the country from the full country list', () => {
    const patch = renderStep()
    expect(screen.getByRole('option', { name: 'Portugal' })).toBeVisible()
    fireEvent.change(screen.getByLabelText(/^Country/), { target: { value: 'US' } })
    expect(patch).toHaveBeenCalledWith({ countryCode: 'US' })
  })

  it('patches the timezone and shows the detected zone', () => {
    const patch = renderStep()
    expect(screen.getByRole('option', { name: 'Europe/Lisbon' })).toBeVisible()
    expect(
      screen.getByText('Detected Europe/Lisbon from your device. Cluster members see your local time.'),
    ).toBeVisible()

    fireEvent.change(screen.getByLabelText(/^Timezone/), { target: { value: 'UTC' } })
    expect(patch).toHaveBeenCalledWith({ timezone: 'UTC' })
  })

  it('omits the detected-zone sentence when detection fails', () => {
    hooks.detected = null
    renderStep()
    expect(screen.getByText('Cluster members see your local time.')).toBeVisible()
    expect(screen.queryByText(/^Detected /)).toBeNull()
  })
})
