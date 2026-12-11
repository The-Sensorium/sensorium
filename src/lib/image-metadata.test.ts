import { describe, expect, it } from 'vitest'
import { stripImageMetadata } from './image-metadata'

function bytes(...values: number[]): Uint8Array {
  return new Uint8Array(values)
}

function ascii(text: string): number[] {
  return [...text].map((c) => c.charCodeAt(0))
}

function contains(haystack: Uint8Array, needle: readonly number[]): boolean {
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer
    }
    return true
  }
  return false
}

function pngChunk(type: string, data: number[]): number[] {
  const length = data.length
  return [
    (length >>> 24) & 0xff,
    (length >>> 16) & 0xff,
    (length >>> 8) & 0xff,
    length & 0xff,
    ...ascii(type),
    ...data,
    0,
    0,
    0,
    0,
  ]
}

function webpChunk(type: string, data: number[]): number[] {
  const length = data.length
  return [
    ...ascii(type),
    length & 0xff,
    (length >>> 8) & 0xff,
    (length >>> 16) & 0xff,
    (length >>> 24) & 0xff,
    ...data,
    ...(length % 2 === 1 ? [0] : []),
  ]
}

describe('stripImageMetadata', () => {
  describe('JPEG', () => {
    function jpeg(): Uint8Array {
      return bytes(
        0xff, 0xd8, // SOI
        0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, // APP0 (keep)
        0xff, 0xe1, 0x00, 0x06, 0x45, 0x78, 0x69, 0x66, // APP1 EXIF (drop)
        0xff, 0xfe, 0x00, 0x04, 0x00, 0x00, // COM (drop)
        0xff, 0xda, 0x01, 0x02, 0x03, // SOS + entropy data (keep)
        0xff, 0xd9, // EOI
      )
    }

    it('drops APP1 and COM while keeping the scan data', () => {
      const input = jpeg()
      const out = stripImageMetadata(input)
      expect(out.length).toBeLessThan(input.length)
      expect(contains(out, [0xff, 0xe0])).toBe(true)
      expect(contains(out, [0xff, 0xe1])).toBe(false)
      expect(contains(out, [0xff, 0xfe])).toBe(false)
      expect(contains(out, [0xff, 0xda, 0x01, 0x02, 0x03])).toBe(true)
      expect(contains(out, [0xff, 0xd9])).toBe(true)
    })

    it('returns the original when there is no metadata', () => {
      const input = bytes(0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xda, 0x01, 0xff, 0xd9)
      expect(stripImageMetadata(input)).toBe(input)
    })

    it('returns malformed input untouched', () => {
      const input = bytes(0xff, 0xd8, 0xff, 0xe1, 0x00, 0xff)
      expect(stripImageMetadata(input)).toBe(input)
    })

    function exifPayload(orientation: number, extra: number[] = []): number[] {
      return [
        0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
        0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, // little-endian, IFD0 at 8
        0x01, 0x00, // one entry
        0x12, 0x01, // tag 0x0112
        0x03, 0x00, // type SHORT
        0x01, 0x00, 0x00, 0x00, // count 1
        orientation, 0x00, 0x00, 0x00, // value
        0x00, 0x00, 0x00, 0x00, // next IFD
        ...extra,
      ]
    }

    function app1(payload: number[]): number[] {
      const length = payload.length + 2
      return [0xff, 0xe1, (length >> 8) & 0xff, length & 0xff, ...payload]
    }

    function jpegWith(segments: number[]): Uint8Array {
      return new Uint8Array([0xff, 0xd8, ...segments, 0xff, 0xda, 0x01, 0xff, 0xd9])
    }

    it('keeps a minimal orientation tag and drops the rest of EXIF', () => {
      const input = jpegWith(app1(exifPayload(6, ascii('GPSLATITUDE'))))
      const out = stripImageMetadata(input)

      expect(contains(out, ascii('GPSLATITUDE'))).toBe(false)
      expect(contains(out, app1(exifPayload(6)))).toBe(true)
    })

    it('drops APP1 entirely when orientation is normal', () => {
      const out = stripImageMetadata(jpegWith(app1(exifPayload(1, ascii('GPS')))))
      expect(contains(out, [0xff, 0xe1])).toBe(false)
    })

    it('reads a big-endian orientation tag', () => {
      const be = [
        0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
        0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08,
        0x00, 0x01,
        0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x08, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00,
      ]
      const out = stripImageMetadata(jpegWith(app1(be)))
      expect(contains(out, app1(exifPayload(8)))).toBe(true)
    })
  })

  describe('PNG', () => {
    function png(picture: number[]): Uint8Array {
      return new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        ...pngChunk('IHDR', [1, 2, 3, 4]),
        ...pngChunk('eXIf', [0x45, 0x78, 0x69, 0x66]),
        ...pngChunk('tEXt', ascii('Author\0Someone')),
        ...pngChunk('IDAT', picture),
        ...pngChunk('IEND', []),
      ])
    }

    it('drops eXIf and tEXt but keeps the image chunks', () => {
      const picture = [9, 8, 7, 6]
      const out = stripImageMetadata(png(picture))
      expect(contains(out, ascii('eXIf'))).toBe(false)
      expect(contains(out, ascii('tEXt'))).toBe(false)
      expect(contains(out, ascii('IDAT'))).toBe(true)
      expect(contains(out, ascii('IHDR'))).toBe(true)
      expect(contains(out, ascii('IEND'))).toBe(true)
      expect(contains(out, picture)).toBe(true)
    })

    it('returns the original when there is no metadata', () => {
      const input = new Uint8Array([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
        ...pngChunk('IHDR', [1, 2, 3, 4]),
        ...pngChunk('IDAT', [5, 6]),
        ...pngChunk('IEND', []),
      ])
      expect(stripImageMetadata(input)).toBe(input)
    })
  })

  describe('WebP', () => {
    function webp(): Uint8Array {
      const body = [
        ...webpChunk('VP8X', [0x08 | 0x04, 0, 0, 0, 9, 0, 0, 9, 0, 0]),
        ...webpChunk('EXIF', [1, 2, 3, 4]),
        ...webpChunk('XMP ', [5, 6, 7, 8]),
        ...webpChunk('VP8 ', [9, 9, 9, 9]),
      ]
      return new Uint8Array([
        ...ascii('RIFF'),
        (body.length + 4) & 0xff,
        ((body.length + 4) >>> 8) & 0xff,
        ((body.length + 4) >>> 16) & 0xff,
        ((body.length + 4) >>> 24) & 0xff,
        ...ascii('WEBP'),
        ...body,
      ])
    }

    function u32le(input: Uint8Array, offset: number): number {
      return (
        (input[offset]! |
          (input[offset + 1]! << 8) |
          (input[offset + 2]! << 16) |
          (input[offset + 3]! << 24)) >>>
        0
      )
    }

    it('drops EXIF and XMP chunks, clears the VP8X flags, and fixes the RIFF size', () => {
      const out = stripImageMetadata(webp())
      expect(contains(out, ascii('EXIF'))).toBe(false)
      expect(contains(out, ascii('XMP '))).toBe(false)
      expect(contains(out, ascii('VP8 '))).toBe(true)
      expect(u32le(out, 4)).toBe(out.length - 8)
      // VP8X data starts right after its fourcc + size.
      expect(out[20]).toBe(0x00)
    })

    it('returns the original when there is no metadata', () => {
      const body = webpChunk('VP8 ', [1, 2, 3, 4])
      const input = new Uint8Array([
        ...ascii('RIFF'),
        (body.length + 4) & 0xff,
        0,
        0,
        0,
        ...ascii('WEBP'),
        ...body,
      ])
      expect(stripImageMetadata(input)).toBe(input)
    })
  })

  it('returns GIF and unknown formats untouched', () => {
    const gif = bytes(...ascii('GIF89a'), 1, 2, 3)
    expect(stripImageMetadata(gif)).toBe(gif)
    const unknown = bytes(0x00, 0x01, 0x02, 0x03)
    expect(stripImageMetadata(unknown)).toBe(unknown)
  })
})
