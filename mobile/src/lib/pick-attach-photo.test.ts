import { beforeEach, describe, expect, it, vi } from 'vitest'

const picker = vi.hoisted(() => ({
  requestCameraPermissionsAsync: vi.fn(),
  requestMediaLibraryPermissionsAsync: vi.fn(),
  launchCameraAsync: vi.fn(),
  launchImageLibraryAsync: vi.fn(),
}))
const requestCrop = vi.hoisted(() => vi.fn())

vi.mock('react-native', () => ({ Alert: { alert: vi.fn() } }))
vi.mock('expo-image-picker', () => picker)
vi.mock('./crop-session', () => ({ requestCrop }))

import { pickAttachPhoto } from './pick-attach-photo'

const asset = { uri: 'file:///a.jpg', mimeType: 'image/jpeg', width: 4000, height: 3000, fileName: 'a.jpg', fileSize: 1 }

describe('pickAttachPhoto', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true })
    picker.requestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true })
  })

  it('takes a photo with the camera and returns the cropped result', async () => {
    picker.launchCameraAsync.mockResolvedValue({ canceled: false, assets: [asset] })
    requestCrop.mockResolvedValue({ uri: 'file:///c.jpg', mime: 'image/jpeg', width: 100, height: 80 })
    await expect(pickAttachPhoto('camera')).resolves.toEqual({ uri: 'file:///c.jpg', mime: 'image/jpeg', width: 100, height: 80, name: 'a.jpg' })
    expect(picker.launchImageLibraryAsync).not.toHaveBeenCalled()
  })

  it('throws ready copy when camera access is denied', async () => {
    picker.requestCameraPermissionsAsync.mockResolvedValue({ granted: false })
    await expect(pickAttachPhoto('camera')).rejects.toThrow('Camera access was denied. Enable it in Settings to take a photo.')
    expect(picker.launchCameraAsync).not.toHaveBeenCalled()
  })

  it('returns null when the crop screen is cancelled', async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [asset] })
    requestCrop.mockResolvedValue(null)
    await expect(pickAttachPhoto('library')).resolves.toBeNull()
  })

  it('skips the crop screen for GIFs and rejects large ones', async () => {
    const gif = { ...asset, mimeType: 'image/gif', fileName: 'g.gif' }
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [gif] })
    await expect(pickAttachPhoto('library')).resolves.toMatchObject({ mime: 'image/gif', name: 'g.gif' })
    expect(requestCrop).not.toHaveBeenCalled()

    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [{ ...gif, fileSize: 6 * 1024 * 1024 }] })
    await expect(pickAttachPhoto('library')).rejects.toThrow('GIFs must be 5 MB or smaller.')
  })
})
