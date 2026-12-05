import { router } from 'expo-router'
import { newStorageId } from './upload-image'
import type { AttachImage } from './attach-image'

interface CropRequest {
  image: AttachImage
  settle(result: AttachImage | null): void
}

// A route cannot return a value, so each open crop screen gets an id and the
// request waits here until the screen settles it. The image stays here too:
// only the id travels in the URL, because route params are URL-decoded and
// file paths can hold percent-escapes (Expo Go's cache folder does), which a
// round trip through params would corrupt.
const pending = new Map<string, CropRequest>()

/**
 * Opens the crop screen for a staged image. Resolves with the cropped image,
 * or null when the user cancels or leaves the screen any other way. Only one
 * crop screen opens at a time: a second request while one is open (a double
 * tap on a crop button) resolves null at once.
 */
export function requestCrop(image: AttachImage): Promise<AttachImage | null> {
  if (pending.size > 0) return Promise.resolve(null)
  const id = newStorageId()
  return new Promise((resolve) => {
    pending.set(id, { image, settle: resolve })
    try {
      router.push({ pathname: '/crop', params: { id } })
    } catch {
      // No screen will settle this request: drop it so it cannot block
      // later crops, and keep the photo as picked.
      settleCrop(id, image)
    }
  })
}

/** The image a crop screen was opened for, or null once it has settled. */
export function cropRequestImage(id: string): AttachImage | null {
  return pending.get(id)?.image ?? null
}

/**
 * Settles a crop request once; later calls for the same id do nothing.
 * Returns false when it had already settled, so a late save does not
 * navigate away from the screen below the crop screen.
 */
export function settleCrop(id: string, result: AttachImage | null): boolean {
  const request = pending.get(id)
  if (!request) return false
  pending.delete(id)
  request.settle(result)
  return true
}
