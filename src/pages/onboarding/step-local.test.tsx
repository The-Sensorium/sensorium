import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StepLocal } from './step-local'
import { EMPTY_DRAFT, type OnboardingDraft } from './draft'

const hooks = vi.hoisted(() => ({
  getCurrentPosition: vi.fn(),
  reverseGeocode: vi.fn(),
  queueCount: vi.fn(),
}))

vi.mock('../../lib/geo', () => ({
  getCurrentPosition: hooks.getCurrentPosition,
  reverseGeocode: hooks.reverseGeocode,
}))
vi.mock('../../features/matching', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../features/matching')>()
  return {
    ...actual,
    useQueueCount: (mode: string, queueKey: string | null) => hooks.queueCount(mode, queueKey),
  }
})

function draft(overrides: Partial<OnboardingDraft> = {}): OnboardingDraft {
  return { ...EMPTY_DRAFT, ...overrides }
}

function renderStep(overrides: Partial<OnboardingDraft> = {}, patch = vi.fn()) {
  render(<StepLocal draft={draft(overrides)} patch={patch} />)
  return patch
}

function counts() {
  hooks.queueCount.mockImplementation((_mode: string, key: string | null) => {
    if (key == null) return { count: null, isLoading: false, isError: false }
    if (key.endsWith(':10')) return { count: 3, isLoading: false, isError: false }
    if (key.endsWith(':50')) return { count: 2, isLoading: false, isError: false }
    return { count: 5, isLoading: false, isError: false }
  })
}

beforeEach(() => {
  hooks.getCurrentPosition.mockReset()
  hooks.getCurrentPosition.mockResolvedValue({ lat: 38.72, lng: -9.14 })
  hooks.reverseGeocode.mockReset()
  hooks.reverseGeocode.mockResolvedValue({ slug: 'lisbon', label: 'Lisbon', countryCode: 'PT' })
  hooks.queueCount.mockReset()
  counts()
})

describe('StepLocal without a location', () => {
  it('prompts to share and skips queue counts until located', () => {
    renderStep()

    expect(screen.getByRole('heading', { name: 'Your local area' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Share my location' })).toBeEnabled()
    expect(
      screen.getByText('Your browser will ask for permission. You will choose a radius next.'),
    ).toBeVisible()
    expect(screen.queryByText('Matching radius')).toBeNull()
    expect(hooks.queueCount).toHaveBeenCalledWith('local', null)
    expect(hooks.queueCount).toHaveBeenCalledTimes(3)
  })

  it('shows the locating state while the browser resolves a position', async () => {
    let resolvePosition: (value: { lat: number; lng: number }) => void = () => {}
    hooks.getCurrentPosition.mockReturnValue(
      new Promise((resolve) => {
        resolvePosition = resolve
      }),
    )
    const patch = renderStep()

    fireEvent.click(screen.getByRole('button', { name: 'Share my location' }))
    const locating = screen.getByRole('button', { name: 'Finding your location…' })
    expect(locating).toBeDisabled()

    resolvePosition({ lat: 38.72, lng: -9.14 })
    await waitFor(() => {
      expect(patch).toHaveBeenCalledWith(
        expect.objectContaining({ localArea: 'lisbon', localLabel: 'Lisbon' }),
      )
    })
  })

  it('saves coordinates, area and country after locating', async () => {
    const patch = renderStep()

    fireEvent.click(screen.getByRole('button', { name: 'Share my location' }))

    await waitFor(() => {
      expect(patch).toHaveBeenCalledWith({
        coordinates: { lat: 38.72, lng: -9.14 },
        localArea: 'lisbon',
        localLabel: 'Lisbon',
        localCountryCode: 'PT',
        shareLocation: true,
      })
    })
  })

  it('reports a location failure and clears the draft', async () => {
    hooks.getCurrentPosition.mockRejectedValue(new Error('Location permission was denied.'))
    const patch = renderStep()

    fireEvent.click(screen.getByRole('button', { name: 'Share my location' }))

    expect(await screen.findByText('Location permission was denied.')).toBeVisible()
    expect(patch).toHaveBeenCalledWith({
      shareLocation: false,
      coordinates: null,
      localArea: null,
      localLabel: null,
      localCountryCode: null,
    })
  })
})

describe('StepLocal with a location', () => {
  it('asks for a radius while none is chosen', () => {
    renderStep({
      shareLocation: true,
      localArea: 'lisbon',
      localLabel: 'Lisbon',
      localCountryCode: 'PT',
    })

    expect(screen.getByRole('button', { name: 'Near Lisbon: choose a radius below' })).toBeVisible()
    expect(screen.getByText('Matching radius')).toBeVisible()
    expect(screen.getByRole('button', { name: /10 km/ })).toHaveTextContent('3/8')
    expect(screen.getByRole('button', { name: /50 km/ })).toHaveTextContent('2/8')
    expect(screen.getByRole('button', { name: /100 km/ })).toHaveTextContent('5/8')
  })

  it('patches the selected radius', () => {
    const patch = renderStep({
      shareLocation: true,
      localArea: 'lisbon',
      localLabel: 'Lisbon',
      localCountryCode: 'PT',
    })

    fireEvent.click(screen.getByRole('button', { name: /50 km/ }))
    expect(patch).toHaveBeenCalledWith({ radiusKm: 50 })
  })

  it('shows the saved radius in the button label', () => {
    renderStep({
      shareLocation: true,
      localArea: 'lisbon',
      localLabel: 'Lisbon',
      localCountryCode: 'PT',
      radiusKm: 50,
    })

    expect(screen.getByRole('button', { name: 'Within 50 km of Lisbon' })).toBeVisible()
    const radius = document.querySelector('[data-e2e="radius-option-50"]')
    expect(radius).toHaveAttribute('aria-pressed', 'true')
  })

  it('removes the location and radius', () => {
    const patch = renderStep({
      shareLocation: true,
      localArea: 'lisbon',
      localLabel: 'Lisbon',
      localCountryCode: 'PT',
      radiusKm: 50,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Remove location' }))
    expect(patch).toHaveBeenCalledWith({
      shareLocation: false,
      coordinates: null,
      localArea: null,
      localLabel: null,
      localCountryCode: null,
      radiusKm: null,
    })
  })

  it('falls back to a generic shared label without a place name', () => {
    renderStep({ shareLocation: true, localArea: 'lisbon' })
    expect(screen.getByRole('button', { name: 'Location shared' })).toBeVisible()
  })

  it('disables removing the location while relocating', async () => {
    let resolvePosition: (value: { lat: number; lng: number }) => void = () => {}
    hooks.getCurrentPosition.mockReturnValue(
      new Promise((resolve) => {
        resolvePosition = resolve
      }),
    )
    renderStep({
      shareLocation: true,
      localArea: 'lisbon',
      localLabel: 'Lisbon',
      localCountryCode: 'PT',
      radiusKm: 50,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Within 50 km of Lisbon' }))
    expect(screen.getByRole('button', { name: 'Remove location' })).toBeDisabled()

    resolvePosition({ lat: 38.72, lng: -9.14 })
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Remove location' })).toBeEnabled()
    })
  })
})
