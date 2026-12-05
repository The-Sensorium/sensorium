import { Alert } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import { canCrop, validateAttachImage, type AttachImage } from './attach-image'
import { requestCrop } from './crop-session'

export type PhotoSource = 'library' | 'camera'

export interface PickedPhoto extends AttachImage {
  name: string
}

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9 }

/** The same choice chat, posts and comments show behind their photo button. */
export function askPhotoSource(onChoose: (source: PhotoSource) => void): void {
  Alert.alert('Add photo', 'Take a photo or choose from your library.', [
    { text: 'Choose from library', onPress: () => onChoose('library') },
    { text: 'Take photo', onPress: () => onChoose('camera') },
    { text: 'Cancel', style: 'cancel' },
  ])
}

/** Error copy when picking from `source` fails for a reason other than the ones thrown below. */
export function pickFailedMessage(source: PhotoSource): string {
  return source === 'camera' ? 'Could not take that photo. Try again.' : 'Could not pick that image. Try again.'
}

/**
 * Picks a photo to attach, then opens the crop screen for it. Resolves null
 * when the user cancels the picker or the crop screen. Throws an Error whose
 * message is ready to show when access is denied or the file is not allowed.
 */
export async function pickAttachPhoto(source: PhotoSource): Promise<PickedPhoto | null> {
  const perm =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync()
  if (!perm.granted) {
    throw new Error(
      source === 'camera'
        ? 'Camera access was denied. Enable it in Settings to take a photo.'
        : 'Photo access was denied. Enable it in Settings to add a photo.',
    )
  }
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS)
      : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS)
  if (result.canceled || result.assets.length === 0) return null

  const asset = result.assets[0]
  const mime = asset.mimeType ?? 'image/jpeg'
  const invalid = validateAttachImage(mime, asset.fileSize)
  if (invalid) throw new Error(invalid)

  const picked = { uri: asset.uri, mime, width: asset.width ?? 0, height: asset.height ?? 0 }
  // A picked photo goes straight to the crop screen. Done with no changes
  // keeps the original; Cancel drops the pick.
  const final = canCrop(picked) ? await requestCrop(picked) : picked
  return final ? { ...final, name: asset.fileName ?? 'image' } : null
}
