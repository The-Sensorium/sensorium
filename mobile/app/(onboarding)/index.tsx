import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, BackHandler, Text, View } from 'react-native'
import { useFocusEffect } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { goHome, goLogin } from '../../src/lib/auth-navigation'
import { useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../../src/auth-context'
import { useActiveAccountGate } from '../../src/lib/use-active-account'
import { requireSupabase } from '../../src/lib/supabase'
import { modeInfo } from '../../src/lib/modes'
import { joinQueueErrorMessage, toErrorMessage } from '../../src/lib/error'
import { isProfileMissingError, resolveOnboardingState } from '../../src/lib/home-gating'
import { profileKey, useProfile } from '../../src/lib/use-profile'
import {
  EMPTY_DRAFT,
  validateStep,
  type OnboardingDraft,
} from '../../src/lib/onboarding-draft'
import { defaultTimeZone } from '../../src/lib/timezones'
import { getSignupDisplayName } from '../../src/lib/signup-name'
import { radii, shadowShape } from '../../src/lib/theme-tokens'
import { useTheme } from '../../src/lib/use-theme'
import { PrimaryButton, SecondaryButton } from '../../src/components/ui'
import { BrandMark } from '../../src/components/BrandMark'
import { BrandWordmark } from '../../src/components/BrandWordmark'
import { StepProfile } from '../../src/components/onboarding/StepProfile'
import { StepCustomization } from '../../src/components/onboarding/StepCustomization'
import { StepModes } from '../../src/components/onboarding/StepModes'
import { StepLocal } from '../../src/components/onboarding/StepLocal'
import { StepReview } from '../../src/components/onboarding/StepReview'

const TOTAL_STEPS = 5

export default function OnboardingScreen() {
  const t = useTheme()
  const auth = useAuth()
  useActiveAccountGate('member')
  const profile = useProfile()
  const queryClient = useQueryClient()

  const [step, setStep] = useState(1)
  const [draft, setDraft] = useState<OnboardingDraft>(() => ({
    ...EMPTY_DRAFT,
    timezone: defaultTimeZone() ?? '',
  }))
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Onboarding is a stepped form with no prior route (reached via replace):
  // system back steps back instead of finishing to the phone home screen.
  // On the first step allow the system default so an accidental press can
  // still leave; reopening lands back here through the onboarding gate.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (step <= 1) return false
        setError(null)
        if (step === 5 && !draft.selectedModes.includes('local')) {
          setStep(3)
        } else {
          setStep((s) => Math.max(s - 1, 1))
        }
        return true
      })
      return () => sub.remove()
    }, [step, draft.selectedModes]),
  )

  // Fail closed like the web RequireOnboarded guard: a transient profile
  // fetch error must keep an onboarded user off this form (see home-gating tests).
  // Gate on isPending so retry backoff and offline pauses keep the spinner
  // instead of flashing the form on slow connections.
  const profileMissing = !profile.data && isProfileMissingError(profile.error)
  const completed =
    resolveOnboardingState({
      isPending: profile.isPending,
      isError: profile.isError,
      profileMissing,
      onboardingCompletedAt: profile.data?.onboarding_completed_at,
    }) === 'complete'

  useEffect(() => {
    if (auth.state !== 'signedIn') goLogin()
    else if (completed) goHome()
  }, [auth.state, completed])

  // Sign in with Apple shares the name only once; apple-auth saves it as
  // full_name so the user is not asked for a name Apple already gave.
  useEffect(() => {
    let active = true
    void getSignupDisplayName().then((name) => {
      if (!active || !name) return
      setDraft((d) => (d.displayName ? d : { ...d, displayName: name }))
    })
    return () => {
      active = false
    }
  }, [])

  if (auth.state !== 'signedIn' || profile.isPending || completed) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.background, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={t.primary} />
      </SafeAreaView>
    )
  }

  if (profile.isError && !profile.data && !profileMissing) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: t.background, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ padding: 24, width: '100%', maxWidth: 400 }}>
          <Text style={{ fontSize: 18, fontWeight: '600', color: t.onSurface, textAlign: 'center' }}>
            Couldn’t load your profile
          </Text>
          <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 20, color: t.onSurfaceVariant, textAlign: 'center' }}>
            Something went wrong while checking your account. Please try again.
          </Text>
          <View style={{ marginTop: 16 }}>
            <PrimaryButton title="Try Again" onPress={() => void profile.refetch()} />
          </View>
        </View>
      </SafeAreaView>
    )
  }

  const userId = auth.userId
  const userEmail = auth.email
  const hasLocalLocation =
    !draft.selectedModes.includes('local') ||
    (draft.shareLocation && draft.coordinates != null && draft.localArea != null && draft.radiusKm != null)

  function patch(updates: Partial<OnboardingDraft>) {
    setDraft((d) => ({ ...d, ...updates }))
  }

  function goNext() {
    const validationError = validateStep(step, draft)
    if (validationError) {
      setError(validationError)
      return
    }
    setError(null)
    if (step === 3 && !draft.selectedModes.includes('local')) {
      setStep(5)
    } else {
      setStep((s) => Math.min(s + 1, TOTAL_STEPS))
    }
  }

  function goBack() {
    setError(null)
    if (step === 5 && !draft.selectedModes.includes('local')) {
      setStep(3)
    } else {
      setStep((s) => Math.max(s - 1, 1))
    }
  }

  async function submit() {
    const validationError = validateStep(5, draft)
    if (validationError) {
      setError(validationError)
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const supabase = requireSupabase()

      const { error: updateError } = await supabase.from('profiles').upsert(
        {
          id: userId,
          email: userEmail ?? '',
          display_name: draft.displayName.trim(),
          pronouns: draft.pronouns.trim() || null,
          dob: draft.dob,
          country_code: draft.countryCode,
          timezone: draft.timezone || null,
          bio: draft.bio.trim() || null,
          avatar_url: draft.avatarUrl,
          avatar_thumb_url: draft.avatarThumbUrl,
          local_area: draft.localArea ?? null,
          local_country_code: draft.localCountryCode ?? null,
          local_radius_km: draft.radiusKm ?? null,
        },
        { onConflict: 'id' },
      )
      if (updateError) throw updateError

      const failed: string[] = []
      for (const mode of draft.selectedModes) {
        const { error: joinError } = await supabase.rpc('join_queue', {
          p_mode: mode,
          p_radius_km: draft.radiusKm ?? undefined,
        })
        if (joinError) failed.push(`${modeInfo(mode).label}: ${joinQueueErrorMessage(joinError, mode)}`)
      }

      if (failed.length > 0) {
        setError(`Some queues couldn’t be joined yet: ${failed.join(' ')}`)
        setSubmitting(false)
        return
      }

      const { error: completeError } = await supabase
        .from('profiles')
        .update({ onboarding_completed_at: new Date().toISOString() })
        .eq('id', userId)
      if (completeError) throw completeError

      await queryClient.invalidateQueries({ queryKey: profileKey(userId) })
      goHome()
    } catch (err) {
      setError(toErrorMessage(err, 'Something went wrong.'))
      setSubmitting(false)
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: t.background }}>
      <KeyboardAwareScrollView
        bottomOffset={16}
        contentContainerStyle={{ padding: 24, paddingBottom: 64 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 1.5 }}>
          <BrandMark size={38} />
          <BrandWordmark size={18} />
        </View>
        <Text style={{ marginTop: 16, fontSize: 14, fontWeight: '600', color: t.primary }}>
          Step {step} of {TOTAL_STEPS}
        </Text>
        <View style={{ marginTop: 8, height: 4, borderRadius: 2, backgroundColor: t.surfaceContainer }}>
          <View
            style={{ height: '100%', borderRadius: 2, backgroundColor: t.primary, width: `${(step / TOTAL_STEPS) * 100}%` }}
          />
        </View>

        <View
          style={{ marginTop: 16, backgroundColor: t.surfaceRaised, borderRadius: radii.xl, padding: 20, ...shadowShape, shadowColor: t.shadowColor }}
        >
          {step === 1 ? <StepProfile draft={draft} patch={patch} /> : null}
          {step === 2 ? <StepCustomization userId={userId} draft={draft} patch={patch} /> : null}
          {step === 3 ? <StepModes draft={draft} patch={patch} /> : null}
          {step === 4 ? <StepLocal draft={draft} patch={patch} /> : null}
          {step === 5 ? <StepReview draft={draft} /> : null}

          {error ? (
            <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ marginTop: 16, fontSize: 14, color: t.error }}>
              {error}
            </Text>
          ) : null}
          {step === TOTAL_STEPS && !hasLocalLocation ? (
            <Text style={{ marginTop: 16, fontSize: 14, color: t.onSurfaceVariant }}>
              Add your location to join the Local Radius mode.
            </Text>
          ) : null}

          <View style={{ marginTop: 24, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <SecondaryButton title="Back" onPress={goBack} disabled={step === 1 || submitting} />
            <View style={{ flex: 2 }}>
              {step < TOTAL_STEPS ? (
                <PrimaryButton title="Continue" onPress={goNext} />
              ) : hasLocalLocation ? (
                <PrimaryButton title="Join Queue(s)" loadingTitle="Joining…" onPress={submit} loading={submitting} />
              ) : null}
            </View>
          </View>
        </View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  )
}
