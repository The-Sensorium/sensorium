export type NaturalSize = { width: number; height: number }

const MAX_ENTRIES = 500

// Natural image sizes keyed by a stable identity (storage path, or the URL for
// GIFs). A chat row that virtualization remounts, or whose signed URL
// refreshes, must lay out at its final height on the first frame: an async
// re-measure resizes the row and shifts the inverted list under the reader.
export function createImageSizeCache(maxEntries = MAX_ENTRIES) {
  const sizes = new Map<string, NaturalSize>()
  return {
    get(key: string): NaturalSize | null {
      const size = sizes.get(key)
      if (!size) return null
      sizes.delete(key)
      sizes.set(key, size)
      return size
    },
    set(key: string, size: NaturalSize) {
      sizes.delete(key)
      sizes.set(key, size)
      if (sizes.size > maxEntries) {
        const oldest = sizes.keys().next().value
        if (oldest !== undefined) sizes.delete(oldest)
      }
    },
  }
}

export const chatImageSizes = createImageSizeCache()
