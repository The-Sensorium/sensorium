import { beforeEach, expect, it, vi } from 'vitest'
import { readSkinTone, saveSkinTone } from './emoji-skin-tone'

const store = vi.hoisted(() => ({ getItemSync: vi.fn(), setItemSync: vi.fn() }))
vi.mock('expo-sqlite/kv-store', () => ({ default: store }))
vi.mock('rn-expo-emoji-picker/flatlist', () => ({ SKIN_TONES: ['default', 'light', 'dark'] }))

beforeEach(() => {
  const data = new Map<string, string>()
  store.getItemSync.mockReset().mockImplementation((key: string) => data.get(key) ?? null)
  store.setItemSync.mockReset().mockImplementation((key: string, value: string) => void data.set(key, value))
})

it('remembers the chosen skin tone', () => {
  expect(readSkinTone()).toBe('default')
  saveSkinTone('dark')
  expect(readSkinTone()).toBe('dark')
})

it('falls back to the default tone for an unknown value or broken storage', () => {
  store.getItemSync.mockReturnValueOnce('purple')
  expect(readSkinTone()).toBe('default')
  const fail = () => {
    throw new Error('storage unavailable')
  }
  store.getItemSync.mockImplementationOnce(fail)
  store.setItemSync.mockImplementationOnce(fail)
  expect(readSkinTone()).toBe('default')
  expect(() => saveSkinTone('dark')).not.toThrow()
})
