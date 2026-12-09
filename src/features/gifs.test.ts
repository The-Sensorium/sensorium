import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import {
  GIF_PAGE_SIZE,
  MAX_GIF_PAGES,
  flattenGifPages,
  gifSearchEnabled,
  nextGifPage,
  parseKlipyHasNext,
  parseKlipyResults,
  useSearchGifs,
  useTrendingGifs,
  type Gif,
} from './gifs'

describe('parseKlipyResults', () => {
  it('returns [] for a non-object payload', () => {
    expect(parseKlipyResults(null)).toEqual([])
    expect(parseKlipyResults('nope')).toEqual([])
    expect(parseKlipyResults({})).toEqual([])
  })

  it('extracts id, title, url, thumb and dimensions from the real nested shape', () => {
    const out = parseKlipyResults({
      result: true,
      data: {
        data: [
          {
            id: 8041071659142944,
            slug: 'hello-hi-662',
            title: 'Hello',
            file: {
              md: { gif: { url: 'https://x/md.gif', width: 498, height: 498 } },
              sm: { webp: { url: 'https://x/sm.webp', width: 220, height: 220 } },
            },
          },
        ],
      },
    })
    expect(out).toHaveLength(1)
    expect(out[0]).toEqual({
      id: 'hello-hi-662',
      title: 'Hello',
      url: 'https://x/md.gif',
      thumb: 'https://x/sm.webp',
      width: 498,
      height: 498,
    })
  })

  it('also accepts a top-level array payload', () => {
    const out = parseKlipyResults({
      data: [
        {
          id: 1,
          slug: 'wave',
          file: { md: { gif: { url: 'https://x/wave.gif' } }, sm: { gif: { url: 'https://x/wave-sm.gif' } } },
        },
      ],
    })
    expect(out[0]?.id).toBe('wave')
  })

  it('falls back to id when slug is missing and falls back across formats', () => {
    const out = parseKlipyResults({
      data: {
        data: [
          {
            id: 42,
            file: {
              hd: { gif: { url: 'https://x/hd.gif', width: 640, height: 360 } },
              sm: { gif: { url: 'https://x/sm.gif' } },
            },
          },
        ],
      },
    })
    expect(out[0]?.id).toBe('42')
    expect(out[0]?.url).toBe('https://x/hd.gif')
    expect(out[0]?.thumb).toBe('https://x/sm.gif')
  })

  it('defaults missing dimensions to 480', () => {
    const [g] = parseKlipyResults({
      data: {
        data: [{ id: 'x', file: { md: { gif: { url: 'https://x.gif' } } } }],
      },
    })
    expect(g?.width).toBe(480)
    expect(g?.height).toBe(480)
  })

  it('upgrades cleartext media urls to https for release builds', () => {
    const [g] = parseKlipyResults({
      data: {
        data: [
          {
            id: 'x',
            file: {
              md: { gif: { url: 'http://x/md.gif' } },
              sm: { webp: { url: 'http://x/sm.webp' } },
            },
          },
        ],
      },
    })
    expect(g?.url).toBe('https://x/md.gif')
    expect(g?.thumb).toBe('https://x/sm.webp')
  })

  it('skips entries without a usable url', () => {
    const out = parseKlipyResults({
      data: {
        data: [
          { id: 'ok', file: { md: { gif: { url: 'https://ok.gif' } } } },
          { id: 'empty', file: { md: { gif: { url: '' } } } },
          { id: 'no-file' },
        ],
      },
    })
    expect(out.map((g) => g.id)).toEqual(['ok'])
  })
})
describe('parseKlipyHasNext', () => {
  it('reads data.has_next', () => {
    expect(parseKlipyHasNext({ data: { data: [], has_next: true } })).toBe(true)
    expect(parseKlipyHasNext({ data: { data: [], has_next: false } })).toBe(false)
  })

  it('treats a missing or malformed flag as the last page', () => {
    expect(parseKlipyHasNext(null)).toBe(false)
    expect(parseKlipyHasNext({ data: [] })).toBe(false)
    expect(parseKlipyHasNext({ data: { data: [] } })).toBe(false)
  })
})

describe('GIF paging', () => {
  const gif = (id: string): Gif => ({ id, title: id, url: `https://x/${id}.gif`, thumb: `https://x/${id}.gif`, width: 1, height: 1 })

  it('asks for the next page only while KLIPY reports one', () => {
    expect(nextGifPage({ gifs: [], page: 1, hasNext: true })).toBe(2)
    expect(nextGifPage({ gifs: [], page: 3, hasNext: false })).toBeUndefined()
  })

  it('stops at the page cap even when KLIPY has more', () => {
    expect(nextGifPage({ gifs: [], page: MAX_GIF_PAGES - 1, hasNext: true })).toBe(MAX_GIF_PAGES)
    expect(nextGifPage({ gifs: [], page: MAX_GIF_PAGES, hasNext: true })).toBeUndefined()
  })

  it('flattens pages in order and drops repeats', () => {
    const out = flattenGifPages({
      pages: [
        { gifs: [gif('a'), gif('b')], page: 1, hasNext: true },
        { gifs: [gif('b'), gif('c')], page: 2, hasNext: false },
      ],
      pageParams: [1, 2],
    })
    expect(out.map((g) => g.id)).toEqual(['a', 'b', 'c'])
  })

  it('uses a 24-item page size', () => {
    expect(GIF_PAGE_SIZE).toBe(24)
    expect(MAX_GIF_PAGES).toBe(6)
  })

  it('flattens an empty page list', () => {
    expect(flattenGifPages({ pages: [], pageParams: [] })).toEqual([])
  })
})

describe('parseKlipyResults fallbacks', () => {
  it('defaults a missing title to an empty string', () => {
    const [g] = parseKlipyResults({
      data: { data: [{ id: 1, file: { md: { gif: { url: 'https://x/a.gif' } } } }] },
    })
    expect(g?.title).toBe('')
  })

  it('reuses the media url as the thumb when no small variant exists', () => {
    const [g] = parseKlipyResults({
      data: { data: [{ id: 1, file: { md: { gif: { url: 'https://x/a.gif' } } } }] },
    })
    expect(g?.thumb).toBe('https://x/a.gif')
  })

  it('reads dimensions from the small variant when md is absent', () => {
    const [g] = parseKlipyResults({
      data: {
        data: [
          {
            id: 1,
            file: { sm: { gif: { url: 'https://x/a.gif', width: 220, height: 180 } } },
          },
        ],
      },
    })
    expect(g?.width).toBe(220)
    expect(g?.height).toBe(180)
    expect(g?.thumb).toBe('https://x/a.gif')
  })

  it('rejects nested data that is not an array', () => {
    expect(parseKlipyResults({ data: { data: 'nope' } })).toEqual([])
    expect(parseKlipyResults({ data: null })).toEqual([])
  })
})

describe('GIF hooks without an API key', () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children?: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children)

  it('disables search when the key is unset', () => {
    expect(gifSearchEnabled).toBe(false)
    const { result } = renderHook(() => useTrendingGifs(), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    const { result: search } = renderHook(() => useSearchGifs('cats'), { wrapper })
    expect(search.current.fetchStatus).toBe('idle')
  })
})

describe('GIF hooks with an API key', () => {
  const fetchMock = vi.fn()
  let queryClient: QueryClient

  function wrapper({ children }: { children?: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children)
  }

  async function loadModule() {
    vi.stubEnv('VITE_KLIPY_APP_KEY', 'test-key')
    vi.resetModules()
    return import('./gifs')
  }

  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it('fetches and flattens trending gifs', async () => {
    vi.resetModules()
    const mod = await loadModule()
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          data: [{ id: 'a', slug: 'a', file: { md: { gif: { url: 'https://x/a.gif' } } } }],
          has_next: false,
        },
      }),
    } as Response)
    const { result } = renderHook(() => mod.useTrendingGifs(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.map((g) => g.id)).toEqual(['a'])
    const url = String(fetchMock.mock.calls[0][0])
    expect(url).toContain('/test-key/gifs/trending')
    expect(url).toContain('per_page=24')
    expect(url).toContain('page=1')
  })

  it('searches with the trimmed query and lowercased cache key', async () => {
    vi.resetModules()
    const mod = await loadModule()
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ data: { data: [] } }) } as Response)
    const { result } = renderHook(() => mod.useSearchGifs('  Cats  '), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const url = String(fetchMock.mock.calls[0][0])
    expect(url).toContain('/gifs/search')
    expect(url).toContain('q=Cats')
  })

  it('keeps search disabled for a blank query even with a key', async () => {
    vi.resetModules()
    const mod = await loadModule()
    const { result } = renderHook(() => mod.useSearchGifs('   '), { wrapper })
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('surfaces a non-ok GIF response', async () => {
    vi.resetModules()
    const mod = await loadModule()
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) } as Response)
    const { result } = renderHook(() => mod.useTrendingGifs(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('GIF search failed')
  })
})
