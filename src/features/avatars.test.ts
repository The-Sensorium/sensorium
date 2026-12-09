import { describe, expect, it, vi, beforeEach } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requireSupabase } from '../lib/supabase'
import { makeSupabaseClient, initialMockResult, asError, type MockSupabaseResult } from '../test/supabase-client'
import {
  avatarFullFor,
  avatarStoragePath,
  deleteAvatarObject,
  deleteAvatarObjects,
  uploadAvatarPair,
  useAvatarFullUrl,
  useAvatarThumbUrl,
  useAvatarUrl,
} from './avatars'

vi.mock('../lib/supabase', () => ({ requireSupabase: vi.fn() }))

const requireSupabaseMock = vi.mocked(requireSupabase)

describe('avatarStoragePath', () => {
  it('returns null for empty values', () => {
    expect(avatarStoragePath(null)).toBeNull()
    expect(avatarStoragePath(undefined)).toBeNull()
    expect(avatarStoragePath('')).toBeNull()
  })

  it('extracts a real path from a signed URL (query stripped, encoding decoded)', () => {
    const url =
      'https://project.supabase.co/storage/v1/object/sign/avatars/abc%2Fphoto.webp?token=x'
    expect(avatarStoragePath(url)).toBe('abc/photo.webp')
  })

  it('does not decode a bare path', () => {
    expect(avatarStoragePath('abc/photo.webp')).toBe('abc/photo.webp')
  })

  it('passes bare paths through unchanged', () => {
    expect(avatarStoragePath('def/photo.webp')).toBe('def/photo.webp')
  })

  it('extracts the path when the avatars marker appears mid-string', () => {
    expect(avatarStoragePath('prefix/avatars/inside.webp')).toBe('inside.webp')
  })

  it('accepts variant file names with _full and _thumb suffixes', () => {
    expect(avatarStoragePath('u1/abc_full.webp')).toBe('u1/abc_full.webp')
    expect(avatarStoragePath('u1/abc_thumb.webp')).toBe('u1/abc_thumb.webp')
  })
})

describe('avatarFullFor', () => {
  it('derives the full path from a thumb path', () => {
    expect(avatarFullFor('u1/abc_thumb.webp')).toBe('u1/abc_full.webp')
  })

  it('returns the path itself when already the full variant', () => {
    expect(avatarFullFor('u1/abc_full.webp')).toBe('u1/abc_full.webp')
  })

  it('returns null for legacy single-file paths and empty values', () => {
    expect(avatarFullFor('u1/photo.webp')).toBeNull()
    expect(avatarFullFor(null)).toBeNull()
    expect(avatarFullFor(undefined)).toBeNull()
  })
})

describe('deleteAvatarObject', () => {
  beforeEach(() => {
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(
      makeSupabaseClient(initialMockResult()) as never,
    )
  })

  it('removes the avatar object given a bare path', async () => {
    await deleteAvatarObject('u1/a.png')
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from).toHaveBeenCalledWith('avatars')
    expect(c.storage.from('avatars').remove).toHaveBeenCalledWith(['u1/a.png'])
  })

  it('extracts the storage path from a signed URL before removing', async () => {
    await deleteAvatarObject(
      'https://project.supabase.co/storage/v1/object/sign/avatars/u1%2Fb.webp?token=x',
    )
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from('avatars').remove).toHaveBeenCalledWith(['u1/b.webp'])
  })

  it('no-ops without a path', async () => {
    await deleteAvatarObject(null)
    await deleteAvatarObject(undefined)
    await deleteAvatarObject('')
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })
})

describe('deleteAvatarObjects', () => {
  beforeEach(() => {
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(
      makeSupabaseClient(initialMockResult()) as never,
    )
  })

  it('removes both the full and thumb objects', async () => {
    await deleteAvatarObjects('u1/a_full.webp', 'u1/a_thumb.webp')
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from).toHaveBeenCalledWith('avatars')
    expect(c.storage.from('avatars').remove).toHaveBeenCalledWith(['u1/a_full.webp', 'u1/a_thumb.webp'])
  })

  it('dedupes GIF rows that share one path and tolerates nulls', async () => {
    await deleteAvatarObjects('u1/a.gif', 'u1/a.gif')
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from('avatars').remove).toHaveBeenCalledWith(['u1/a.gif'])
    requireSupabaseMock.mockClear()
    await deleteAvatarObjects(null, null)
    expect(requireSupabaseMock).not.toHaveBeenCalled()
  })
})

describe('uploadAvatarPair', () => {
  beforeEach(() => {
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(
      makeSupabaseClient(initialMockResult()) as never,
    )
  })

  it('uploads full and thumb under one id and returns both paths', async () => {
    const full = new File(['full'], 'photo_full.webp', { type: 'image/webp' })
    const thumb = new File(['thumb'], 'photo_thumb.webp', { type: 'image/webp' })
    const { fullPath, thumbPath } = await uploadAvatarPair('u1', full, thumb)
    expect(fullPath).toMatch(/^u1\/.+_full\.webp$/)
    expect(thumbPath).toMatch(/^u1\/.+_thumb\.webp$/)
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from('avatars').upload).toHaveBeenCalledTimes(2)
  })

  it('uploads once when both variants share one file', async () => {
    const gif = new File(['gif'], 'cat.gif', { type: 'image/gif' })
    const { fullPath, thumbPath } = await uploadAvatarPair('u1', gif, gif)
    expect(fullPath).toBe(thumbPath)
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from('avatars').upload).toHaveBeenCalledTimes(1)
  })
})

describe('avatarStoragePath sanitization edge cases', () => {
  it('rejects traversal, full urls, too many segments, and missing extensions', () => {
    expect(avatarStoragePath('u1/../photo.webp')).toBeNull()
    expect(avatarStoragePath('https://example.test/photo.webp')).toBeNull()
    expect(avatarStoragePath('u1/a/b/photo.webp')).toBeNull()
    expect(avatarStoragePath('u1/photo')).toBeNull()
    expect(avatarStoragePath('/avatars/..%2Fsecret.webp')).toBeNull()
  })

  it('accepts a single bare filename', () => {
    expect(avatarStoragePath('photo.webp')).toBe('photo.webp')
  })
})

describe('avatar deletion error paths', () => {
  beforeEach(() => {
    requireSupabaseMock.mockReset()
  })

  it('propagates a storage remove error', async () => {
    const ref = { value: asError('remove failed') }
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(ref) as never)
    await expect(deleteAvatarObject('u1/a.png')).rejects.toMatchObject({ message: 'remove failed' })
  })

  it('propagates a pair remove error', async () => {
    const ref = { value: asError('remove failed') }
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(ref) as never)
    await expect(deleteAvatarObjects('u1/a_full.png', 'u1/a_thumb.png')).rejects.toMatchObject({
      message: 'remove failed',
    })
  })
})

describe('uploadAvatarPair error and naming paths', () => {
  beforeEach(() => {
    requireSupabaseMock.mockReset()
  })

  it('throws the full upload error without touching the thumb', async () => {
    const ref = { value: asError('full failed') }
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(ref) as never)
    const full = new File(['full'], 'a.webp', { type: 'image/webp' })
    const thumb = new File(['thumb'], 'b.webp', { type: 'image/webp' })
    await expect(uploadAvatarPair('u1', full, thumb)).rejects.toMatchObject({ message: 'full failed' })
    const c = requireSupabaseMock.mock.results[0].value
    expect(c.storage.from('avatars').upload).toHaveBeenCalledTimes(1)
    expect(c.storage.from('avatars').remove).not.toHaveBeenCalled()
  })

  it('removes the full upload when the thumb upload fails', async () => {
    const ref = { value: { data: { path: 'ok' }, error: null } }
    const c = makeSupabaseClient(ref)
    requireSupabaseMock.mockReturnValue(c as never)
    const bucket = c.storage.from('avatars')
    vi.mocked(bucket.upload)
      .mockResolvedValueOnce({ data: { path: 'ok' }, error: null } as never)
      .mockResolvedValueOnce({ data: null, error: { message: 'thumb failed' } } as never)
    const full = new File(['full'], 'a.webp', { type: 'image/webp' })
    const thumb = new File(['thumb'], 'b.webp', { type: 'image/webp' })
    await expect(uploadAvatarPair('u1', full, thumb)).rejects.toMatchObject({ message: 'thumb failed' })
    expect(bucket.remove).toHaveBeenCalledTimes(1)
    const removed = vi.mocked(bucket.remove).mock.calls[0][0]
    expect(removed[0]).toMatch(/^u1\/.+_full\.webp$/)
  })

  it('sanitizes an unusual user id and falls back to webp extensions', async () => {
    const ref = { value: { data: { path: 'ok' }, error: null } }
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(ref) as never)
    const full = new File(['full'], 'full.', { type: 'image/webp' })
    const thumb = new File(['thumb'], 'thumb.', { type: 'image/webp' })
    const { fullPath, thumbPath } = await uploadAvatarPair('../../evil', full, thumb)
    expect(fullPath).toMatch(/^me\/.+_full\.webp$/)
    expect(thumbPath).toMatch(/^me\/.+_thumb\.webp$/)
  })

  it('treats same-name same-type files as one upload', async () => {
    requireSupabaseMock.mockReturnValue(makeSupabaseClient(initialMockResult()) as never)
    const first = new File(['x'], 'same.webp', { type: 'image/webp' })
    const second = new File(['x'], 'same.webp', { type: 'image/webp' })
    const { fullPath, thumbPath } = await uploadAvatarPair('u1', first, second)
    expect(fullPath).toBe(thumbPath)
  })
})

describe('avatar URL hooks', () => {
  let ref: { value: MockSupabaseResult }
  let client: SupabaseClient
  let queryClient: QueryClient

  function wrapper({ children }: { children?: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children)
  }

  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    ref = initialMockResult()
    client = makeSupabaseClient(ref)
    requireSupabaseMock.mockReset()
    requireSupabaseMock.mockReturnValue(client as never)
  })

  it('signs a bare avatar path', async () => {
    ref.value = { data: { signedUrl: 'https://cdn.test/a.webp?token=x' }, error: null }
    const { result } = renderHook(() => useAvatarUrl('u1/a.webp'), { wrapper })
    await waitFor(() => expect(result.current.data).toBe('https://cdn.test/a.webp?token=x'))
    expect(client.storage.from('avatars').createSignedUrl).toHaveBeenCalledWith('u1/a.webp', 3600)
  })

  it('does not query without a path', () => {
    renderHook(() => useAvatarUrl(null), { wrapper })
    expect(client.storage.from).not.toHaveBeenCalled()
  })

  it('falls back from the thumb to the full path', async () => {
    ref.value = { data: { signedUrl: 'https://cdn.test/full.webp' }, error: null }
    const { result } = renderHook(() => useAvatarThumbUrl(null, 'u1/a_full.webp'), { wrapper })
    await waitFor(() => expect(result.current.data).toBe('https://cdn.test/full.webp'))
    expect(client.storage.from('avatars').createSignedUrl).toHaveBeenCalledWith('u1/a_full.webp', 3600)
  })

  it('prefers the thumb path when present', async () => {
    ref.value = { data: { signedUrl: 'https://cdn.test/thumb.webp' }, error: null }
    renderHook(() => useAvatarThumbUrl('u1/a_thumb.webp', 'u1/a_full.webp'), { wrapper })
    await waitFor(() =>
      expect(client.storage.from('avatars').createSignedUrl).toHaveBeenCalledWith('u1/a_thumb.webp', 3600),
    )
  })

  it('respects the enabled flag on the full URL hook', () => {
    renderHook(() => useAvatarFullUrl('u1/a_full.webp', 'u1/a_thumb.webp', { enabled: false }), {
      wrapper,
    })
    expect(client.storage.from).not.toHaveBeenCalled()
  })

  it('falls back to the thumb for the full URL hook', async () => {
    ref.value = { data: { signedUrl: 'https://cdn.test/thumb.webp' }, error: null }
    renderHook(() => useAvatarFullUrl(null, 'u1/a_thumb.webp'), { wrapper })
    await waitFor(() =>
      expect(client.storage.from('avatars').createSignedUrl).toHaveBeenCalledWith('u1/a_thumb.webp', 3600),
    )
  })

  it('throws a storage error', async () => {
    ref.value = asError('signing failed')
    const { result } = renderHook(() => useAvatarUrl('u1/a.webp'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('signing failed')
  })

  it('throws when the signed URL is missing', async () => {
    ref.value = { data: {}, error: null }
    const { result } = renderHook(() => useAvatarUrl('u1/a.webp'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect((result.current.error as Error).message).toBe('No signed URL')
  })
})
