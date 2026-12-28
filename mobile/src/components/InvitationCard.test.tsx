// @vitest-environment jsdom
import { act, type ComponentProps, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { InvitationCard } from './InvitationCard'

type Mutation = { isPending: boolean; isSuccess: boolean; error: unknown; mutate: unknown; reset: () => void }
const idle = (): Mutation => ({ isPending: false, isSuccess: false, error: null, mutate: vi.fn(), reset: vi.fn() })
const state = vi.hoisted(() => ({ accept: {} as Mutation, decline: {} as Mutation }))

vi.mock('react-native', () => import('../../test/stubs/react-native-dom'))
vi.mock('expo-router', () => ({
  Link: ({ href, children }: { href: { params: { invitationId: string } }; children: ReactNode }) => (
    <div data-testid="details-link" data-invitation={href.params.invitationId}>{children}</div>
  ),
}))
vi.mock('phosphor-react-native', () => ({ CaretRightIcon: () => null, ClockIcon: () => null, UsersIcon: () => null }))
vi.mock('./Avatar', () => ({ Avatar: () => null }))
vi.mock('./CountdownTimer', () => ({ CountdownTimer: () => '2 days left' }))
vi.mock('./ConfirmDialog', () => ({
  ConfirmDialog: (p: {
    open: boolean; body: string; error: string | null; tone: string; loading: boolean
    onConfirm: () => void; onClose: () => void
  }) =>
    p.open ? (
      <div data-testid="dialog" data-tone={p.tone}>
        {p.body}
        {p.error}
        <button aria-label="Confirm decline" onClick={p.onConfirm} />
        <button aria-label="Keep invitation" onClick={p.onClose} />
      </div>
    ) : null,
}))
vi.mock('./ui', () => ({
  Card: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  PrimaryButton: (p: { title: string; loadingTitle: string; loading: boolean; disabled: boolean; onPress: () => void }) => (
    <button disabled={p.loading || p.disabled} onClick={p.onPress}>{p.loading ? p.loadingTitle : p.title}</button>
  ),
}))
vi.mock('../features/votes', () => ({
  useAcceptInvitation: () => state.accept,
  useDeclineInvitation: () => state.decline,
}))
vi.mock('../lib/use-theme', () => ({ useTheme: () => ({}) }))

type Invitation = ComponentProps<typeof InvitationCard>['invitation']
const invitation = (over: Partial<Invitation> = {}) =>
  ({
    id: 'i1', cluster_id: 'k1', cluster_name: 'Sunday Hikers', mode_label: 'Created', origin: 'created',
    inviter_id: 'u1', inviter_name: 'Diya Sharma', created_at: '', expires_at: '', ...over,
  }) as Invitation

let root: Root
let host: HTMLElement
const render = (over: Partial<Invitation> = {}) =>
  act(async () => root.render(<InvitationCard invitation={invitation(over)} />))
const button = (name: string) =>
  [...host.querySelectorAll<HTMLElement>('button, [role="button"]')].find(
    (el) => el.getAttribute('aria-label') === name || el.textContent === name,
  )
const press = (name: string) => act(async () => button(name)!.click())
const dialog = () => host.querySelector<HTMLElement>('[data-testid="dialog"]')

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  state.accept = idle()
  state.decline = idle()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

describe('InvitationCard', () => {
  it('names the inviter, the cluster and the time left, and opens the details', async () => {
    await render()
    expect(host.textContent).toContain('Diya Sharmainvited you to join')
    expect(host.textContent).toContain('Sunday Hikers')
    expect(host.textContent).toContain('2 days left')
    expect(host.querySelector<HTMLElement>('[data-testid="details-link"]')?.dataset.invitation).toBe('i1')
  })

  it('has a name to show when the inviter is gone', async () => {
    await render({ inviter_name: undefined })
    expect(host.textContent).toContain('A memberinvited you to join')
  })

  it('says a spot opened up in a matched cluster, which has no details page', async () => {
    await render({ origin: 'queue', mode_label: 'March 14, 1996', cluster_name: 'Aurora', inviter_name: undefined })
    expect(host.textContent).toContain('March 14, 1996A spot opened up for you')
    expect(host.querySelector('[data-testid="details-link"]')).toBeNull()
  })

  it('accepts at once', async () => {
    await render()
    await press('Accept')
    expect(state.accept.mutate).toHaveBeenCalledWith('i1')
  })

  it('declines only after confirming, as a destructive action', async () => {
    await render()
    await press('Decline')
    expect(state.decline.mutate).not.toHaveBeenCalled()
    expect(dialog()?.dataset.tone).toBe('error')
    expect(dialog()?.textContent).toContain('You won’t be invited to Sunday Hikers again.')
    await press('Confirm decline')
    expect(state.decline.mutate).toHaveBeenCalledWith('i1', expect.anything())
  })

  it('keeps the invitation when the dialog is closed', async () => {
    await render()
    await press('Decline')
    await press('Keep invitation')
    expect(dialog()).toBeNull()
    expect(state.decline.mutate).not.toHaveBeenCalled()
  })

  it('keeps the dialog open while the decline is on its way', async () => {
    await render()
    await press('Decline')
    state.decline = { ...state.decline, isPending: true }
    await render()
    await press('Keep invitation')
    expect(dialog()).not.toBeNull()
  })

  it('shows why accepting failed', async () => {
    state.accept = { ...idle(), error: new Error('cluster_full') }
    await render()
    expect(host.textContent).toContain('This cluster is already full.')
  })

  it('cannot be answered twice once accepted', async () => {
    state.accept = { ...idle(), isSuccess: true }
    await render()
    await press('Decline')
    expect(dialog()).toBeNull()
    expect(button('Accept')).toBeUndefined()
  })
})
