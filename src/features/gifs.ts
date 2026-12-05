import { useInfiniteQuery, type InfiniteData } from '@tanstack/react-query'

const KLIPY_APP_KEY = import.meta.env.VITE_KLIPY_APP_KEY as string | undefined
const KLIPY_ENDPOINT =
  (import.meta.env.VITE_KLIPY_ENDPOINT as string | undefined) ?? 'https://api.klipy.com/api/v1'

export const gifSearchEnabled = Boolean(KLIPY_APP_KEY)

export interface Gif {
  id: string
  title: string
  /** The animated GIF source embedded into the message. */
  url: string
  /** A small animated preview for the picker grid. */
  thumb: string
  width: number
  height: number
}

interface KlipyMedia {
  url?: string
  width?: number
  height?: number
}

interface KlipyGif {
  id?: number | string
  slug?: string
  title?: string
  file?: {
    md?: { gif?: KlipyMedia; webp?: KlipyMedia }
    sm?: { gif?: KlipyMedia; webp?: KlipyMedia }
    hd?: { gif?: KlipyMedia }
  }
}

/** Release Android builds block cleartext HTTP while Expo Go allows it, so
 * KLIPY media over http:// loads in dev but not in the APK. Upgrade to
 * https (KLIPY serves it); already-https URLs pass through untouched. */
function https(url: string): string {
  return url.replace(/^http:/, 'https:')
}

/** Extract the fields the room needs from a Klipy API payload. Pure + testable. */
export function parseKlipyResults(payload: unknown): Gif[] {
  if (!payload || typeof payload !== 'object') return []
  const root = (payload as { data?: unknown }).data
  // Klipy returns { data: { data: [...] } }; accept a top-level array too.
  const items = Array.isArray(root) ? root : (root as { data?: unknown } | undefined)?.data
  if (!Array.isArray(items)) return []
  return items
    .map((raw): Gif | null => {
      const g = raw as KlipyGif
      const url = g.file?.md?.gif?.url ?? g.file?.hd?.gif?.url ?? g.file?.sm?.gif?.url
      const thumb = g.file?.sm?.webp?.url ?? g.file?.sm?.gif?.url ?? url
      if (!url || !thumb) return null
      const width = g.file?.md?.gif?.width ?? g.file?.sm?.gif?.width ?? 480
      const height = g.file?.md?.gif?.height ?? g.file?.sm?.gif?.height ?? 480
      return {
        id: g.slug ?? String(g.id),
        title: g.title ?? '',
        url: https(url),
        thumb: https(thumb),
        width,
        height,
      }
    })
    .filter((g): g is Gif => g !== null)
}

/** Whether KLIPY has a page after this payload (`data.has_next`). */
export function parseKlipyHasNext(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false
  const root = (payload as { data?: unknown }).data
  if (!root || typeof root !== 'object' || Array.isArray(root)) return false
  return (root as { has_next?: unknown }).has_next === true
}

export const GIF_PAGE_SIZE = 24
/** Paging stops here (144 GIFs). Pickers render every loaded tile, and a
 * stale infinite query refetches each loaded page in turn, so both stay
 * bounded. */
export const MAX_GIF_PAGES = 6

export interface GifPage {
  gifs: Gif[]
  page: number
  hasNext: boolean
}

/** Flatten loaded pages into one list. Trending can shift between page
 * requests, so a GIF may come back twice; keep its first position. */
export function flattenGifPages(data: InfiniteData<GifPage, number>): Gif[] {
  const seen = new Set<string>()
  const out: Gif[] = []
  for (const page of data.pages) {
    for (const gif of page.gifs) {
      if (seen.has(gif.id)) continue
      seen.add(gif.id)
      out.push(gif)
    }
  }
  return out
}

/** KLIPY pages are 1-based; stop once a page reports no successor or the
 * cap is reached. */
export function nextGifPage(last: GifPage): number | undefined {
  return last.hasNext && last.page < MAX_GIF_PAGES ? last.page + 1 : undefined
}

async function fetchKlipy(kind: 'search' | 'trending', query: string, page: number): Promise<GifPage> {
  const url = new URL(`${KLIPY_ENDPOINT}/${KLIPY_APP_KEY}/gifs/${kind}`)
  url.searchParams.set('per_page', String(GIF_PAGE_SIZE))
  url.searchParams.set('page', String(page))
  url.searchParams.set('content_filter', 'low')
  if (query) url.searchParams.set('q', query)
  const res = await fetch(url.toString())
  if (!res.ok) throw new Error('GIF search failed')
  const payload: unknown = await res.json()
  return { gifs: parseKlipyResults(payload), page, hasNext: parseKlipyHasNext(payload) }
}

/** Trending GIFs, shown in the picker before the user has typed a query.
 * Paged: `data` is every loaded page flattened; `fetchNextPage` loads more. */
export function useTrendingGifs(enabled = true) {
  return useInfiniteQuery({
    queryKey: ['gifs', 'trending'],
    enabled: enabled && gifSearchEnabled,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchKlipy('trending', '', pageParam),
    getNextPageParam: nextGifPage,
    select: flattenGifPages,
  })
}

/** Search GIFs; disabled until the query has a real term and a key is set.
 * Paged like `useTrendingGifs`. */
export function useSearchGifs(query: string) {
  const trimmed = query.trim()
  return useInfiniteQuery({
    queryKey: ['gifs', 'search', trimmed.toLowerCase()],
    enabled: trimmed.length > 0 && gifSearchEnabled,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchKlipy('search', trimmed, pageParam),
    getNextPageParam: nextGifPage,
    select: flattenGifPages,
  })
}