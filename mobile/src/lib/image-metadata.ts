/**
 * Lossless image metadata stripping.
 *
 * User photos can carry EXIF GPS coordinates, camera serials, and XMP edit
 * history. Re-encoding to drop them costs quality, so this walks the container
 * and removes only the metadata segments, leaving pixel data byte-for-byte
 * intact:
 *
 * - JPEG: APP1 (EXIF and XMP both live there) and COM comment segments. A
 *   minimal APP1 carrying only the orientation tag is kept so camera photos
 *   that rely on it do not upload rotated.
 * - PNG: eXIf, tEXt, zTXt, iTXt, and tIME chunks.
 * - WebP: EXIF and XMP chunks, plus the matching VP8X feature flags.
 *
 * GIF carries no location metadata and is returned untouched. PNG and WebP
 * orientation tags are dropped with the rest of their metadata; camera photos
 * are JPEG, where orientation is preserved. Unknown or malformed input is
 * returned untouched so a parser bug can never corrupt an upload. The function
 * returns the original reference when there is nothing to remove, which lets
 * callers skip re-wrapping the file.
 */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const PNG_DROP_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME'])

function hasSignature(bytes: Uint8Array, signature: readonly number[]): boolean {
  if (bytes.length < signature.length) return false
  for (let i = 0; i < signature.length; i++) {
    if (bytes[i] !== signature[i]) return false
  }
  return true
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false
  }
  return true
}

function fourccAt(bytes: Uint8Array, offset: number): string {
  if (bytes.length < offset + 4) return ''
  return String.fromCharCode(bytes[offset]!, bytes[offset + 1]!, bytes[offset + 2]!, bytes[offset + 3]!)
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  let total = 0
  for (const part of parts) total += part.length
  const out = new Uint8Array(total)
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

function readU16(bytes: Uint8Array, offset: number, little: boolean): number {
  return little
    ? bytes[offset]! | (bytes[offset + 1]! << 8)
    : (bytes[offset]! << 8) | bytes[offset + 1]!
}

function readU32(bytes: Uint8Array, offset: number, little: boolean): number {
  return little
    ? (bytes[offset]! |
        (bytes[offset + 1]! << 8) |
        (bytes[offset + 2]! << 16) |
        (bytes[offset + 3]! << 24)) >>>
        0
    : ((bytes[offset]! << 24) |
        (bytes[offset + 1]! << 16) |
        (bytes[offset + 2]! << 8) |
        bytes[offset + 3]!) >>>
        0
}

/**
 * EXIF Orientation (tag 0x0112) from a JPEG APP1 payload, or null when absent.
 * Orientation is not sensitive, and dropping it rotates phone photos that rely
 * on it, so the stripper keeps a minimal copy instead of discarding it.
 */
function jpegOrientation(payload: Uint8Array): number | null {
  if (payload.length < 14 || !asciiAt(payload, 0, 'Exif')) return null
  const tiff = 6
  const little = payload[tiff] === 0x49 && payload[tiff + 1] === 0x49
  const big = payload[tiff] === 0x4d && payload[tiff + 1] === 0x4d
  if (!little && !big) return null
  if (readU16(payload, tiff + 2, little) !== 0x2a) return null

  const ifd = tiff + readU32(payload, tiff + 4, little)
  if (ifd + 2 > payload.length) return null
  const count = readU16(payload, ifd, little)
  for (let n = 0; n < count; n++) {
    const entry = ifd + 2 + n * 12
    if (entry + 12 > payload.length) return null
    if (readU16(payload, entry, little) !== 0x0112) continue
    const type = readU16(payload, entry + 2, little)
    const valueCount = readU32(payload, entry + 4, little)
    if (type !== 3 || valueCount < 1) return null
    const value = readU16(payload, entry + 8, little)
    return value >= 1 && value <= 8 ? value : null
  }
  return null
}

/** A minimal valid EXIF APP1 that carries only the orientation tag. */
function orientationApp1(orientation: number): Uint8Array {
  const payload = new Uint8Array([
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
    0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, // little-endian, IFD0 at 8
    0x01, 0x00, // one entry
    0x12, 0x01, // tag 0x0112
    0x03, 0x00, // type SHORT
    0x01, 0x00, 0x00, 0x00, // count 1
    orientation & 0xff, 0x00, 0x00, 0x00, // value
    0x00, 0x00, 0x00, 0x00, // next IFD
  ])
  const length = payload.length + 2
  return new Uint8Array([0xff, 0xe1, (length >> 8) & 0xff, length & 0xff, ...payload])
}

/** Returns the stripped bytes, or null when nothing was removed. */
function stripJpeg(bytes: Uint8Array): Uint8Array | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null

  const parts: Uint8Array[] = [bytes.subarray(0, 2)]
  let dropped = false
  let orientation: number | null = null
  let i = 2

  while (i + 1 < bytes.length) {
    if (bytes[i] !== 0xff) return null
    let marker = bytes[i + 1]!
    while (marker === 0xff && i + 1 < bytes.length) {
      i += 1
      marker = bytes[i + 1]!
    }

    // Standalone markers (SOI, TEM, RSTn) have no length field.
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(bytes.subarray(i, i + 2))
      i += 2
      continue
    }

    // SOS starts the entropy-coded data: copy the rest verbatim.
    if (marker === 0xda || marker === 0xd9) {
      parts.push(bytes.subarray(i))
      return dropped ? concat(parts) : null
    }

    if (i + 3 >= bytes.length) return null
    const length = (bytes[i + 2]! << 8) | bytes[i + 3]!
    if (length < 2 || i + 2 + length > bytes.length) return null

    if (marker === 0xe1) {
      dropped = true
      if (orientation === null) {
        const payload = bytes.subarray(i + 4, i + 2 + length)
        const value = jpegOrientation(payload)
        if (value !== null && value !== 1) {
          orientation = value
          parts.push(orientationApp1(value))
        }
      }
    } else if (marker === 0xfe) {
      dropped = true
    } else {
      parts.push(bytes.subarray(i, i + 2 + length))
    }
    i += 2 + length
  }

  if (i < bytes.length) parts.push(bytes.subarray(i))
  return dropped ? concat(parts) : null
}

/** Returns the stripped bytes, or null when nothing was removed. */
function stripPng(bytes: Uint8Array): Uint8Array | null {
  if (!hasSignature(bytes, PNG_SIGNATURE)) return null

  const parts: Uint8Array[] = [bytes.subarray(0, PNG_SIGNATURE.length)]
  let dropped = false
  let i = PNG_SIGNATURE.length
  let sawEnd = false

  while (i + 12 <= bytes.length) {
    const length =
      ((bytes[i]! << 24) | (bytes[i + 1]! << 16) | (bytes[i + 2]! << 8) | bytes[i + 3]!) >>> 0
    const type = fourccAt(bytes, i + 4)
    const total = 12 + length
    if (type === '' || i + total > bytes.length) return null
    if (PNG_DROP_CHUNKS.has(type)) {
      dropped = true
    } else {
      parts.push(bytes.subarray(i, i + total))
    }
    i += total
    if (type === 'IEND') {
      sawEnd = true
      break
    }
  }

  if (!sawEnd) return null
  if (i < bytes.length) parts.push(bytes.subarray(i))
  return dropped ? concat(parts) : null
}

function readU32Le(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16) | (bytes[offset + 3]! << 24)) >>> 0
  )
}

function writeU32Le(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = value & 0xff
  bytes[offset + 1] = (value >>> 8) & 0xff
  bytes[offset + 2] = (value >>> 16) & 0xff
  bytes[offset + 3] = (value >>> 24) & 0xff
}

/** VP8X feature bits: EXIF (0x08) and XMP (0x04). */
const WEBP_VP8X_EXIF = 0x08
const WEBP_VP8X_XMP = 0x04

/** Returns the stripped bytes, or null when nothing was removed. */
function stripWebp(bytes: Uint8Array): Uint8Array | null {
  if (!asciiAt(bytes, 0, 'RIFF') || !asciiAt(bytes, 8, 'WEBP')) return null

  const chunks: Uint8Array[] = []
  let changed = false
  let i = 12

  while (i + 8 <= bytes.length) {
    const type = fourccAt(bytes, i)
    const size = readU32Le(bytes, i + 4)
    const total = 8 + size + (size & 1)
    if (type === '' || i + total > bytes.length) return null
    if (type === 'EXIF' || type === 'XMP ') {
      changed = true
    } else {
      chunks.push(bytes.subarray(i, i + total))
    }
    i += total
  }

  if (!changed) return null

  const body = concat(chunks)
  // Clear the VP8X flags that advertised the chunks we just removed.
  for (let p = 0; p + 12 <= body.length; ) {
    const type = fourccAt(body, p)
    const size = readU32Le(body, p + 4)
    if (type === '') return null
    if (type === 'VP8X' && size >= 1) {
      body[p + 8] = body[p + 8]! & ~(WEBP_VP8X_EXIF | WEBP_VP8X_XMP)
    }
    p += 8 + size + (size & 1)
  }

  const out = new Uint8Array(12 + body.length)
  out.set([0x52, 0x49, 0x46, 0x46], 0) // "RIFF"
  writeU32Le(out, 4, 4 + body.length)
  out.set([0x57, 0x45, 0x42, 0x50], 8) // "WEBP"
  out.set(body, 12)
  return out
}

/**
 * Remove location and identity metadata from a JPEG, PNG, or WebP image.
 * Returns the original array (same reference) when the format is unsupported,
 * the input is malformed, or there is nothing to remove.
 */
export function stripImageMetadata(bytes: Uint8Array): Uint8Array {
  let stripped: Uint8Array | null = null
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    stripped = stripJpeg(bytes)
  } else if (hasSignature(bytes, PNG_SIGNATURE)) {
    stripped = stripPng(bytes)
  } else if (asciiAt(bytes, 0, 'RIFF') && asciiAt(bytes, 8, 'WEBP')) {
    stripped = stripWebp(bytes)
  }
  return stripped ?? bytes
}
