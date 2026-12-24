import type { MatchingMode } from './modes'
import { isValidTimeZone } from './timezones'

export const LOCAL_RADII = [10, 50, 100] as const
export type LocalRadius = (typeof LOCAL_RADII)[number]

export const LOCAL_RADIUS_LABELS: Record<LocalRadius, string> = {
  10: 'City',
  50: 'Commute',
  100: 'Region',
}

/** Mirrors fn_queue_key for local: UPPER(country) + area slug + radius. */
export function localQueueKey(
  countryCode: string | null,
  areaSlug: string,
  radiusKm: number,
): string {
  return `${(countryCode ?? '').toUpperCase()}:${areaSlug}:${radiusKm}`
}

/** Turns a stored area slug back into a readable name (mirrors fn_mode_label). */
export function humanizeAreaSlug(slug: string): string {
  return slug
    .split('-')
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export interface OnboardingDraft {
  displayName: string
  pronouns: string
  dob: string
  countryCode: string
  timezone: string
  photoUri: string | null
  avatarUrl: string | null
  avatarThumbUrl: string | null
  bio: string
  selectedModes: MatchingMode[]
  shareLocation: boolean
  radiusKm: LocalRadius | null
  coordinates: { lat: number; lng: number } | null
  localArea: string | null
  localLabel: string | null
  localCountryCode: string | null
}

export const EMPTY_DRAFT: OnboardingDraft = {
  displayName: '',
  pronouns: '',
  dob: '',
  countryCode: '',
  timezone: '',
  photoUri: null,
  avatarUrl: null,
  avatarThumbUrl: null,
  bio: '',
  selectedModes: ['open_mix'],
  shareLocation: false,
  radiusKm: null,
  coordinates: null,
  localArea: null,
  localLabel: null,
  localCountryCode: null,
}

export function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

export function ageOnDate(dob: string, today = new Date()): number {
  if (!isValidDate(dob)) return -1
  const [y, m, d] = dob.split('-').map(Number)
  const birth = new Date(Date.UTC(y, m - 1, d))
  let age = today.getUTCFullYear() - birth.getUTCFullYear()
  const beforeBirthday =
    today.getUTCMonth() < birth.getUTCMonth() ||
    (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate())
  if (beforeBirthday) age -= 1
  return age
}

export const MIN_AGE = 18

/** The most recent date of birth that is old enough to join. */
export function latestDob(today = new Date()): Date {
  return new Date(today.getFullYear() - MIN_AGE, today.getMonth(), today.getDate())
}

export function toISODate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function parseISODate(value: string): Date | null {
  if (!isValidDate(value)) return null
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Spells out the month, so day and month cannot be mistaken for each other. */
export function formatDob(value: string, locale?: string): string {
  const date = parseISODate(value)
  if (!date) return value
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(date)
}

export function validateStep(step: number, draft: OnboardingDraft): string | null {
  switch (step) {
    case 1: {
      if (!draft.displayName.trim()) return 'Please enter your display name.'
      if (!draft.dob) return 'Please enter your date of birth.'
      if (!isValidDate(draft.dob)) return 'That date of birth doesn’t look right.'
      const age = ageOnDate(draft.dob)
      if (age < MIN_AGE) return 'You must be at least 18 to join Sensorium.'
      if (!draft.countryCode) return 'Please select your country.'
      if (!draft.timezone || !isValidTimeZone(draft.timezone)) return 'Please select your timezone.'
      return null
    }
    case 2: {
      if (draft.bio.length > 500) return 'Your bio can be at most 500 characters.'
      return null
    }
    case 3: {
      if (draft.selectedModes.length === 0) return 'Pick at least one matching mode.'
      return null
    }
    case 4: {
      if (!draft.selectedModes.includes('local')) return null
      if (!draft.shareLocation) return 'Share your location to join the Local Radius mode.'
      if (!draft.coordinates || !draft.localArea) return 'We couldn’t determine your area yet.'
      if (!draft.radiusKm) return 'Choose a matching radius.'
      return null
    }
    case 5: {
      if (!draft.selectedModes.includes('local')) return null
      if (!draft.shareLocation) return 'Share your location to join the Local Radius mode.'
      if (!draft.coordinates || !draft.localArea) return 'We couldn’t determine your area yet.'
      if (!draft.radiusKm) return 'Choose a matching radius.'
      return null
    }
    default:
      return null
  }
}
