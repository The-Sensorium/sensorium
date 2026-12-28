// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MeetupBallot } from './MeetupBallot'

vi.mock('react-native', () => import('../../../test/stubs/react-native-dom'))
vi.mock('phosphor-react-native', () => ({ CheckIcon: () => null, MoonIcon: () => null, SunIcon: () => null }))
vi.mock('../Avatar', () => ({ Avatar: ({ name }: { name: string }) => <i data-avatar={name} /> }))
vi.mock('../../lib/use-theme', () => ({ useTheme: () => ({}) }))
vi.mock('../../lib/theme-choice', () => ({ useResolvedScheme: () => 'light' }))
vi.mock('../../lib/cluster-theme', () => ({ useClusterOnAccent: () => null }))

const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString()
const slot = (id: string, starts_at: string, vote_count: number) => ({ id, starts_at, ends_at: starts_at, vote_count })
const member = (id: string, display_name: string) => ({ id, display_name, avatar_url: null })

let root: Root
let host: HTMLElement
const onPick = vi.fn()
const render = (over: Partial<ComponentProps<typeof MeetupBallot>> = {}) =>
  act(async () =>
    root.render(
      <MeetupBallot
        state={{
          slots: [slot('a', at(29, 19), 2), slot('b', at(30, 16), 1), slot('c', at(31, 23), 0)],
          voters: [
            { slot_id: 'a', user_id: 'me' },
            { slot_id: 'a', user_id: 'u1' },
            { slot_id: 'b', user_id: 'left' },
          ],
          my_slot_id: 'a',
          quorum: 3,
        }}
        members={[member('me', 'Diya'), member('u1', 'Amelia')]}
        selfId="me"
        picked={null}
        onPick={onPick}
        {...over}
      />,
    ),
  )
const cards = () => [...host.querySelectorAll('button')]

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.clearAllMocks()
  host = document.createElement('div')
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
})

describe('MeetupBallot', () => {
  it('shows who voted, how close each time is, and what is late for the viewer', async () => {
    await render()
    const [a, b, c] = cards()
    expect(a!.textContent).toContain('1 more vote sets it')
    expect(a!.getAttribute('aria-label')).toContain('2 votes from you, Amelia')
    expect([...a!.querySelectorAll('[data-avatar]')].map((e) => e.getAttribute('data-avatar'))).toEqual(['Diya', 'Amelia'])
    expect(b!.textContent).toContain('2 more votes set it')
    expect(b!.querySelector('[data-avatar]')).toBeNull()
    expect(c!.textContent).toContain('Late for you')
    expect(c!.textContent).toContain('No votes yet')
  })

  it('picks another time, and goes back to the current vote when it is tapped', async () => {
    await render()
    await act(async () => cards()[1]!.click())
    expect(onPick).toHaveBeenLastCalledWith('b')
    await render({ picked: 'b' })
    expect(cards()[0]!.textContent).toContain('Your vote now')
    await act(async () => cards()[0]!.click())
    expect(onPick).toHaveBeenLastCalledWith(null)
  })

  it('cannot change the pick while a vote is being sent', async () => {
    await render({ picked: 'b', disabled: true })
    await act(async () => cards()[2]!.click())
    expect(onPick).not.toHaveBeenCalled()
  })
})
