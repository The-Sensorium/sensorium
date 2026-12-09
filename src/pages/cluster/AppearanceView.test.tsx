import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { AppearanceView } from './AppearanceView'
import { useDocumentTitle } from '../../lib/use-document-title'
import { CLUSTER_APPEARANCE_IDS, CLUSTER_APPEARANCES } from '../../lib/cluster-appearance'

const h = vi.hoisted(() => ({
  auth: { state: 'signedIn', userId: 'u1', email: 'a@b.test' } as
    | { state: 'signedIn'; userId: string; email: string }
    | { state: 'loading' }
    | { state: 'signedOut' },
  params: { clusterId: 'c1' } as { clusterId?: string },
  navigate: vi.fn(),
  stored: 'default' as string,
  setAppearance: vi.fn(),
}))

vi.mock('../../app/auth-context', () => ({ useAuth: () => h.auth }))
vi.mock('react-router', () => ({
  useNavigate: () => h.navigate,
  useParams: () => h.params,
}))
vi.mock('../../lib/use-document-title', () => ({ useDocumentTitle: vi.fn() }))
vi.mock('../../lib/cluster-appearance', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/cluster-appearance')>()
  return {
    ...actual,
    useClusterAppearance: () => h.stored,
    setClusterAppearance: h.setAppearance,
  }
})

const useDocumentTitleMock = vi.mocked(useDocumentTitle)

beforeEach(() => {
  h.auth = { state: 'signedIn', userId: 'u1', email: 'a@b.test' }
  h.params = { clusterId: 'c1' }
  h.navigate.mockReset()
  h.stored = 'default'
  h.setAppearance.mockReset()
  useDocumentTitleMock.mockClear()
})

describe('AppearanceView', () => {
  it('sets the document title and renders every appearance option', () => {
    render(<AppearanceView />)

    expect(useDocumentTitleMock).toHaveBeenCalledWith('Appearance')
    expect(screen.getByRole('radiogroup', { name: 'Cluster theme' })).toBeInTheDocument()
    for (const id of CLUSTER_APPEARANCE_IDS) {
      const meta = CLUSTER_APPEARANCES[id]
      expect(screen.getByRole('radio', { name: `${meta.name} theme` })).toBeInTheDocument()
      expect(screen.getByText(meta.description)).toBeInTheDocument()
    }
  })

  it('marks the stored appearance as checked', () => {
    h.stored = 'sage'
    render(<AppearanceView />)

    expect(screen.getByRole('radio', { name: 'Sage theme' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: 'Default theme' })).toHaveAttribute('aria-checked', 'false')
  })

  it('applies a newly picked appearance and navigates to the cluster', () => {
    render(<AppearanceView />)

    fireEvent.click(screen.getByRole('radio', { name: 'Lavender theme' }))
    expect(screen.getByRole('radio', { name: 'Lavender theme' })).toHaveAttribute('aria-checked', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Apply theme' }))

    expect(h.setAppearance).toHaveBeenCalledWith('u1', 'c1', 'lavender')
    expect(h.navigate).toHaveBeenCalledWith('/cluster/c1')
  })

  it('does not rewrite storage when the selection is unchanged', () => {
    h.stored = 'ocean'
    render(<AppearanceView />)

    fireEvent.click(screen.getByRole('button', { name: 'Apply theme' }))

    expect(h.setAppearance).not.toHaveBeenCalled()
    expect(h.navigate).toHaveBeenCalledWith('/cluster/c1')
  })

  it('disables Apply for signed-out visitors', () => {
    h.auth = { state: 'signedOut' }
    render(<AppearanceView />)

    const apply = screen.getByRole('button', { name: 'Apply theme' })
    expect(apply).toBeDisabled()
    fireEvent.click(apply)
    expect(h.setAppearance).not.toHaveBeenCalled()
    expect(h.navigate).not.toHaveBeenCalled()
  })

  it('disables Apply while auth is still loading', () => {
    h.auth = { state: 'loading' }
    render(<AppearanceView />)

    expect(screen.getByRole('button', { name: 'Apply theme' })).toBeDisabled()
  })

  it('falls back to an empty cluster id when the route param is missing', () => {
    h.params = {}
    render(<AppearanceView />)

    fireEvent.click(screen.getByRole('radio', { name: 'Ocean theme' }))
    fireEvent.click(screen.getByRole('button', { name: 'Apply theme' }))

    expect(h.setAppearance).toHaveBeenCalledWith('u1', '', 'ocean')
    expect(h.navigate).toHaveBeenCalledWith('/cluster/')
  })
})
