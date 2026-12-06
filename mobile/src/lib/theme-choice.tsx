import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Appearance, useColorScheme } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import Storage from 'expo-sqlite/kv-store'
import { storedThemeChoice, type ThemeChoice } from './theme-default'

export type { ThemeChoice } from './theme-default'

const STORAGE_KEY = 'sensorium:theme'

// Read synchronously so the first frame already uses the saved theme and
// nothing has to wait on storage before rendering.
function readSavedChoice(): string | null {
  try {
    return Storage.getItemSync(STORAGE_KEY)
  } catch {
    return null
  }
}

function saveChoice(choice: ThemeChoice) {
  try {
    Storage.setItemSync(STORAGE_KEY, choice)
  } catch {
    // Not saved: the choice still applies for this session.
  }
}

const ThemeChoiceContext = createContext<{
  choice: ThemeChoice
  setChoice: (choice: ThemeChoice) => void
}>({ choice: storedThemeChoice(null), setChoice: () => {} })

export function ThemeChoiceProvider({ children }: { children: ReactNode }) {
  const [saved] = useState(readSavedChoice)
  const [choice, setChoiceState] = useState<ThemeChoice>(() => storedThemeChoice(saved))

  useEffect(() => {
    Appearance.setColorScheme(choice === 'system' ? 'unspecified' : choice)
  }, [choice])

  // Choices saved before the move to synchronous storage live in
  // AsyncStorage. Copy one over once, so it applies from the next frame on.
  useEffect(() => {
    if (saved !== null) return
    let cancelled = false
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (value === null) return
        const legacy = storedThemeChoice(value)
        saveChoice(legacy)
        if (!cancelled) setChoiceState(legacy)
        return AsyncStorage.removeItem(STORAGE_KEY)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [saved])

  function setChoice(next: ThemeChoice) {
    setChoiceState(next)
    saveChoice(next)
  }

  return (
    <ThemeChoiceContext.Provider value={{ choice, setChoice }}>
      {children}
    </ThemeChoiceContext.Provider>
  )
}

export function useThemeChoice() {
  return useContext(ThemeChoiceContext)
}

export function useResolvedScheme(): 'light' | 'dark' {
  const { choice } = useThemeChoice()
  const system = useColorScheme()
  if (choice === 'light') return 'light'
  if (choice === 'dark') return 'dark'
  return system === 'dark' ? 'dark' : 'light'
}
