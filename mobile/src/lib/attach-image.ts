/** GIFs upload as picked (no resize), so they keep the old size cap. */
export const MAX_GIF_BYTES = 5 * 1024 * 1024

const ALLOWED_ATTACH_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])

export interface AttachImage {
  uri: string
  mime: string
  width: number
  height: number
}

/**
 * Error copy for a picked chat or post image, or null when it can be staged.
 * Photos are resized to 1600px before upload (`maybeResize`), so only GIFs,
 * which upload untouched, are held to a size limit here.
 */
export function validateAttachImage(mime: string, fileSize?: number | null): string | null {
  if (!ALLOWED_ATTACH_TYPES.has(mime)) return 'Only JPG, PNG, WebP and GIF images are supported.'
  if (mime === 'image/gif' && typeof fileSize === 'number' && fileSize > MAX_GIF_BYTES) {
    return 'GIFs must be 5 MB or smaller.'
  }
  return null
}

/**
 * Cropping flattens a GIF to one frame, and the cropper needs the source size
 * as its target, so only still images with known dimensions offer it.
 */
export function canCrop(image: AttachImage): boolean {
  return image.mime !== 'image/gif' && image.width > 0 && image.height > 0
}

/** The cropper returns a bare path on iOS and a file:// URI on Android. */
export function toFileUri(path: string): string {
  return path.startsWith('/') ? `file://${path}` : path
}
