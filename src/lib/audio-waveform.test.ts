import { describe, expect, it } from 'vitest'
import { decodeStoredWaveform, normalizePeaks, peaksFromAnalyserByteData } from './audio-waveform'

describe('audio-waveform', () => {
  it('downsamples peaks to the requested bar count', () => {
    const peaks = normalizePeaks([0, 0.5, 1, 0.25], 2)
    expect(peaks).toHaveLength(2)
    expect(peaks[0]).toBeGreaterThan(0)
    expect(peaks[1]).toBeGreaterThan(0)
  })

  it('decodes stored arrays and rejects junk', () => {
    expect(decodeStoredWaveform([0.1, 0.5, 0.9], 3)).toHaveLength(3)
    expect(decodeStoredWaveform('nope')).toBeNull()
    expect(decodeStoredWaveform([])).toBeNull()
    expect(decodeStoredWaveform([0.2, 'x', null], 2)).toHaveLength(2)
  })

  it('derives a peak from analyser bytes', () => {
    expect(peaksFromAnalyserByteData([128, 128, 128])).toBeGreaterThanOrEqual(0)
    expect(peaksFromAnalyserByteData([255, 128, 0])).toBeGreaterThan(0.5)
  })
})

describe('normalizePeaks boundaries', () => {
  it('returns an empty list for no input or a non-positive bar count', () => {
    expect(normalizePeaks([])).toEqual([])
    expect(normalizePeaks([0.5], 0)).toEqual([])
    expect(normalizePeaks([0.5], -3)).toEqual([])
  })

  it('clamps every value into the visible range when lengths match', () => {
    expect(normalizePeaks([0, -2, 5], 3)).toEqual([0.02, 0.02, 1])
  })

  it('clamps non-finite buckets to zero', () => {
    expect(normalizePeaks([Number.NaN], 1)).toEqual([0])
    expect(normalizePeaks([Number.POSITIVE_INFINITY], 1)).toEqual([0])
  })

  it('takes the magnitude of the loudest sample in each bucket', () => {
    expect(normalizePeaks([-0.8, 0.2], 1)).toEqual([0.8])
    expect(normalizePeaks([-0.9, 0.3, 0.4, 0.1], 2)).toEqual([0.9, 0.4])
  })

  it('upsamples a short input across every bar', () => {
    const out = normalizePeaks([0.5], 3)
    expect(out).toHaveLength(3)
    expect(out.every((p) => p === 0.5)).toBe(true)
  })
})

describe('decodeStoredWaveform boundaries', () => {
  it('returns null for non-arrays and arrays with no finite numbers', () => {
    expect(decodeStoredWaveform(undefined)).toBeNull()
    expect(decodeStoredWaveform({ 0: 1 })).toBeNull()
    expect(decodeStoredWaveform([Number.NaN, Number.POSITIVE_INFINITY, 'x'])).toBeNull()
  })

  it('filters non-finite entries and normalizes the rest', () => {
    const out = decodeStoredWaveform([0.4, Number.NaN, 0.8, Number.NEGATIVE_INFINITY], 2)
    expect(out).toEqual([0.4, 0.8])
  })

  it('honors the requested bar count', () => {
    expect(decodeStoredWaveform([0.1, 0.2, 0.3, 0.4], 1)).toHaveLength(1)
    expect(decodeStoredWaveform([0.1, 0.2], 10)).toHaveLength(10)
  })
})

describe('peaksFromAnalyserByteData boundaries', () => {
  it('reports the floor peak for silence and empty data', () => {
    expect(peaksFromAnalyserByteData([])).toBe(0.02)
    expect(peaksFromAnalyserByteData([128, 128])).toBe(0.02)
  })

  it('treats missing samples as silence', () => {
    expect(peaksFromAnalyserByteData([undefined] as unknown as number[])).toBe(0.02)
  })

  it('clamps full-scale bytes to one', () => {
    expect(peaksFromAnalyserByteData([0, 255])).toBe(1)
  })
})
