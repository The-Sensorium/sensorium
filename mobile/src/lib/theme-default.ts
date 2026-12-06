export type ThemeChoice = 'light' | 'system' | 'dark'

/** Fresh installs start in the brand light theme; Settings > Appearance
 * offers System and Dark, and a saved choice wins on every launch. */
export function storedThemeChoice(value: string | null): ThemeChoice {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'light'
}
