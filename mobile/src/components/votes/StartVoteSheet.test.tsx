// @vitest-environment jsdom
import { act, type ReactElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RenameClusterSheet, ReplaceMemberSheet } from './StartVoteSheet'

const state = vi.hoisted(() => ({
  replace: vi.fn(),
  rename: vi.fn(),
  type: (_text: string) => {},
  maxLength: 0,
  focused: true,
  closeDisabled: false as boolean | undefined,
  alert: vi.fn(),
}))

vi.mock('react-native', async () => ({
  ...(await import('../../../test/stubs/react-native-dom')),
  Alert: { alert: state.alert },
  ScrollView: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TextInput: (p: { onChangeText: (text: string) => void; maxLength: number }) => {
    state.type = p.onChangeText
    state.maxLength = p.maxLength
    return null
  },
}))
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react')
  return {
    useFocusEffect: (effect: () => void) => {
      const { focused } = state
      useEffect(() => {
        if (focused) effect()
      }, [effect, focused])
    },
  }
})
vi.mock('../../auth-context', () => ({ useAuth: () => ({ state: 'signedIn', userId: 'me' }) }))
vi.mock('../../features/matching', () => ({
  useClusterMembers: () => ({
    isPending: false,
    isError: false,
    data: [{ id: 'me', display_name: 'Me' }, { id: 'u1', display_name: 'Diya' }],
  }),
}))
vi.mock('../../features/votes', () => ({
  useStartReplaceVote: () => ({ isPending: false, mutateAsync: state.replace }),
  useStartNameVote: () => ({ isPending: false, mutateAsync: state.rename }),
}))
vi.mock('../Avatar', () => ({ Avatar: () => null }))
vi.mock('../FormSheet', () => ({
  FormSheet: ({ children, closeDisabled }: { children: ReactNode; closeDisabled?: boolean }) => {
    state.closeDisabled = closeDisabled
    return <div data-testid="sheet">{children}</div>
  },
  SheetFooter: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
vi.mock('../ui', () => ({
  LoadingView: () => null,
  PrimaryButton: (p: { title: string; loading: boolean; disabled: boolean; onPress: () => void }) => (
    <button aria-label={p.title} disabled={p.disabled || p.loading} onClick={p.onPress} />
  ),
}))
vi.mock('../../lib/haptics', () => ({ successHaptic: vi.fn(), errorHaptic: vi.fn() }))
vi.mock('../../lib/use-theme', () => ({ useTheme: () => ({}) }))

let root: Root
let host: HTMLElement
const onClose = vi.fn()
const render = (sheet: ReactElement) => act(async () => root.render(sheet))
const button = (name: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)
const press = (name: string) => act(async () => button(name)!.click())
const type = (text: string) => act(async () => state.type(text))

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  onClose.mockReset()
  state.focused = true
  state.alert.mockReset()
  state.replace.mockReset().mockResolvedValue('v1')
  state.rename.mockReset().mockResolvedValue('v1')
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

describe('ReplaceMemberSheet', () => {
  it('starts only once another member is picked, then closes', async () => {
    await render(<ReplaceMemberSheet clusterId="c1" onClose={onClose} />)
    expect(button('Me')).toBeNull()
    expect(button('Start replacement vote')!.disabled).toBe(true)
    await press('Diya')
    await press('Start replacement vote')
    expect(state.replace).toHaveBeenCalledExactlyOnceWith('u1')
    expect(onClose).toHaveBeenCalledOnce()
  })
})

describe('RenameClusterSheet', () => {
  it('needs a name that is not just spaces and sends it trimmed', async () => {
    await render(<RenameClusterSheet clusterId="c1" onClose={onClose} />)
    expect(state.maxLength).toBe(50)
    await type('   ')
    expect(button('Start name vote')!.disabled).toBe(true)
    await type(' Night Owls ')
    await press('Start name vote')
    expect(state.rename).toHaveBeenCalledExactlyOnceWith('Night Owls')
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('never closes another screen once the sheet itself is gone', async () => {
    let finish = () => {}
    state.rename.mockReturnValue(new Promise<void>((resolve) => { finish = resolve }))
    await render(<RenameClusterSheet clusterId="c1" onClose={onClose} />)
    await type('Night Owls')
    await press('Start name vote')
    await render(<div />)
    await act(async () => finish())
    expect(onClose).not.toHaveBeenCalled()
  })

  it('can be closed while a request hangs, and then reports a failure in an alert', async () => {
    let fail = () => {}
    state.rename.mockReturnValue(new Promise((_, reject) => { fail = () => reject({ message: 'rate_limited' }) }))
    await render(<RenameClusterSheet clusterId="c1" onClose={onClose} />)
    await type('Night Owls')
    await press('Start name vote')
    expect(state.closeDisabled).toBeFalsy()
    await render(<div />)
    await act(async () => fail())
    expect(state.alert).toHaveBeenCalledExactlyOnceWith('Vote not started', expect.stringContaining('wait a bit'))
  })

  it('waits to close until it is the screen in front', async () => {
    state.focused = false
    await render(<RenameClusterSheet clusterId="c1" onClose={onClose} />)
    await type('Night Owls')
    await press('Start name vote')
    expect(onClose).not.toHaveBeenCalled()
    expect(button('Start name vote')!.disabled).toBe(true)
    state.focused = true
    await render(<RenameClusterSheet clusterId="c1" onClose={onClose} />)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('stays open and explains a failure inside the sheet', async () => {
    state.rename.mockRejectedValue({ message: 'rate_limited' })
    await render(<RenameClusterSheet clusterId="c1" onClose={onClose} />)
    await type('Night Owls')
    await press('Start name vote')
    expect(onClose).not.toHaveBeenCalled()
    expect(host.querySelector('[data-testid="sheet"]')!.textContent).toContain('wait a bit')
  })
})
