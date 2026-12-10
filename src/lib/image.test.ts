import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AVATAR_FULL_MAX_DIMENSION,
  AVATAR_THUMB_MAX_DIMENSION,
  cropAvatarImage,
  prepareAvatarVariants,
  prepareImage,
  validateAvatarFile,
} from './image'

describe('prepareImage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function makeFile(name: string, type: string, size = 100): File {
    return new File([new Uint8Array(size)], name, { type })
  }

  it('returns animated GIFs untouched', async () => {
    const file = makeFile('cat.gif', 'image/gif')
    await expect(prepareImage(file)).resolves.toBe(file)
  })

  it('returns non-resizable formats untouched', async () => {
    const file = makeFile('doc.svg', 'image/svg+xml')
    await expect(prepareImage(file)).resolves.toBe(file)
  })

  it('returns the original when createImageBitmap is unavailable', async () => {
    const file = makeFile('photo.jpg', 'image/jpeg')
    const result = await prepareImage(file)
    expect(result).toBe(file)
  })

  it('returns the original when createImageBitmap throws', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockRejectedValue(new Error('decode failed')),
    )
    const file = makeFile('photo.jpg', 'image/jpeg')
    await expect(prepareImage(file)).resolves.toBe(file)
  })

  it('returns images already at or below maxDimension untouched', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 200, height: 100, close: vi.fn() }),
    )
    const file = makeFile('photo.jpg', 'image/jpeg')
    await expect(prepareImage(file)).resolves.toBe(file)
  })

  it('strips EXIF from an image that skips the resize', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 200, height: 100, close: vi.fn() }),
    )
    const input = new Uint8Array([
      0xff, 0xd8, // SOI
      0xff, 0xe1, 0x00, 0x06, 0x45, 0x78, 0x69, 0x66, // APP1 EXIF
      0xff, 0xda, 0x01, 0x02, // SOS + data
      0xff, 0xd9, // EOI
    ])
    const file = new File([input], 'photo.jpg', { type: 'image/jpeg' })
    const result = await prepareImage(file)

    expect(result).not.toBe(file)
    const out = new Uint8Array(await result.arrayBuffer())
    expect([out[2], out[3]]).toEqual([0xff, 0xda])
  })

  it('downscales large images and re-encodes to WebP', async () => {
    const close = vi.fn()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 2048, height: 1024, close }),
    )
    const drawImage = vi.fn()
    const ctx = {
      imageSmoothingEnabled: false,
      imageSmoothingQuality: '',
      drawImage,
    }
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      cb: BlobCallback,
    ) {
      cb(new Blob(['webp'], { type: 'image/webp' }))
      return undefined as unknown as Blob
    })

    const file = makeFile('photo.JPG', 'image/jpeg')
    const result = await prepareImage(file, { maxDimension: 512 })

    expect(result.type).toBe('image/webp')
    expect(result.name).toBe('photo.webp')
    expect(drawImage).toHaveBeenCalledWith(
      expect.anything(),
      0,
      0,
      512,
      256,
    )
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('returns the original when the canvas has no 2d context', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 2048, height: 1024, close: vi.fn() }),
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    const file = makeFile('photo.jpg', 'image/jpeg')
    await expect(prepareImage(file)).resolves.toBe(file)
  })

  it('returns the original when canvas toBlob yields nothing', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 2048, height: 1024, close: vi.fn() }),
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      imageSmoothingEnabled: false,
      imageSmoothingQuality: '',
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      cb: BlobCallback,
    ) {
      cb(null)
      return undefined as unknown as Blob
    })
    const file = makeFile('photo.jpg', 'image/jpeg')
    await expect(prepareImage(file)).resolves.toBe(file)
  })

  it('rounds fractional dimensions up to at least 1px', async () => {
    const close = vi.fn()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 1000, height: 3, close }),
    )
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      imageSmoothingEnabled: false,
      imageSmoothingQuality: '',
      drawImage,
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      cb: BlobCallback,
    ) {
      cb(new Blob(['webp'], { type: 'image/webp' }))
      return undefined as unknown as Blob
    })
    const file = makeFile('tall.png', 'image/png')
    const result = await prepareImage(file, { maxDimension: 512 })
    expect(result.type).toBe('image/webp')
    expect(drawImage.mock.calls[0][3]).toBeGreaterThanOrEqual(1)
  })
})

describe('validateAvatarFile', () => {
  function makeFile(name: string, type: string, size = 100): File {
    return new File([new Uint8Array(size)], name, { type })
  }

  it('accepts JPG, PNG, WebP, and GIF', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp', 'image/gif']) {
      expect(validateAvatarFile(makeFile('a', type))).toBeNull()
    }
  })

  it('rejects unsupported types with the standard copy', () => {
    expect(validateAvatarFile(makeFile('a.bmp', 'image/bmp'))).toBe(
      'Please choose a JPG, PNG, WebP, or GIF image.',
    )
  })

  it('calls out HEIC explicitly', () => {
    expect(validateAvatarFile(makeFile('a.heic', 'image/heic'))).toBe(
      'Please choose a JPG, PNG, WebP, or GIF image (HEIC is not supported yet).',
    )
  })

  it('rejects files larger than 5 MB', () => {
    const big = new File([new ArrayBuffer(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' })
    expect(validateAvatarFile(big)).toBe('That image is larger than 5 MB.')
  })

  it('accepts a file exactly at the 5 MB limit', () => {
    const atLimit = new File([new ArrayBuffer(5 * 1024 * 1024)], 'limit.png', { type: 'image/png' })
    expect(validateAvatarFile(atLimit)).toBeNull()
  })
})

describe('prepareAvatarVariants', () => {
  function makeFile(name: string, type: string, size = 100): File {
    return new File([new Uint8Array(size)], name, { type })
  }

  it('returns GIFs untouched for both variants', async () => {
    const file = makeFile('cat.gif', 'image/gif')
    await expect(prepareAvatarVariants(file)).resolves.toEqual({ full: file, thumb: file })
  })

  it('returns small images untouched for both variants', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 200, height: 100, close: vi.fn() }),
    )
    const file = makeFile('photo.jpg', 'image/jpeg')
    await expect(prepareAvatarVariants(file)).resolves.toEqual({ full: file, thumb: file })
  })

  it('strips EXIF from small avatar variants that skip the resize', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 200, height: 100, close: vi.fn() }),
    )
    const input = new Uint8Array([
      0xff, 0xd8,
      0xff, 0xe1, 0x00, 0x06, 0x45, 0x78, 0x69, 0x66,
      0xff, 0xda, 0x01, 0x02,
      0xff, 0xd9,
    ])
    const file = new File([input], 'photo.jpg', { type: 'image/jpeg' })
    const { full, thumb } = await prepareAvatarVariants(file)

    expect(full).toBe(thumb)
    expect(full).not.toBe(file)
    const out = new Uint8Array(await full.arrayBuffer())
    expect([out[2], out[3]]).toEqual([0xff, 0xda])
  })

  it('keeps the original as full and emits only a 256px thumb for mid-size photos', async () => {
    const close = vi.fn()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 800, height: 600, close }),
    )
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      imageSmoothingEnabled: false,
      imageSmoothingQuality: '',
      drawImage,
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      cb: BlobCallback,
    ) {
      cb(new Blob(['webp'], { type: 'image/webp' }))
      return undefined as unknown as Blob
    })

    const file = makeFile('photo.jpg', 'image/jpeg')
    const { full, thumb } = await prepareAvatarVariants(file)

    expect(full).toBe(file)
    expect(thumb.type).toBe('image/webp')
    expect(thumb.name).toContain('_thumb.webp')
    expect(drawImage).toHaveBeenCalledTimes(1)
    expect([drawImage.mock.calls[0][3], drawImage.mock.calls[0][4]]).toEqual([256, 192])
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('builds a 1024px full and a 256px thumb from a large photo', async () => {
    const close = vi.fn()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 2048, height: 1024, close }),
    )
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      imageSmoothingEnabled: false,
      imageSmoothingQuality: '',
      drawImage,
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      cb: BlobCallback,
    ) {
      cb(new Blob(['webp'], { type: 'image/webp' }))
      return undefined as unknown as Blob
    })

    const file = makeFile('photo.jpg', 'image/jpeg')
    const { full, thumb } = await prepareAvatarVariants(file)

    expect(full.type).toBe('image/webp')
    expect(thumb.type).toBe('image/webp')
    expect(full.name).toContain('_full.webp')
    expect(thumb.name).toContain('_thumb.webp')
    expect(AVATAR_FULL_MAX_DIMENSION).toBe(1024)
    expect(AVATAR_THUMB_MAX_DIMENSION).toBe(256)
    // First draw is the full canvas (1024x512), second is the thumb (256x128).
    expect(drawImage).toHaveBeenCalledTimes(2)
    expect([drawImage.mock.calls[0][3], drawImage.mock.calls[0][4]]).toEqual([1024, 512])
    expect([drawImage.mock.calls[1][3], drawImage.mock.calls[1][4]]).toEqual([256, 128])
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('returns the original for both variants when decoding fails', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new Error('bad image')))
    const file = makeFile('photo.jpg', 'image/jpeg')
    await expect(prepareAvatarVariants(file)).resolves.toEqual({ full: file, thumb: file })
  })

  it('returns non-resizable formats untouched for both variants', async () => {
    const file = makeFile('art.svg', 'image/svg+xml')
    await expect(prepareAvatarVariants(file)).resolves.toEqual({ full: file, thumb: file })
  })

  it('leaves images at exactly the thumb boundary untouched', async () => {
    const close = vi.fn()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 256, height: 128, close }),
    )
    const file = makeFile('photo.png', 'image/png')
    await expect(prepareAvatarVariants(file)).resolves.toEqual({ full: file, thumb: file })
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('falls back to the original when the mid-size thumb encode fails', async () => {
    const close = vi.fn()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 800, height: 600, close }),
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      imageSmoothingEnabled: false,
      imageSmoothingQuality: '',
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      cb: BlobCallback,
    ) {
      cb(null)
      return undefined as unknown as Blob
    })

    const file = makeFile('photo.jpg', 'image/jpeg')
    await expect(prepareAvatarVariants(file)).resolves.toEqual({ full: file, thumb: file })
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('falls back to the original when the full canvas has no context', async () => {
    const close = vi.fn()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 2048, height: 1024, close }),
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)

    const file = makeFile('photo.jpg', 'image/jpeg')
    await expect(prepareAvatarVariants(file)).resolves.toEqual({ full: file, thumb: file })
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('falls back to the original when the full encode fails', async () => {
    const close = vi.fn()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 2048, height: 1024, close }),
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      imageSmoothingEnabled: false,
      imageSmoothingQuality: '',
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      cb: BlobCallback,
    ) {
      cb(null)
      return undefined as unknown as Blob
    })

    const file = makeFile('photo.jpg', 'image/jpeg')
    await expect(prepareAvatarVariants(file)).resolves.toEqual({ full: file, thumb: file })
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('reuses the full file as the thumb when the thumb encode fails', async () => {
    const close = vi.fn()
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 2048, height: 1024, close }),
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      imageSmoothingEnabled: false,
      imageSmoothingQuality: '',
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
    let call = 0
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation(function (this: HTMLCanvasElement, cb: BlobCallback) {
        call += 1
        cb(call === 1 ? new Blob(['webp'], { type: 'image/webp' }) : null)
        return undefined as unknown as Blob
      })
    toBlob.mockClear()

    const file = makeFile('photo.jpg', 'image/jpeg')
    const { full, thumb } = await prepareAvatarVariants(file, { quality: 0.5 })

    expect(full.type).toBe('image/webp')
    expect(full.name).toContain('_full.webp')
    expect(thumb).toBe(full)
    expect(toBlob).toHaveBeenCalledTimes(2)
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', 0.5)
    expect(close).toHaveBeenCalledTimes(1)
  })
})

describe('prepareImage extra branches', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function makeFile(name: string, type: string, size = 100): File {
    return new File([new Uint8Array(size)], name, { type })
  }

  it('treats an image at exactly maxDimension as already small enough', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 512, height: 512, close: vi.fn() }),
    )
    const file = makeFile('square.png', 'image/png')
    await expect(prepareImage(file, { maxDimension: 512 })).resolves.toBe(file)
  })

  it('clamps a very thin image to at least one pixel wide', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 1, height: 3000, close: vi.fn() }),
    )
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      imageSmoothingEnabled: false,
      imageSmoothingQuality: '',
      drawImage,
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      cb: BlobCallback,
    ) {
      cb(new Blob(['webp'], { type: 'image/webp' }))
      return undefined as unknown as Blob
    })

    const file = makeFile('thin.png', 'image/png')
    await prepareImage(file, { maxDimension: 512 })
    expect([drawImage.mock.calls[0][3], drawImage.mock.calls[0][4]]).toEqual([1, 512])
  })

  it('passes the requested quality through to the WebP encoder', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({ width: 2048, height: 1024, close: vi.fn() }),
    )
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      imageSmoothingEnabled: false,
      imageSmoothingQuality: '',
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D)
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation(function (this: HTMLCanvasElement, cb: BlobCallback) {
        cb(new Blob(['webp'], { type: 'image/webp' }))
        return undefined as unknown as Blob
      })

    await prepareImage(makeFile('photo.jpg', 'image/jpeg'), { quality: 0.6 })
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/webp', 0.6)
  })
})

describe('cropAvatarImage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  function stubImage(outcome: 'load' | 'error') {
    class FakeImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        if (outcome === 'load') this.onload?.()
        else this.onerror?.()
      }
    }
    vi.stubGlobal('Image', FakeImage)
  }

  function stubCanvas(blob: Blob | null) {
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      imageSmoothingEnabled: false,
      imageSmoothingQuality: '',
      drawImage,
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      cb: BlobCallback,
    ) {
      cb(blob)
      return undefined as unknown as Blob
    })
    return drawImage
  }

  it('crops the rounded region into a square JPEG with the requested name', async () => {
    stubImage('load')
    const drawImage = stubCanvas(new Blob(['jpeg'], { type: 'image/jpeg' }))

    const file = await cropAvatarImage(
      'blob:preview',
      { x: -5, y: 3.6, width: 100.4, height: 80 },
      'crop.jpg',
    )

    expect(file.type).toBe('image/jpeg')
    expect(file.name).toBe('crop.jpg')
    expect(drawImage).toHaveBeenCalledWith(
      expect.anything(),
      0,
      4,
      100,
      80,
      0,
      0,
      80,
      80,
    )
  })

  it('clamps tiny crop dimensions to a one-pixel square', async () => {
    stubImage('load')
    const drawImage = stubCanvas(new Blob(['jpeg'], { type: 'image/jpeg' }))

    await cropAvatarImage('blob:preview', { x: 0, y: 0, width: 0.4, height: 0.2 })

    const canvas = drawImage.mock.calls[0]
    expect(canvas[7]).toBe(1)
    expect(canvas[8]).toBe(1)
  })

  it('rejects when the image cannot be loaded', async () => {
    stubImage('error')
    await expect(
      cropAvatarImage('blob:preview', { x: 0, y: 0, width: 100, height: 100 }),
    ).rejects.toThrow('Could not read that image. Try another photo.')
  })

  it('rejects when the canvas has no 2d context', async () => {
    stubImage('load')
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    await expect(
      cropAvatarImage('blob:preview', { x: 0, y: 0, width: 100, height: 100 }),
    ).rejects.toThrow('Could not read that image. Try another photo.')
  })

  it('rejects when the JPEG encode yields nothing', async () => {
    stubImage('load')
    stubCanvas(null)
    await expect(
      cropAvatarImage('blob:preview', { x: 0, y: 0, width: 100, height: 100 }),
    ).rejects.toThrow('Could not read that image. Try another photo.')
  })
})
