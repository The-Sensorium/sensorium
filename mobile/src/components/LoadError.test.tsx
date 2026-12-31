// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { LoadError } from './LoadError'

vi.mock('react-native', () => import('../../test/stubs/react-native-dom'))
vi.mock('./ui', () => ({ Card: ({ children }: { children: ReactNode }) => <div>{children}</div> }))
vi.mock('../lib/use-theme', () => ({ useTheme: () => ({}) }))

afterEach(() => vi.unstubAllGlobals())

it('says what failed to load and retries', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const onRetry = vi.fn()
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<LoadError what="your clusters" onRetry={onRetry} />))
  expect(host.textContent).toContain('Couldn’t load your clusters. Please try again.')
  await act(async () => host.querySelector<HTMLElement>('[aria-label="Try loading your clusters again"]')!.click())
  expect(onRetry).toHaveBeenCalledOnce()
  await act(async () => root.unmount())
})
