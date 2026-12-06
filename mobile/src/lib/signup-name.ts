import { requireSupabase } from './supabase'

/** Matches the Display name field and profiles_display_name_length. */
export const DISPLAY_NAME_MAX = 60

/** The name the sign-in provider shared (Apple's first authorization, or
 * Google), saved as user_metadata.full_name, trimmed to fit a display name. */
export function displayNameFromMetadata(fullName: unknown): string | null {
  if (typeof fullName !== 'string') return null
  const name = fullName.trim().slice(0, DISPLAY_NAME_MAX).trim()
  return name || null
}

export async function getSignupDisplayName(): Promise<string | null> {
  const { data } = await requireSupabase().auth.getSession()
  return displayNameFromMetadata(data.session?.user.user_metadata?.full_name)
}
