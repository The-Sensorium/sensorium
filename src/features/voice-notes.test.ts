import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import {
  claimVoicePlayback,
  releaseVoicePlayback,
  replyPreviewForMessage,
  stopActiveVoicePlayback,
  useSendVoiceNote,
  type VoiceDraft,
} from './voice-notes'

const clusterMocks = vi.hoisted(() => ({
  uploadVoiceNote: vi.fn(),
  deleteVoiceNote: vi.fn(),
  sendMessage: vi.fn(),
  useSendMessage: vi.fn(),
}))

vi.mock('./cluster', () => ({
  uploadVoiceNote: clusterMocks.uploadVoiceNote,
  deleteVoiceNote: clusterMocks.deleteVoiceNote,
  useSendMessage: clusterMocks.useSendMessage,
}))

describe('voice-notes previews', () => {
  it('labels voice replies with duration', () => {
    expect(
      replyPreviewForMessage({ content: null, image_url: null, audio_url: 'c/m.m4a', audio_duration_sec: 42 }),
    ).toBe('Voice note (0:42)')
  })

  it('keeps image and GIF previews first', () => {
    expect(replyPreviewForMessage({ content: 'gif:https://x', image_url: null })).toBe('GIF')
    expect(replyPreviewForMessage({ content: null, image_url: 'c/i.webp' })).toBe('Image')
  })
})

describe('voice playback coordinator', () => {
  it('pauses the previous claimant and releases on demand', () => {
    const first = vi.fn()
    const second = vi.fn()
    claimVoicePlayback(first)
    claimVoicePlayback(second)
    expect(first).toHaveBeenCalledTimes(1)
    expect(second).not.toHaveBeenCalled()
    releaseVoicePlayback(first)
    claimVoicePlayback(second)
    expect(first).toHaveBeenCalledTimes(1)
    stopActiveVoicePlayback()
    expect(second).toHaveBeenCalledTimes(1)
  })
})

describe('voice playback coordinator extra coverage', () => {
  it('does not pause the current player when it re-claims', () => {
    const self = vi.fn()
    claimVoicePlayback(self)
    claimVoicePlayback(self)
    expect(self).not.toHaveBeenCalled()
    stopActiveVoicePlayback()
  })

  it('ignores a release from a player that no longer holds focus', () => {
    const current = vi.fn()
    const stale = vi.fn()
    claimVoicePlayback(current)
    releaseVoicePlayback(stale)
    stopActiveVoicePlayback()
    expect(current).toHaveBeenCalledTimes(1)
  })

  it('is a no-op when nothing is playing', () => {
    stopActiveVoicePlayback()
    expect(true).toBe(true)
  })

  it('survives a stale player that throws while pausing', () => {
    const broken = vi.fn(() => {
      throw new Error('player gone')
    })
    const next = vi.fn()
    claimVoicePlayback(broken)
    expect(() => claimVoicePlayback(next)).not.toThrow()
    expect(broken).toHaveBeenCalledTimes(1)
    expect(() => stopActiveVoicePlayback()).not.toThrow()
    expect(next).toHaveBeenCalledTimes(1)
  })
})

describe('replyPreviewForMessage extra coverage', () => {
  it('falls back to the message content, then to a generic label', () => {
    expect(replyPreviewForMessage({ content: 'hello', image_url: null })).toBe('hello')
    expect(replyPreviewForMessage({ content: null, image_url: null })).toBe('message')
  })

  it('lets image and audio beats plain text but keeps GIF first', () => {
    expect(replyPreviewForMessage({ content: 'text', image_url: 'c/i.webp' })).toBe('Image')
    expect(replyPreviewForMessage({ content: 'text', image_url: null, audio_url: 'c/a.m4a' })).toBe(
      'Voice note (0:00)',
    )
    expect(
      replyPreviewForMessage({ content: 'gif:https://x', image_url: 'c/i.webp', audio_url: 'c/a.m4a' }),
    ).toBe('GIF')
  })
})

describe('useSendVoiceNote', () => {
  let queryClient: QueryClient

  function wrapper({ children }: { children?: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children)
  }

  const draft: VoiceDraft = {
    blob: new Blob(['audio'], { type: 'audio/mp4' }),
    mime: 'audio/mp4',
    ext: 'm4a',
    durationSec: 42.6,
    waveform: [0.1, 0.5],
  }

  beforeEach(() => {
    queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
    clusterMocks.uploadVoiceNote.mockReset()
    clusterMocks.deleteVoiceNote.mockReset()
    clusterMocks.sendMessage.mockReset()
    clusterMocks.useSendMessage.mockReset()
    clusterMocks.useSendMessage.mockReturnValue({ mutateAsync: clusterMocks.sendMessage })
    clusterMocks.uploadVoiceNote.mockResolvedValue('c/a.m4a')
    clusterMocks.deleteVoiceNote.mockResolvedValue(undefined)
  })

  it('uploads the draft, sends a voice message, and refreshes the room', async () => {
    clusterMocks.sendMessage.mockResolvedValue({ id: 'm1' })
    const spy = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useSendVoiceNote(), { wrapper })
    await result.current.mutateAsync({ clusterId: 'c1', draft, replyToId: 'r1' })

    expect(clusterMocks.uploadVoiceNote).toHaveBeenCalledWith('c1', draft.blob, 'audio/mp4', 'm4a')
    expect(clusterMocks.sendMessage).toHaveBeenCalledWith({
      clusterId: 'c1',
      content: null,
      replyToId: 'r1',
      voice: {
        audioUrl: 'c/a.m4a',
        audioDurationSec: 43,
        audioWaveform: [0.1, 0.5],
        audioMime: 'audio/mp4',
      },
    })
    expect(spy).toHaveBeenCalledWith({ queryKey: ['cluster-messages', 'c1'] })
  })

  it('omits the reply id when sending a top-level note', async () => {
    clusterMocks.sendMessage.mockResolvedValue({ id: 'm2' })
    const { result } = renderHook(() => useSendVoiceNote(), { wrapper })
    await result.current.mutateAsync({ clusterId: 'c1', draft })
    expect(clusterMocks.uploadVoiceNote).toHaveBeenCalledWith('c1', draft.blob, 'audio/mp4', 'm4a')
    expect(clusterMocks.sendMessage.mock.calls[0][0].replyToId).toBeUndefined()
  })

  it('deletes the uploaded file when sending fails', async () => {
    clusterMocks.sendMessage.mockRejectedValue(new Error('send failed'))
    const { result } = renderHook(() => useSendVoiceNote(), { wrapper })
    await expect(result.current.mutateAsync({ clusterId: 'c1', draft })).rejects.toThrow('send failed')
    expect(clusterMocks.deleteVoiceNote).toHaveBeenCalledWith('c/a.m4a')
  })

  it('does not send or clean up when the upload itself fails', async () => {
    clusterMocks.uploadVoiceNote.mockRejectedValue(new Error('upload failed'))
    const { result } = renderHook(() => useSendVoiceNote(), { wrapper })
    await expect(result.current.mutateAsync({ clusterId: 'c1', draft })).rejects.toThrow('upload failed')
    expect(clusterMocks.sendMessage).not.toHaveBeenCalled()
    expect(clusterMocks.deleteVoiceNote).not.toHaveBeenCalled()
  })

  it('keeps the original error when cleanup also fails', async () => {
    clusterMocks.sendMessage.mockRejectedValue(new Error('send failed'))
    clusterMocks.deleteVoiceNote.mockRejectedValue(new Error('cleanup failed'))
    const { result } = renderHook(() => useSendVoiceNote(), { wrapper })
    await expect(result.current.mutateAsync({ clusterId: 'c1', draft })).rejects.toThrow('send failed')
  })
})
