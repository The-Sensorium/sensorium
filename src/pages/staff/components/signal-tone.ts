export type SignalTone = 'neutral' | 'caution' | 'alert'

export const TONE_TEXT: Record<SignalTone, string> = {
  neutral: 'text-on-surface-variant',
  caution: 'text-tertiary',
  alert: 'text-error',
}
