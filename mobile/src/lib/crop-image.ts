import { Platform, TurboModuleRegistry } from 'react-native'
import { toFileUri, type AttachImage } from './attach-image'

let available: boolean | null = null

/**
 * The cropper is a native module: compiled into development and store builds
 * but absent in Expo Go. The library looks it up with `getEnforcing` when it
 * is imported, which throws without it, so the module is probed here and only
 * imported lazily, the same way `livekit.ts` handles WebRTC. Without it the
 * Crop control is hidden and everything else keeps working.
 */
export function isCropAvailable(): boolean {
  if (available === null) {
    available = Platform.OS !== 'web' && TurboModuleRegistry.get('RNCImageCropPicker') != null
  }
  return available
}

/**
 * Opens the free-form cropper on a staged image. Resolves with the cropped
 * image, or null when the user backs out. The source size is passed as the
 * target so iOS, which scales the crop to fit width x height, never shrinks it.
 */
export async function cropAttachImage(
  image: AttachImage,
  colors: { toolbar: string; widget: string; accent: string },
): Promise<AttachImage | null> {
  if (!isCropAvailable()) return null
  const { openCropper } = await import('react-native-image-crop-picker')
  try {
    const out = await openCropper({
      path: image.uri,
      mediaType: 'photo',
      width: image.width,
      height: image.height,
      freeStyleCropEnabled: true,
      compressImageQuality: 0.9,
      cropperToolbarTitle: 'Crop photo',
      cropperToolbarColor: colors.toolbar,
      cropperToolbarWidgetColor: colors.widget,
      cropperActiveWidgetColor: colors.accent,
      cropperChooseText: 'Done',
      cropperChooseColor: colors.accent,
    })
    return { uri: toFileUri(out.path), mime: out.mime, width: out.width, height: out.height }
  } catch (e) {
    if (isCancel(e)) return null
    throw e
  }
}

function isCancel(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'E_PICKER_CANCELLED'
}
