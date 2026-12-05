import type { AttachImage } from './attach-image'

// Frame geometry for the crop screen. Every function that runs inside a
// gesture is a worklet, so it executes on the UI thread with the drag.

export type CropAspect = 'free' | 'original' | 'square' | '4:3' | '16:9'

export const CROP_ASPECTS: { id: CropAspect; label: string }[] = [
  { id: 'free', label: 'Free' },
  { id: 'original', label: 'Original' },
  { id: 'square', label: 'Square' },
  { id: '4:3', label: '4:3' },
  { id: '16:9', label: '16:9' },
]

export interface Size {
  width: number
  height: number
}

/** Edges in screen points: left/top inclusive, right/bottom exclusive. */
export interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

export type Corner = 'tl' | 'tr' | 'bl' | 'br'
export type Edge = 'l' | 'r' | 't' | 'b'

/** Width over height for a preset, or 0 when the frame is free. */
export function aspectRatio(aspect: CropAspect, image: Size): number {
  if (aspect === 'free') return 0
  if (aspect === 'square') return 1
  if (aspect === '4:3') return 4 / 3
  if (aspect === '16:9') return 16 / 9
  return image.width / image.height
}

/** Where the photo sits on screen: fitted whole inside `area`, inset by `margin`. */
export function fitImage(area: Size, image: Size, margin: number): Rect {
  const maxW = Math.max(area.width - margin * 2, 1)
  const maxH = Math.max(area.height - margin * 2, 1)
  const scale = Math.min(maxW / image.width, maxH / image.height)
  const width = image.width * scale
  const height = image.height * scale
  const left = (area.width - width) / 2
  const top = (area.height - height) / 2
  return { left, top, right: left + width, bottom: top + height }
}

/** The largest frame of `ratio` centered in `bounds`; the whole of `bounds` when free. */
export function presetFrame(bounds: Rect, ratio: number): Rect {
  'worklet'
  if (ratio <= 0) return { ...bounds }
  const bw = bounds.right - bounds.left
  const bh = bounds.bottom - bounds.top
  const width = Math.min(bw, bh * ratio)
  const height = width / ratio
  const left = bounds.left + (bw - width) / 2
  const top = bounds.top + (bh - height) / 2
  return { left, top, right: left + width, bottom: top + height }
}

function clamp(value: number, min: number, max: number): number {
  'worklet'
  return Math.min(Math.max(value, min), max)
}

/**
 * Drags one corner by (dx, dy) from `start`. The opposite corner stays put,
 * the frame stays inside `bounds` and at least `min` on each side, and a
 * nonzero `ratio` keeps the frame's shape.
 */
export function dragCorner(start: Rect, corner: Corner, dx: number, dy: number, bounds: Rect, ratio: number, min: number): Rect {
  'worklet'
  const right = corner === 'tr' || corner === 'br'
  const bottom = corner === 'bl' || corner === 'br'
  const anchorX = right ? start.left : start.right
  const anchorY = bottom ? start.top : start.bottom
  const x = (right ? start.right : start.left) + dx
  const y = (bottom ? start.bottom : start.top) + dy

  if (ratio <= 0) {
    const nx = right ? clamp(x, anchorX + min, bounds.right) : clamp(x, bounds.left, anchorX - min)
    const ny = bottom ? clamp(y, anchorY + min, bounds.bottom) : clamp(y, bounds.top, anchorY - min)
    return {
      left: right ? anchorX : nx,
      right: right ? nx : anchorX,
      top: bottom ? anchorY : ny,
      bottom: bottom ? ny : anchorY,
    }
  }

  const availW = right ? bounds.right - anchorX : anchorX - bounds.left
  const availH = bottom ? bounds.bottom - anchorY : anchorY - bounds.top
  const wanted = Math.max((right ? x - anchorX : anchorX - x), (bottom ? y - anchorY : anchorY - y) * ratio)
  const minW = Math.max(min, min * ratio)
  const width = clamp(wanted, Math.min(minW, availW), Math.min(availW, availH * ratio))
  const height = width / ratio
  return {
    left: right ? anchorX : anchorX - width,
    right: right ? anchorX + width : anchorX,
    top: bottom ? anchorY : anchorY - height,
    bottom: bottom ? anchorY + height : anchorY,
  }
}

/** Drags one edge of a free frame by `d`, inside `bounds` and at least `min` across. */
export function dragEdge(start: Rect, edge: Edge, d: number, bounds: Rect, min: number): Rect {
  'worklet'
  if (edge === 'l') return { ...start, left: clamp(start.left + d, bounds.left, start.right - min) }
  if (edge === 'r') return { ...start, right: clamp(start.right + d, start.left + min, bounds.right) }
  if (edge === 't') return { ...start, top: clamp(start.top + d, bounds.top, start.bottom - min) }
  return { ...start, bottom: clamp(start.bottom + d, start.top + min, bounds.bottom) }
}

/** Moves the whole frame by (dx, dy) without leaving `bounds`. */
export function moveFrame(start: Rect, dx: number, dy: number, bounds: Rect): Rect {
  'worklet'
  const w = start.right - start.left
  const h = start.bottom - start.top
  const left = clamp(start.left + dx, bounds.left, bounds.right - w)
  const top = clamp(start.top + dy, bounds.top, bounds.bottom - h)
  return { left, top, right: left + w, bottom: top + h }
}

/** The frame in the photo's own pixels, for expo-image-manipulator's crop. */
export function toImageCrop(frame: Rect, display: Rect, image: Size): { originX: number; originY: number; width: number; height: number } {
  const scale = image.width / (display.right - display.left)
  const originX = clamp(Math.round((frame.left - display.left) * scale), 0, image.width - 1)
  const originY = clamp(Math.round((frame.top - display.top) * scale), 0, image.height - 1)
  const width = clamp(Math.round((frame.right - frame.left) * scale), 1, image.width - originX)
  const height = clamp(Math.round((frame.bottom - frame.top) * scale), 1, image.height - originY)
  return { originX, originY, width, height }
}

/** Output format for a cropped image: PNG and WebP keep their format, the rest become JPEG. */
export function croppedMime(mime: AttachImage['mime']): 'image/png' | 'image/webp' | 'image/jpeg' {
  if (mime === 'image/png') return 'image/png'
  if (mime === 'image/webp') return 'image/webp'
  return 'image/jpeg'
}
