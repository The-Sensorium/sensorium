// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ClusterMenu } from './ClusterMenu'

const nav = vi.hoisted(() => ({ pathname: '', navigate: vi.fn(), dismissTo: vi.fn() }))
vi.mock('react-native', async () => ({
  ...(await import('../../test/stubs/react-native-dom')),
  Modal: ({ visible, children }: { visible: boolean; children: ReactNode }) => (visible ? <div>{children}</div> : null),
}))
vi.mock('expo-router', () => ({ router: nav, usePathname: () => nav.pathname }))
vi.mock('phosphor-react-native', () => {
  const icon = () => null
  return { CalendarDotsIcon: icon, HouseIcon: icon, ListIcon: icon, MegaphoneIcon: icon, PaletteIcon: icon, ScalesIcon: icon, UsersIcon: icon }
})
vi.mock('./ChatIcon', () => ({ ChatIcon: () => null }))
vi.mock('./GearIcon', () => ({ GearIcon: () => null }))
vi.mock('../lib/use-theme', () => ({ useTheme: () => ({}) }))

let root: Root
let host: HTMLElement
async function choose(pathname: string, label: string) {
  nav.pathname = pathname
  await act(async () => root.render(<ClusterMenu clusterId="k" active="meetups" />))
  await act(async () => host.querySelector('button')!.click())
  const items = [...host.querySelectorAll('button')].filter((b) => b.textContent === label)
  await act(async () => items.at(-1)!.click())
}
const meetups = { pathname: '/cluster/[clusterId]/meetups', params: { clusterId: 'k' } }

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

describe('ClusterMenu', () => {
  it('only closes on the section that is already open', async () => {
    await choose('/cluster/k/meetups', 'Meetups')
    expect(nav.navigate).not.toHaveBeenCalled()
    expect(nav.dismissTo).not.toHaveBeenCalled()
  })

  it('returns to the section from one of its detail pages', async () => {
    await choose('/cluster/k/meetups/new', 'Meetups')
    expect(nav.dismissTo).toHaveBeenCalledWith(meetups)
  })

  it('opens another section', async () => {
    await choose('/cluster/k/meetups/new', 'Members')
    expect(nav.navigate).toHaveBeenCalledWith({ ...meetups, pathname: '/cluster/[clusterId]/members' })
  })
})
