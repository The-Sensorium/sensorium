import Storage from 'expo-sqlite/kv-store'
import { SKIN_TONES, type SkinTone } from 'rn-expo-emoji-picker/flatlist'

const STORAGE_KEY = 'sensorium:emoji-skin-tone'

export function readSkinTone(): SkinTone {
  try {
    const saved = Storage.getItemSync(STORAGE_KEY)
    return SKIN_TONES.find((tone) => tone === saved) ?? 'default'
  } catch {
    return 'default'
  }
}

export function saveSkinTone(tone: SkinTone) {
  try {
    Storage.setItemSync(STORAGE_KEY, tone)
  } catch {
    // Not saved: the choice still applies until the picker closes.
  }
}
