// @vitest-environment jsdom
import { act, type ComponentProps, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ActiveVoteCard } from './ActiveVoteCard'

vi.mock('react-native', () => import('../../../test/stubs/react-native-dom'))
vi.mock('phosphor-react-native', () => ({ CheckIcon: () => null, HourglassIcon: () => null }))
vi.mock('../CountdownTimer', () => ({ CountdownTimer: () => '1 day' }))
vi.mock('../ui', () => ({
  Card: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  PrimaryButton: (p: { title: string; loading: boolean; onPress: () => void }) => (
    <button disabled={p.loading} onClick={p.onPress}>{p.title}</button>
  ),
}))
vi.mock('../../lib/haptics', () => ({ successHaptic: vi.fn(), errorHaptic: vi.fn() }))
vi.mock('../../lib/use-theme', () => ({ useTheme: () => ({}) }))

let root: Root
let host: HTMLElement
const onVote = vi.fn<ComponentProps<typeof ActiveVoteCard>['onVote']>()
const render = (myChoice: string | null) =>
  act(async () =>
    root.render(
      <ActiveVoteCard
        vote={{ id: 'v1', type: 'replace_member', name_suggestion: null, closes_at: '' }}
        myChoice={myChoice}
        targetName="Diya"
        castCount={1}
        quorum={5}
        onVote={onVote}
      />,
    ),
  )
const button = (name: string) =>
  [...host.querySelectorAll('button')].find((el) => el.getAttribute('aria-label') === name || el.textContent === name)
const press = (name: string) => act(async () => button(name)!.click())

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  onVote.mockReset().mockResolvedValue()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

describe('ActiveVoteCard', () => {
  it('casts nothing until the picked answer is confirmed', async () => {
    await render(null)
    await press('Yes')
    await press('No')
    expect(onVote).not.toHaveBeenCalled()
    await press('Vote no')
    expect(onVote).toHaveBeenCalledExactlyOnceWith('v1', 'no')
  })

  it('lets a member change a vote already cast, but not recast the same one', async () => {
    await render('yes')
    await press('Yes, your current vote')
    expect(button('Vote yes')).toBeUndefined()
    await press('No')
    await press('Change vote to no')
    expect(onVote).toHaveBeenCalledExactlyOnceWith('v1', 'no')
  })

  it('keeps the pick and explains a failed vote', async () => {
    onVote.mockRejectedValue({ message: 'vote_not_available' })
    await render(null)
    await press('Yes')
    await press('Vote yes')
    expect(host.textContent).toContain('This vote has already closed.')
    expect(host.textContent).not.toContain('vote_not_available')
    expect(button('Vote yes')).toBeDefined()
  })
})
