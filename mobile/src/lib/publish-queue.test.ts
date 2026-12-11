import { onlineManager, QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PublishPostInput } from './post-publication'
import { discardPublication, PUBLISH_POST_KEY, startPublication, type PublishDeps } from './publish-queue'

const post: PublishPostInput = {
  draftId: 'd1',
  clusterId: 'c1',
  title: null,
  content: 'Hello',
  image: null,
  gifUrl: null,
}

let client: QueryClient

function makeDeps(send: PublishDeps['send'] = () => Promise.resolve()) {
  return { send: vi.fn(send), onSent: vi.fn(), onFailed: vi.fn() }
}

const attempts = () => client.getMutationCache().findAll({ mutationKey: PUBLISH_POST_KEY })

beforeEach(() => {
  client = new QueryClient()
  client.mount()
})

afterEach(() => {
  client.unmount()
  client.clear()
  onlineManager.setOnline(true)
})

describe('startPublication', () => {
  it('sends once when pressed twice', async () => {
    const deps = makeDeps()
    expect(startPublication(client, deps, post)).toBe(true)
    expect(startPublication(client, deps, post)).toBe(false)
    await vi.waitFor(() => expect(deps.onSent).toHaveBeenCalled())
    expect(deps.send).toHaveBeenCalledTimes(1)
  })

  it('keeps a failed post and replaces the attempt on retry', async () => {
    const deps = makeDeps(() => Promise.reject(new Error('nope')))
    startPublication(client, deps, post)
    await vi.waitFor(() => expect(deps.onFailed).toHaveBeenCalled())
    expect(attempts()).toHaveLength(1)
    expect(startPublication(client, deps, post)).toBe(true)
    expect(attempts()).toHaveLength(1)
  })
})

describe('old confirmations', () => {
  const second = { ...post, draftId: 'd2' }

  it('are dropped when another post starts', async () => {
    const deps = makeDeps()
    startPublication(client, deps, post)
    await vi.waitFor(() => expect(attempts()[0]!.state.status).toBe('success'))
    startPublication(client, deps, second)
    expect(attempts().map((m) => m.state.variables)).toEqual([second])
  })

  it('are not kept for a post that finishes behind a newer one', async () => {
    let finishFirst = () => {}
    const deps = makeDeps((input) =>
      input.draftId === 'd1' ? new Promise<void>((resolve) => (finishFirst = resolve)) : Promise.resolve(),
    )
    startPublication(client, deps, post)
    await vi.waitFor(() => expect(deps.send).toHaveBeenCalledTimes(1))
    startPublication(client, deps, second)
    await vi.waitFor(() => expect(deps.onSent).toHaveBeenCalledTimes(1))
    finishFirst()
    await vi.waitFor(() => expect(attempts().map((m) => m.state.variables)).toEqual([second]))
  })
})

describe('discardPublication', () => {
  it('never sends a post discarded while waiting for a connection', async () => {
    const deps = makeDeps()
    onlineManager.setOnline(false)
    startPublication(client, deps, post)
    await new Promise((resolve) => setTimeout(resolve))

    expect(discardPublication(client, post)).toBe(true)
    onlineManager.setOnline(true)
    await client.resumePausedMutations()
    expect(deps.send).not.toHaveBeenCalled()
    expect(attempts()).toHaveLength(0)
  })

  it('leaves a post that is already on its way', () => {
    const deps = makeDeps(() => new Promise<void>(() => undefined))
    startPublication(client, deps, post)
    expect(discardPublication(client, post)).toBe(false)
    expect(attempts()).toHaveLength(1)
  })
})
